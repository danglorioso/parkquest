import { resolveTxt } from 'node:dns/promises';
import { Resend } from 'resend';
import { REPORTS_EMAIL } from '@/lib/notifyAdmin';

// v2.1 redesign admin Email (session 43): the checks that decide whether
// ParkQuest's emails land (key set, key works, each sending domain verified
// with SPF, DKIM and DMARC, the last admin alert delivered) and Resend's log
// of recent emails. Everything here only reads; nothing sends.

export type CheckTone = 'good' | 'warn' | 'bad';
export interface EmailCheck { id: string; tone: CheckTone; label: string; detail?: string; at?: string }

export interface EmailDomain {
  name: string;
  status: string;
  region: string;
  spf: string | null;
  dkim: string | null;
  dmarc: 'found' | 'missing' | 'unknown';
  dmarcPolicy: string | null;
}

export type EmailKind = 'Welcome' | 'Moderation alert' | 'Feedback' | 'New member alert' | 'Test' | 'Other';
export interface EmailLogRow {
  id: string;
  at: string;
  kind: EmailKind;
  to: string;
  subject: string;
  status: string;
}

export interface EmailHealth {
  configured: boolean;
  checks: EmailCheck[];
  domains: EmailDomain[];
  emails: EmailLogRow[];
  logError: string | null;
  counts: { total: number; delivered: number; bounced: number; complained: number; opened: number; failed: number; pending: number };
}

// Resend's last_event, grouped the way the page counts them.
const DELIVERED = new Set(['delivered', 'opened', 'clicked']);
const BOUNCED = new Set(['bounced']);
const FAILED = new Set(['failed', 'suppressed', 'canceled']);
const PENDING = new Set(['queued', 'scheduled', 'sent', 'delivery_delayed']);

function kindOf(from: string, subject: string, to: string[]): EmailKind {
  const f = from.toLowerCase();
  if (subject === 'ParkQuest test email') return 'Test';
  if (f.includes('moderation@')) return 'Moderation alert';
  if (f.includes('feedback@')) return 'Feedback';
  if (subject.startsWith('ParkQuest: new user')) return 'New member alert';
  if (subject === 'Welcome to ParkQuest') return 'Welcome';
  if (to.includes(REPORTS_EMAIL)) return 'Moderation alert';
  return 'Other';
}

// DMARC lives at _dmarc.<domain>; a subdomain without its own record falls
// back to the parent domain's (send.parkquest.me → parkquest.me).
async function dmarcFor(domain: string): Promise<{ dmarc: EmailDomain['dmarc']; policy: string | null }> {
  const parts = domain.split('.');
  const candidates = [domain, ...(parts.length > 2 ? [parts.slice(-2).join('.')] : [])];
  let failed = false;
  for (const d of candidates) {
    try {
      const txt = (await resolveTxt(`_dmarc.${d}`)).map(r => r.join(''));
      const rec = txt.find(t => t.toLowerCase().startsWith('v=dmarc1'));
      if (rec) return { dmarc: 'found', policy: /(?:^|;)\s*p=([a-z]+)/i.exec(rec)?.[1]?.toLowerCase() ?? null };
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'ENOTFOUND' && code !== 'ENODATA') failed = true;
    }
  }
  return { dmarc: failed ? 'unknown' : 'missing', policy: null };
}

function worst(statuses: string[]): string | null {
  if (statuses.length === 0) return null;
  if (statuses.every(s => s === 'verified')) return 'verified';
  return statuses.find(s => s === 'failed') ?? statuses.find(s => s !== 'verified') ?? null;
}

const EMPTY_COUNTS = { total: 0, delivered: 0, bounced: 0, complained: 0, opened: 0, failed: 0, pending: 0 };

