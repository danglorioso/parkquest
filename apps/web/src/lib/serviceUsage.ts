import { clerkClient } from '@clerk/nextjs/server';
import { unstable_cache } from 'next/cache';
import { dailyPace, usagePace, type UsagePace } from '@/lib/usagePace';

// This month's use of each paid-for service against what its plan includes,
// for "Usage and limits" in the admin dashboard (web and app). Every figure
// comes from the service's own API, never from our database, and is kept for
// an hour or more so opening the dashboard costs next to nothing.
//
// The text is written here so the web and the app read the same.

export interface UsageMeter {
  label: string;
  /** "98.4 of 100 hours" */
  amount: string;
  /** Share of the plan's allowance; above 1 is beyond it. Null when the plan has no allowance to measure against. */
  ratio: number | null;
  detail?: string;
  /** Only for allowances that reset. */
  pace?: UsagePace;
}
export interface ServiceUsage {
  id: 'neon' | 'vercel' | 'clerk' | 'resend';
  name: string;
  plan: string;
  meters: UsageMeter[];
  /** Why there's nothing to show. */
  problem?: string;
}

const TIMEOUT_MS = 20_000;
const HOUR = 3600;
const DAY_MS = 24 * HOUR * 1000;
const GB = 1000 ** 3;

const count = (n: number) => Math.round(n).toLocaleString('en-US');
const dollars = (n: number) => `$${n.toFixed(2)}`;
const day = (iso: string | number, timeZone = 'UTC') =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone });
const monthStart = (now = new Date()) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
const nextMonth = (now = new Date()) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);

async function getJson<T>(url: string, token: string): Promise<{ body: T; headers: Headers }> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return { body: await res.json() as T, headers: res.headers };
}

// ── Neon ────────────────────────────────────────────────────────────────────
// Free: 100 compute hours and 5 GB of transfer a month, then the database is
// switched off until the next month. Paid plans include no compute hours.
// Prices as of December 2026: neon.com/pricing.

const NEON_FREE_HOURS = 100;
const NEON_FREE_TRANSFER = 5 * GB;
const NEON_PAID_TRANSFER = 500 * GB;
const NEON_BRANCHES = 10;
const NEON_HOUR_PRICE: Record<string, number> = { launch: 0.106, scale: 0.222 };

async function neonUsage(): Promise<ServiceUsage> {
  const base = { id: 'neon' as const, name: 'Neon (database)', plan: '', meters: [] };
  const key = process.env.NEON_API_KEY;
  const project = process.env.NEON_PROJECT_ID;
  if (!key || !project) return { ...base, problem: 'NEON_API_KEY or NEON_PROJECT_ID isn’t set.' };

  const api = `https://console.neon.tech/api/v2/projects/${project}`;
  const [{ body: { project: p } }, { body: { branches } }] = await Promise.all([
    getJson<{ project: {
      compute_time_seconds: number; data_transfer_bytes: number; consumption_period_start: string; consumption_period_end: string;
      owner?: { subscription_type?: string };
    } }>(api, key),
    getJson<{ branches: unknown[] }>(`${api}/branches`, key),
  ]);

  const type = p.owner?.subscription_type ?? '';
  const free = type.startsWith('free');
  const hours = p.compute_time_seconds / HOUR;
  const resets = `Resets ${day(p.consumption_period_end)}`;
  const price = Object.entries(NEON_HOUR_PRICE).find(([name]) => type.startsWith(name))?.[1];
  const start = Date.parse(p.consumption_period_start);
  const end = Date.parse(p.consumption_period_end);
  const pace = (ratio: number) => usagePace(ratio, start, end);
  // Paid compute has no limit to pace against, so this projects the bill, and
  // the free plan's hours show whether going back to it would work.
  const heading = pace(hours / NEON_FREE_HOURS).projected;
  const hoursByEnd = heading === null ? null : heading * NEON_FREE_HOURS;
  const paidDetail = [
    price ? `At most ${dollars(hours * price)} so far` : 'Every hour is billed',
    hoursByEnd !== null && `On pace for ${Math.round(hoursByEnd)} hours${price ? `, at most ${dollars(hoursByEnd * price)},` : ''} by ${day(end)} (Free includes ${NEON_FREE_HOURS})`,
  ].filter(Boolean).join(' · ');
  const transferLimit = free ? NEON_FREE_TRANSFER : NEON_PAID_TRANSFER;
  return {
    ...base,
    plan: free ? 'Free plan' : type ? `${type[0].toUpperCase()}${type.slice(1).replace(/_v\d+$/, '')} plan` : '',
    meters: [
      free
        ? {
            label: 'Compute', amount: `${hours.toFixed(1)} of ${NEON_FREE_HOURS} hours`, ratio: hours / NEON_FREE_HOURS,
            pace: pace(hours / NEON_FREE_HOURS),
            detail: `At ${NEON_FREE_HOURS}, the site and app go offline until ${day(p.consumption_period_end)}`,
          }
        : {
            label: 'Compute', amount: `${hours.toFixed(1)} hours`, ratio: null,
            detail: paidDetail,
          },
      {
        label: 'Data transfer', amount: `${(p.data_transfer_bytes / GB).toFixed(2)} of ${transferLimit / GB} GB`,
        ratio: p.data_transfer_bytes / transferLimit, detail: resets,
        pace: pace(p.data_transfer_bytes / transferLimit),
      },
      { label: 'Branches', amount: `${branches.length} of ${NEON_BRANCHES}`, ratio: branches.length / NEON_BRANCHES, detail: 'Live database, backups, and copies' },
    ],
  };
}

