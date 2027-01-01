import { clerkClient } from '@clerk/nextjs/server';
import { inArray, notInArray, sql } from 'drizzle-orm';
import { Resend } from 'resend';
import { db } from '@/lib/db';
import { healthChecks, userProfiles } from '@/lib/db/schema';
import { notifyAdminHealth } from '@/lib/notifyAdmin';
import { pushAdmins } from '@/lib/adminAlerts';

// App health: checks for the failures that hurt people without showing up as
// errors anywhere. /api/cron/health runs them every 10 minutes and emails
// support@ (plus a push to admins who turned that on) once a check has failed
// two runs in a row, again every day it stays failing, and once more when it's
// back.
//
// Most runs leave the database alone: Neon bills for the time it's awake, and
// every query keeps it awake 5 minutes. The checks that need it, and storing
// the results (health_checks), happen every 3 hours, or right away when
// another check fails.
//
// Written after Dec 12–18, 2026: a Vercel domain setting redirected
// www.parkquest.me to the apex. The iPhone app calls www, iOS drops the
// sign-in on a redirect, so every signed-in request failed and the app sat in
// offline mode, while the website and every error log looked fine.

export type HealthStatus = 'ok' | 'warn' | 'bad';
export interface HealthResult { id: string; status: HealthStatus; label: string; detail?: string }
export interface StoredHealthCheck extends HealthResult { since: string; checkedAt: string }
export interface AppHealth { checks: StoredHealthCheck[]; lastRunAt: string | null }

// The live iPhone app (2.0.5) and the 2.1 builds call www, so www has to keep
// answering /api itself. The apex is what the website and new links use.
const WWW = 'https://www.parkquest.me';
const APEX = 'https://parkquest.me';
// The endpoint registered in Clerk Dashboard → Webhooks.
const CLERK_WEBHOOK_URL = `${WWW}/api/webhooks/clerk`;

const TIMEOUT_MS = 8000;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Runs in a row a check has to fail before anyone is told. */
const FAILS_BEFORE_ALERT = 2;
/** A failure older than this wasn't the run just before: that one passed, and passing runs aren't stored. */
const CONSECUTIVE_MS = 15 * MINUTE;
/** The checks that read the database. They run hours apart, so one failure is enough. */
const DATABASE_CHECKS = new Set(['signups', 'database']);
const DATABASE_EVERY_HOURS = 3;
/** How often a check that stays failing is mentioned again. */
const REMIND_EVERY_MS = DAY;

/** Display order; anything else goes last. */
const ORDER = ['api-www', 'api-apex', 'clerk-webhook', 'signups', 'clerk', 'database', 'email', 'settings', 'nps'];

async function probe(url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': 'ParkQuest-HealthCheck/1', ...(init.headers as Record<string, string> | undefined) },
  });
  const text = await res.text().catch(() => '');
  return {
    status: res.status,
    location: res.headers.get('location'),
    challenged: res.headers.get('cf-mitigated') === 'challenge',
    text,
  };
}

function unreachable(err: unknown) {
  if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) return 'didn’t answer within 8 seconds';
  return `couldn’t be reached (${err instanceof Error ? err.message : String(err)})`;
}

const isRedirect = (status: number) => status >= 300 && status < 400;

async function checkApi(base: string): Promise<HealthResult> {
  const host = new URL(base).host;
  const id = base === WWW ? 'api-www' : 'api-apex';
  const who = base === WWW ? 'the iPhone app' : 'the website';
  try {
    // A signed-out request to a signed-in route: 401 means the API itself answered.
    const r = await probe(`${base}/api/feed`);
    if (r.status === 401) return { id, status: 'ok', label: `${host} answers ${who}` };
    if (isRedirect(r.status)) {
      return {
        id, status: 'bad', label: `${host} redirects ${who}’s requests`,
        detail: `${r.status} to ${r.location ?? 'another address'}. iPhones drop the sign-in when they follow a redirect, so every signed-in request fails and the app shows offline. Check Vercel → Settings → Domains.`,
      };
    }
    if (r.challenged) {
      return { id, status: 'warn', label: `Cloudflare challenged the check on ${host}`, detail: 'The app may be getting the same challenge. Check Cloudflare’s security settings.' };
    }
    return { id, status: 'bad', label: `${host} API isn’t working`, detail: `A signed-out request should get 401; it got ${r.status}.` };
  } catch (err) {
    return { id, status: 'bad', label: `${host} is down`, detail: `The API ${unreachable(err)}.` };
  }
}