export async function getEmailHealth(): Promise<EmailHealth> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return {
      configured: false,
      checks: [{ id: 'key', tone: 'bad', label: 'Email key is missing', detail: 'RESEND_API_KEY isn’t set here, so no email can send' }],
      domains: [], emails: [], logError: null, counts: EMPTY_COUNTS,
    };
  }

  const resend = new Resend(apiKey);
  const checks: EmailCheck[] = [{ id: 'key', tone: 'good', label: 'Email key is set' }];

  const list = await resend.domains.list();
  if (list.error) {
    checks.push({ id: 'works', tone: 'bad', label: 'Resend turned the key down', detail: list.error.message });
    return { configured: true, checks, domains: [], emails: [], logError: null, counts: EMPTY_COUNTS };
  }
  checks.push({ id: 'works', tone: 'good', label: 'Resend accepts the key' });

  // One at a time: Resend allows only a few requests a second.
  const domains: EmailDomain[] = [];
  for (const d of list.data?.data ?? []) {
    const full = await resend.domains.get(d.id);
    const records = full.data?.records ?? [];
    const { dmarc, policy } = await dmarcFor(d.name);
    domains.push({
      name: d.name, status: d.status, region: d.region,
      spf: worst(records.filter(r => r.record === 'SPF').map(r => r.status)),
      dkim: worst(records.filter(r => r.record === 'DKIM').map(r => r.status)),
      dmarc, dmarcPolicy: policy,
    });
  }
  if (domains.length === 0) {
    checks.push({ id: 'domain', tone: 'bad', label: 'No sending domain on the Resend account' });
  }
  for (const d of domains) {
    const parts = [
      `SPF ${d.spf ?? '—'}`,
      `DKIM ${d.dkim ?? '—'}`,
      d.dmarc === 'found' ? `DMARC ${d.dmarcPolicy ? `p=${d.dmarcPolicy}` : 'found'}` : d.dmarc === 'missing' ? 'no DMARC record' : 'DMARC couldn’t be looked up',
    ];
    const ok = d.status === 'verified' && d.spf === 'verified' && d.dkim === 'verified';
    checks.push({
      id: `domain-${d.name}`,
      tone: !ok ? 'bad' : d.dmarc === 'found' ? 'good' : 'warn',
      label: ok ? `${d.name} is verified` : `${d.name} is ${d.status.replace(/_/g, ' ')}`,
      detail: parts.join(' · '),
    });
  }

  const log = await resend.emails.list({ limit: 100 });
  let emails: EmailLogRow[] = [];
  let logError: string | null = null;
  if (log.error) {
    logError = log.error.message;
  } else {
    emails = (log.data?.data ?? []).map(e => ({
      id: e.id,
      at: new Date(e.created_at).toISOString(),
      kind: kindOf(e.from, e.subject, e.to),
      to: e.to.join(', '),
      subject: e.subject,
      status: e.last_event,
    }));
  }

  const alert = emails.find(e => e.to.includes(REPORTS_EMAIL) && e.kind !== 'Test');
  if (logError) {
    checks.push({ id: 'alert', tone: 'warn', label: 'Couldn’t read the email log', detail: logError });
  } else if (!alert) {
    checks.push({ id: 'alert', tone: 'warn', label: 'No admin alert in the last 100 emails', detail: `Alerts go to ${REPORTS_EMAIL}` });
  } else {
    const tone: CheckTone = DELIVERED.has(alert.status) ? 'good' : PENDING.has(alert.status) ? 'warn' : 'bad';
    checks.push({
      id: 'alert', tone,
      label: tone === 'good' ? 'The last admin alert was delivered' : `The last admin alert is ${alert.status.replace(/_/g, ' ')}`,
      detail: alert.subject,
      at: alert.at,
    });
  }

  const counts = {
    total: emails.length,
    delivered: emails.filter(e => DELIVERED.has(e.status)).length,
    opened: emails.filter(e => e.status === 'opened' || e.status === 'clicked').length,
    bounced: emails.filter(e => BOUNCED.has(e.status)).length,
    complained: emails.filter(e => e.status === 'complained').length,
    failed: emails.filter(e => FAILED.has(e.status)).length,
    pending: emails.filter(e => PENDING.has(e.status)).length,
  };

  return { configured: true, checks, domains, emails, logError, counts };
}