// ── Vercel ──────────────────────────────────────────────────────────────────
// Pro: $20 a month, which comes back as $20 of usage credit. Past the credit,
// usage is billed on top. The credit covers every project in the account, so
// this counts them all and says what ParkQuest's share is.

const VERCEL_CREDIT = 20;

interface VercelCharge {
  BilledCost: number | null; EffectiveCost: number | null;
  ChargeCategory: string; PricingCategory: string;
  BillingPeriodStart: string; BillingPeriodEnd: string;
  Tags?: { ProjectId?: string } | null;
}

async function vercelUsage(): Promise<ServiceUsage> {
  const base = { id: 'vercel' as const, name: 'Vercel (hosting)', plan: 'Pro plan', meters: [] };
  const token = process.env.VERCEL_BILLING_TOKEN;
  const team = process.env.VERCEL_BILLING_TEAM_ID;
  if (!token || !team) return { ...base, problem: 'Add VERCEL_BILLING_TOKEN and VERCEL_BILLING_TEAM_ID in Vercel to see this.' };

  const q = new URLSearchParams({
    from: new Date(Date.now() - 31 * DAY_MS).toISOString(), to: new Date(Date.now() + DAY_MS).toISOString(), teamId: team,
  });
  const res = await fetch(`https://api.vercel.com/v1/billing/charges?${q}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS * 2),
  });
  if (!res.ok || !res.body) throw new Error(`api.vercel.com answered ${res.status}`);

  // One charge per line, about 20 MB a month, so add it up as it arrives.
  // The range covers two billing periods; only the latest counts.
  let period = '', end = '', credit = 0, beyond = 0, all = 0, ours = 0;
  const add = (line: string) => {
    if (!line.trim()) return;
    const c = JSON.parse(line) as VercelCharge;
    if (c.ChargeCategory !== 'Usage' || c.BillingPeriodStart < period) return;
    if (c.BillingPeriodStart > period) {
      period = c.BillingPeriodStart; end = c.BillingPeriodEnd;
      credit = beyond = all = ours = 0;
    }
    const cost = c.EffectiveCost ?? 0;
    if (c.PricingCategory === 'Committed') credit += cost;
    beyond += c.BilledCost ?? 0;
    all += cost;
    if (c.Tags?.ProjectId && c.Tags.ProjectId === process.env.VERCEL_PROJECT_ID) ours += cost;
  };
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop() ?? '';
    lines.forEach(add);
  }
  add(rest + decoder.decode());
  if (!period) return { ...base, problem: 'Vercel returned no charges.' };

  const share = process.env.VERCEL_PROJECT_ID ? `ParkQuest is ${dollars(ours)} of ${dollars(all)} across every project` : `${dollars(all)} across every project`;
  // Some usage is billed before the credit runs out, so the pace counts both.
  const pace = usagePace(all / VERCEL_CREDIT, Date.parse(period), Date.parse(end), { timeZone: 'America/Los_Angeles' });
  const extra = pace.projected === null ? null : Math.max(beyond, (pace.projected - 1) * VERCEL_CREDIT);
  return {
    ...base,
    meters: [
      { label: 'Included credit', amount: `${dollars(credit)} of $${VERCEL_CREDIT}`, ratio: credit / VERCEL_CREDIT, detail: `Resets ${day(end, 'America/Los_Angeles')} · ${share}`,
        pace: pace.level === 3 ? { ...pace, text: 'Usage is past the credit' } : pace },
      {
        label: 'Beyond the credit', amount: dollars(beyond), ratio: null,
        detail: `Billed on top of the $20 plan${extra ? ` · On pace for about ${dollars(extra)} by ${day(end, 'America/Los_Angeles')}` : ''}`,
      },
    ],
  };
}

// ── Clerk ───────────────────────────────────────────────────────────────────
// Free: 50,000 monthly retained users, meaning people who come back in a month
// at least a day after signing up. Clerk has no API for its own count, so this
// works it out from everyone's last activity.

const CLERK_FREE_USERS = 50_000;

async function clerkUsage(): Promise<ServiceUsage> {
  const clerk = await clerkClient();
  const since = monthStart();
  let retained = 0;
  for (let offset = 0; ; offset += 500) {
    const { data, totalCount } = await clerk.users.getUserList({ last_active_at_since: since, limit: 500, offset });
    retained += data.filter(u => u.lastActiveAt && u.lastActiveAt - u.createdAt >= DAY_MS).length;
    if (data.length === 0 || offset + data.length >= totalCount) break;
  }
  return {
    id: 'clerk', name: 'Clerk (sign-in)', plan: 'Free plan',
    meters: [{
      label: 'Returning users', amount: `${count(retained)} of ${count(CLERK_FREE_USERS)}`, ratio: retained / CLERK_FREE_USERS,
      detail: `Worked out from last activity · Resets ${day(nextMonth())}`,
      pace: usagePace(retained / CLERK_FREE_USERS, since, nextMonth()),
    }],
  };
}

// ── Resend ──────────────────────────────────────────────────────────────────
// Free: 3,000 emails a month and 100 a day (UTC), counting each recipient, and
// received emails too. Resend reports its own count in response headers; if
// they're missing, this counts the sent emails instead.

const RESEND_MONTH = 3000;
const RESEND_DAY = 100;

interface SentEmail { id: string; created_at: string; to?: string[] | string | null; cc?: string[] | string | null; bcc?: string[] | string | null }

const recipients = (e: SentEmail) =>
  Math.max(1, [e.to, e.cc, e.bcc].reduce((n, v) => n + (Array.isArray(v) ? v.length : v ? 1 : 0), 0));

/** "2026-04-03 22:13:42.674981+00" as milliseconds. */
const resendTime = (s: string) => Date.parse(s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));

async function resendUsage(): Promise<ServiceUsage> {
  const base = { id: 'resend' as const, name: 'Resend (email)', plan: 'Free plan', meters: [] };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ...base, problem: 'RESEND_API_KEY isn’t set here.' };

  const page = (after?: string) =>
    getJson<{ data: SentEmail[]; has_more: boolean }>(`https://api.resend.com/emails?limit=100${after ? `&after=${after}` : ''}`, key);
  let { body, headers } = await page();
  const header = (name: string) => {
    const v = headers.get(name);
    return v !== null && /^\d+$/.test(v.trim()) ? Number(v) : null;
  };
  let month = header('x-resend-monthly-quota');
  let today = header('x-resend-daily-quota');
  const exact = month !== null && today !== null;
  if (!exact) {
    const monthFrom = monthStart();
    const dayFrom = Date.now() - (Date.now() % DAY_MS);
    let m = 0, d = 0;
    // Newest first. 40 pages is past the month's limit.
    for (let i = 0; i < 40; i++) {
      for (const e of body.data) {
        const at = resendTime(e.created_at);
        if (at >= monthFrom) m += recipients(e);
        if (at >= dayFrom) d += recipients(e);
      }
      const last = body.data.at(-1);
      if (!body.has_more || !last || resendTime(last.created_at) < monthFrom) break;
      ({ body, headers } = await page(last.id));
    }
    month ??= m;
    today ??= d;
  }
  return {
    ...base,
    meters: [
      { label: 'This month', amount: `${count(month!)} of ${count(RESEND_MONTH)} emails`, ratio: month! / RESEND_MONTH, detail: exact ? undefined : 'Sent emails only; received ones count too', pace: usagePace(month! / RESEND_MONTH, monthStart(), nextMonth()) },
      { label: 'Today', amount: `${count(today!)} of ${count(RESEND_DAY)} emails`, ratio: today! / RESEND_DAY, detail: 'Past either limit, emails stop sending', pace: dailyPace(today! / RESEND_DAY) },
    ],
  };
}

// ── All of them ─────────────────────────────────────────────────────────────

// A failed lookup throws, so it's never cached.
const cached = (name: string, load: () => Promise<ServiceUsage>, hours: number) =>
  unstable_cache(load, ['service-usage', name], { revalidate: hours * HOUR });

// The names carry a version, so a deploy that changes the shape doesn't read old copies.
const SERVICES: { id: ServiceUsage['id']; name: string; load: () => Promise<ServiceUsage>; fresh: () => Promise<ServiceUsage> }[] = [
  { id: 'neon', name: 'Neon (database)', load: cached('neon-2', neonUsage, 1), fresh: neonUsage },
  { id: 'vercel', name: 'Vercel (hosting)', load: cached('vercel-2', vercelUsage, 6), fresh: vercelUsage },
  { id: 'clerk', name: 'Clerk (sign-in)', load: cached('clerk-2', clerkUsage, 6), fresh: clerkUsage },
  { id: 'resend', name: 'Resend (email)', load: cached('resend-2', resendUsage, 1), fresh: resendUsage },
];

/** `skipCache` leaves out the saved copies, which can be from before a cycle reset. */
export function getServiceUsage({ skipCache = false } = {}): Promise<ServiceUsage[]> {
  return Promise.all(SERVICES.map(async ({ id, name, load, fresh }) => {
    try {
      return await (skipCache ? fresh() : load());
    } catch (error) {
      console.error(`Usage lookup failed for ${id}:`, error);
      return { id, name, plan: '', meters: [], problem: `${name.split(' ')[0]} didn’t answer. Try again later.` };
    }
  }));
}