async function checkClerkWebhook(): Promise<HealthResult> {
  const id = 'clerk-webhook';
  try {
    // Unsigned on purpose: the handler rejects it before doing anything.
    const r = await probe(CLERK_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (r.status === 400 && /svix/i.test(r.text)) return { id, status: 'ok', label: 'Clerk’s webhook address answers' };
    if (isRedirect(r.status)) {
      return {
        id, status: 'bad', label: 'Clerk’s webhook address redirects',
        detail: `${r.status} to ${r.location ?? 'another address'}. Clerk doesn’t follow redirects, so new accounts and deletions never reach the database.`,
      };
    }
    if (r.status === 500 && /not configured/i.test(r.text)) {
      return { id, status: 'bad', label: 'Clerk’s webhook secret is missing', detail: 'CLERK_WEBHOOK_SECRET isn’t set, so every delivery is turned away.' };
    }
    return { id, status: 'bad', label: `Clerk’s webhook address answers ${r.status}`, detail: `${CLERK_WEBHOOK_URL} should answer 400 to an unsigned test.` };
  } catch (err) {
    return { id, status: 'bad', label: 'Clerk’s webhook address is down', detail: `It ${unreachable(err)}.` };
  }
}

/** Every account made in the last 7 days (and over 15 minutes ago) has a profile. */
async function checkSignups(): Promise<HealthResult> {
  const id = 'signups';
  try {
    const clerk = await clerkClient();
    const { data } = await clerk.users.getUserList({ orderBy: '-created_at', limit: 100 });
    const now = Date.now();
    const recent = data.filter(u => now - u.createdAt < 7 * DAY && now - u.createdAt > 15 * MINUTE);
    if (recent.length === 0) return { id, status: 'ok', label: 'New accounts reach the database', detail: 'No accounts in the last 7 days to check' };
    const found = await db.select({ id: userProfiles.clerk_user_id }).from(userProfiles)
      .where(inArray(userProfiles.clerk_user_id, recent.map(u => u.id)));
    const have = new Set(found.map(r => r.id));
    const missing = recent.filter(u => !have.has(u.id));
    if (missing.length === 0) return { id, status: 'ok', label: 'New accounts reach the database' };
    const names = missing.slice(0, 5).map(u => (u.username ? `@${u.username}` : u.id)).join(', ');
    return {
      id, status: 'bad', label: `${missing.length} new account${missing.length === 1 ? ' has' : 's have'} no profile`,
      detail: `${names}${missing.length > 5 ? ', …' : ''}. Clerk’s webhook isn’t reaching the database and they haven’t got through to the app either. Check Clerk → Webhooks, then resend the failed messages.`,
    };
  } catch (err) {
    return { id, status: 'warn', label: 'Couldn’t compare accounts with profiles', detail: err instanceof Error ? err.message : String(err) };
  }
}

/** Clerk's Frontend API host, from the publishable key (pk_live_<base64 of "host$">). */
function clerkFrontendApi(): string | null {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const encoded = key?.split('_')[2];
  if (!encoded) return null;
  try {
    return atob(encoded).replace(/\$$/, '') || null;
  } catch {
    return null;
  }
}

async function checkClerk(): Promise<HealthResult> {
  const id = 'clerk';
  const host = clerkFrontendApi();
  if (!host) return { id, status: 'bad', label: 'Clerk’s publishable key is missing', detail: 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY isn’t set or can’t be read.' };
  try {
    const r = await probe(`https://${host}/v1/environment`);
    return r.status === 200
      ? { id, status: 'ok', label: 'Sign-in service answers', detail: host }
      : { id, status: 'bad', label: `Sign-in service answers ${r.status}`, detail: `https://${host} should answer 200. Nobody can sign in or refresh a session while it doesn’t.` };
  } catch (err) {
    return { id, status: 'bad', label: 'Sign-in service is down', detail: `${host} ${unreachable(err)}.` };
  }
}

async function checkDatabase(retry = true): Promise<HealthResult> {
  const id = 'database';
  const started = Date.now();
  try {
    const res = await db.execute(sql`SELECT count(*)::int AS n FROM parks`);
    const n = Number((res.rows[0] as { n: number }).n);
    const ms = Date.now() - started;
    if (n === 0) return { id, status: 'bad', label: 'The parks table is empty', detail: 'The database answers but has no parks.' };
    return ms > 3000
      ? { id, status: 'warn', label: 'Database is slow', detail: `A simple query took ${(ms / 1000).toFixed(1)} seconds.` }
      : { id, status: 'ok', label: 'Database answers' };
  } catch (err) {
    // One failure alerts, so make sure it wasn't a blip.
    if (retry) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return checkDatabase(false);
    }
    return { id, status: 'bad', label: 'Database is down', detail: err instanceof Error ? err.message : String(err) };
  }
}

// Previews don't get production's email key or cron secret, on purpose, so
// they'd always fail these two. Production's own runs check them.
const onPreview = () => process.env.VERCEL_ENV === 'preview';
const PREVIEW_NOTE = 'Previews don’t have production’s email key or cron secret; production’s own runs check this.';

async function checkEmail(): Promise<HealthResult> {
  const id = 'email';
  if (onPreview()) return { id, status: 'ok', label: 'Email is checked on production', detail: PREVIEW_NOTE };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { id, status: 'bad', label: 'Email key is missing', detail: 'RESEND_API_KEY isn’t set, so no email can send, including these alerts.' };
  try {
    const { data, error } = await new Resend(key).domains.list();
    if (error) return { id, status: 'bad', label: 'Email key doesn’t work', detail: `Resend says: ${error.message}` };
    const domain = (data?.data ?? []).find(d => d.name === 'parkquest.me');
    if (!domain) return { id, status: 'bad', label: 'parkquest.me isn’t set up in Resend', detail: 'Emails from parkquest.me addresses can’t send.' };
    if (domain.status !== 'verified') {
      return { id, status: 'bad', label: `parkquest.me is “${domain.status}” in Resend`, detail: 'Emails from parkquest.me won’t send until it’s verified.' };
    }
    return { id, status: 'ok', label: 'Email is set up', detail: 'Resend key works and parkquest.me is verified' };
  } catch (err) {
    return { id, status: 'warn', label: 'Couldn’t reach Resend', detail: err instanceof Error ? err.message : String(err) };
  }
}

// What each feature needs. Missing ones are listed by name, never by value.
const REQUIRED: Record<string, string[]> = {
  'Sign-in': ['CLERK_SECRET_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_WEBHOOK_SECRET'],
  Photos: ['CLOUDFLARE_R2_ACCOUNT_ID', 'CLOUDFLARE_R2_ACCESS_KEY_ID', 'CLOUDFLARE_R2_SECRET_ACCESS_KEY', 'CLOUDFLARE_R2_BUCKET_NAME', 'CLOUDFLARE_R2_PUBLIC_URL'],
  'Park info': ['NPS_API_KEY'],
  'Scheduled jobs': ['CRON_SECRET'],
};
const OPTIONAL: Record<string, string[]> = {
  'Web push': ['NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
  // APP_STORE_CONNECT_APP_ID isn't listed: lib/appStoreConnect.ts has the app's ID as its default.
  'App Store stats': ['APP_STORE_CONNECT_ISSUER_ID', 'APP_STORE_CONNECT_KEY_ID', 'APP_STORE_CONNECT_PRIVATE_KEY', 'APP_STORE_CONNECT_VENDOR_NUMBER'],
  'Database size meter': ['NEON_API_KEY', 'NEON_PROJECT_ID'],
};

function missingIn(groups: Record<string, string[]>) {
  return Object.entries(groups)
    .map(([feature, names]) => ({ feature, names: names.filter(n => !process.env[n]) }))
    .filter(g => g.names.length > 0);
}
const describe = (gaps: { feature: string; names: string[] }[]) =>
  gaps.map(g => `${g.feature}: ${g.names.join(', ')}`).join('; ');

function checkSettings(): HealthResult {
  const id = 'settings';
  if (onPreview()) return { id, status: 'ok', label: 'Settings are checked on production', detail: PREVIEW_NOTE };
  if (process.env.VERCEL_ENV === 'production' && process.env.CLERK_SECRET_KEY?.startsWith('sk_test_')) {
    return { id, status: 'bad', label: 'Production is using Clerk’s test keys', detail: 'CLERK_SECRET_KEY starts with sk_test_. Real accounts can’t sign in.' };
  }
  const required = missingIn(REQUIRED);
  if (required.length) return { id, status: 'bad', label: 'Settings are missing', detail: describe(required) };
  const optional = missingIn(OPTIONAL);
  if (optional.length) return { id, status: 'warn', label: 'Some optional settings are missing', detail: describe(optional) };
  return { id, status: 'ok', label: 'All settings are present' };
}

/** Warn when fewer NPS requests than this are left. The key allows 1,000 an hour, and the site should use about a dozen. */
const NPS_LOW = 300;

async function checkNps(): Promise<HealthResult> {
  const id = 'nps';
  const key = process.env.NPS_API_KEY;
  if (!key) return { id, status: 'warn', label: 'NPS key is missing', detail: 'Park pages fall back to saved details.' };
  try {
    const res = await fetch('https://developer.nps.gov/api/v1/parks?limit=1&fields=parkCode', {
      headers: { 'X-Api-Key': key }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 429) return { id, status: 'warn', label: 'NPS request limit reached', detail: 'NPS refuses requests until the hourly limit frees up. Park pages fall back to saved details.' };
    const left = Number(res.headers.get('x-ratelimit-remaining') ?? NaN);
    if (res.ok && left < NPS_LOW) return { id, status: 'warn', label: 'NPS requests are running low', detail: `${left} of ${res.headers.get('x-ratelimit-limit') ?? '1,000'} left this hour. Something is asking NPS far more than usual.` };
    return res.ok
      ? { id, status: 'ok', label: 'NPS park info answers' }
      : { id, status: 'warn', label: `NPS park info answers ${res.status}`, detail: res.status === 401 || res.status === 403 ? 'The NPS key was refused.' : 'Park pages fall back to saved details.' };
  } catch (err) {
    return { id, status: 'warn', label: 'NPS park info isn’t answering', detail: `It ${unreachable(err)}. Park pages fall back to saved details.` };
  }
}

function sortChecks<T extends HealthResult>(checks: T[]): T[] {
  const rank: Record<HealthStatus, number> = { bad: 0, warn: 1, ok: 2 };
  const pos = (id: string) => (ORDER.indexOf(id) + 1 || ORDER.length + 1);
  return [...checks].sort((a, b) => rank[a.status] - rank[b.status] || pos(a.id) - pos(b.id));
}

/** The checks that never touch the database. */
const runOutsideChecks = () => Promise.all([
  checkApi(WWW), checkApi(APEX), checkClerkWebhook(), checkClerk(),
  checkEmail(), Promise.resolve(checkSettings()), checkNps(),
]);
const runDatabaseChecks = () => Promise.all([checkSignups(), checkDatabase()]);

export async function runHealthChecks(): Promise<HealthResult[]> {
  const [outside, database] = await Promise.all([runOutsideChecks(), runDatabaseChecks()]);
  return sortChecks([...outside, ...database]);
}

/** The first run of every third hour also checks the database. */
export const databaseDue = (now: Date) => now.getUTCHours() % DATABASE_EVERY_HOURS === 0 && now.getUTCMinutes() < 10;

/**
 * The automatic run. `complete` is false when everything passed and the
 * database was left alone, so there's nothing to store.
 */
export async function runScheduledChecks(now = new Date()): Promise<{ results: HealthResult[]; complete: boolean }> {
  if (databaseDue(now)) return { results: await runHealthChecks(), complete: true };
  const outside = await runOutsideChecks();
  if (outside.every(r => r.status !== 'bad')) return { results: sortChecks(outside), complete: false };
  return { results: sortChecks([...outside, ...await runDatabaseChecks()]), complete: true };
}

/**
 * Stores a run and, when `alert` is set, emails and pushes about checks that
 * just crossed the failure threshold, are due a daily reminder, or are back.
 */
export async function recordHealthRun(results: HealthResult[], { alert }: { alert: boolean }) {
  const now = new Date();
  const stored = await db.select().from(healthChecks).catch(() => null);
  if (!stored) {
    // The database is down, so there's no record of what was already sent.
    // The day in the key keeps it to one email a day (Resend skips repeats).
    const failing = results.filter(r => r.status === 'bad');
    if (alert && failing.length) {
      await notifyAdminHealth({ failing, stillFailing: [], recovered: [] }, `health-no-database/${now.toISOString().slice(0, 10)}`);
    }
    return;
  }
  const prev = new Map(stored.map(r => [r.id, r]));
  const failing: HealthResult[] = [];
  const stillFailing: HealthResult[] = [];
  const recovered: HealthResult[] = [];

  const rows = results.map(r => {
    const p = prev.get(r.id);
    const consecutive = p && now.getTime() - p.checked_at.getTime() < CONSECUTIVE_MS;
    const failCount = r.status === 'bad' ? (consecutive ? p.fail_count : 0) + 1 : 0;
    const failsNeeded = DATABASE_CHECKS.has(r.id) ? 1 : FAILS_BEFORE_ALERT;
    let alertedAt = p?.alerted_at ?? null;
    if (alert) {
      if (r.status === 'bad' && (alertedAt || failCount >= failsNeeded)) {
        if (!alertedAt) { failing.push(r); alertedAt = now; }
        else if (now.getTime() - alertedAt.getTime() >= REMIND_EVERY_MS) { stillFailing.push(r); alertedAt = now; }
      } else if (r.status !== 'bad' && alertedAt) {
        recovered.push(r);
        alertedAt = null;
      }
    }
    return {
      id: r.id, status: r.status, label: r.label, detail: r.detail ?? null,
      checked_at: now,
      status_since: p && p.status === r.status ? p.status_since : now,
      fail_count: failCount,
      alerted_at: alertedAt,
    };
  });

  await Promise.all(rows.map(row =>
    db.insert(healthChecks).values(row).onConflictDoUpdate({ target: healthChecks.id, set: row })));
  await db.delete(healthChecks).where(notInArray(healthChecks.id, rows.map(r => r.id)));

  if (failing.length || stillFailing.length || recovered.length) {
    await Promise.allSettled([
      notifyAdminHealth({ failing, stillFailing, recovered }),
      pushAdmins('health', healthPush(failing, stillFailing, recovered)),
    ]);
  }
}

function healthPush(failing: HealthResult[], stillFailing: HealthResult[], recovered: HealthResult[]) {
  const down = [...failing, ...stillFailing];
  if (down.length === 0) {
    return { title: 'ParkQuest is back to normal', body: recovered.map(r => r.label).join(' · '), url: `${APEX}/admin` };
  }
  return {
    title: down.length === 1 ? 'ParkQuest: a health check is failing' : `ParkQuest: ${down.length} health checks are failing`,
    body: down.map(r => r.label).join(' · '),
    url: `${APEX}/admin`,
  };
}

export async function getStoredHealth(): Promise<AppHealth> {
  const rows = await db.select().from(healthChecks);
  const lastRun = rows.reduce<Date | null>((max, r) => (!max || r.checked_at > max ? r.checked_at : max), null);
  return {
    lastRunAt: lastRun ? lastRun.toISOString() : null,
    checks: sortChecks(rows.map(r => ({
      id: r.id, status: r.status as HealthStatus, label: r.label, detail: r.detail ?? undefined,
      since: r.status_since.toISOString(), checkedAt: r.checked_at.toISOString(),
    }))),
  };
}

/**
 * Results only get stored (and alerts sent) from production. Previews and
 * laptops share its database, so their Check now shows results without
 * storing them, or they'd overwrite production's with their own settings.
 */
export const canStoreHealth = () => process.env.VERCEL_ENV === 'production';
export const shouldAlert = () => process.env.VERCEL_ENV === 'production';
