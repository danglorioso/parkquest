import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { getEmailHealth, type CheckTone, type EmailLogRow } from '@/lib/adminEmail';
import { AdminPageHeader, Panel, StatTile, StatStrip, StatusPill, dayHeading, etTime, fmt, type PillTone } from '@/components/admin/kit';
import { EmailActions } from './EmailActions';

// v2.1 redesign admin Email (session 43): a pass list of what has to be right
// for ParkQuest's emails to land, the delivery numbers of the recent emails,
// and Resend's log of them. Run checks re-reads; Send me a test is the only
// thing here that sends.

export const dynamic = 'force-dynamic';

const ICON: Record<CheckTone, { Icon: typeof CheckCircle2; color: string }> = {
  good: { Icon: CheckCircle2, color: 'var(--status-good)' },
  warn: { Icon: AlertTriangle, color: 'var(--status-warning)' },
  bad: { Icon: XCircle, color: 'var(--destructive)' },
};

const STATUS: Record<string, { tone: PillTone; label: string }> = {
  delivered: { tone: 'good', label: 'Delivered' },
  opened: { tone: 'good', label: 'Opened' },
  clicked: { tone: 'good', label: 'Clicked' },
  sent: { tone: 'info', label: 'Sent' },
  queued: { tone: 'info', label: 'Queued' },
  scheduled: { tone: 'info', label: 'Scheduled' },
  delivery_delayed: { tone: 'warn', label: 'Delayed' },
  bounced: { tone: 'bad', label: 'Bounced' },
  complained: { tone: 'bad', label: 'Marked spam' },
  failed: { tone: 'bad', label: 'Failed' },
  suppressed: { tone: 'bad', label: 'Suppressed' },
  canceled: { tone: 'plain', label: 'Canceled' },
};

const etDayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso));

function byDay(rows: EmailLogRow[]) {
  const days: { day: string; rows: EmailLogRow[] }[] = [];
  for (const r of rows) {
    const day = etDayOf(r.at);
    const last = days[days.length - 1];
    if (last?.day === day) last.rows.push(r); else days.push({ day, rows: [r] });
  }
  return days;
}

export default async function EmailPage() {
  if (!(await requireAdmin())) redirect('/');
  const h = await getEmailHealth();
  const today = etDayOf(new Date().toISOString());
  const c = h.counts;
  const pct = (n: number) => (c.total ? `${Math.round((n / c.total) * 100)}%` : '—');
  const passing = h.checks.filter(x => x.tone === 'good').length;

  return (
    <>
      <AdminPageHeader title="Email" subtitle="Whether ParkQuest’s emails are reaching people" actions={<EmailActions canSend={h.configured} />} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {h.configured && !h.logError && (
          <StatStrip>
            <StatTile label="Recent emails" value={fmt(c.total)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>The last {fmt(c.total)} Resend kept</div>} />
            <StatTile label="Delivered" value={pct(c.delivered)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(c.delivered)} of {fmt(c.total)}</div>} />
            <StatTile label="Opened" value={fmt(c.opened)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Only if open tracking is on</div>} />
            <StatTile label="Bounced" value={fmt(c.bounced)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{pct(c.bounced)}</div>} />
            <StatTile label="Marked spam" value={fmt(c.complained)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{pct(c.complained)}</div>} />
            <StatTile label="Failed or waiting" value={fmt(c.failed + c.pending)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(c.failed)} failed · {fmt(c.pending)} waiting</div>} />
          </StatStrip>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <Panel title="Checks" sub={`${passing} of ${h.checks.length} passing`}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {h.checks.map((x, i) => {
                const { Icon, color } = ICON[x.tone];
                return (
                  <div key={x.id} style={{ display: 'flex', gap: 10, padding: '10px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none' }}>
                    <Icon style={{ width: 18, height: 18, color, flexShrink: 0, marginTop: 1 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>{x.label}</div>
                      {(x.detail || x.at) && (
                        <div style={{ fontSize: 13, color: 'var(--ink-mute)', overflowWrap: 'anywhere' }}>
                          {x.detail}{x.detail && x.at ? ' · ' : ''}{x.at ? `${dayHeading(etDayOf(x.at), today)}, ${etTime(x.at)}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {!h.configured && (
              <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--ink-mute)' }}>
                Local servers run without the key on purpose. On parkquest.me it’s set in Vercel.
              </p>
            )}
          </Panel>

          <Panel title="Recent emails" sub={h.configured ? 'From Resend’s log, newest first. Sign-in codes come from Clerk and aren’t here.' : undefined}>
            {!h.configured ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Needs the email key.</p>
              : h.logError ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Resend didn’t return the log: {h.logError}</p>
              : h.emails.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing sent yet.</p>
              : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {byDay(h.emails).map(d => (
                    <div key={d.day}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-mute)', padding: '4px 0' }}>{dayHeading(d.day, today)}</div>
                      {d.rows.map((r, i) => {
                        const s = STATUS[r.status] ?? { tone: 'plain' as PillTone, label: r.status };
                        return (
                          <div key={r.id} className="grid grid-cols-[1fr_auto] gap-x-3 md:grid-cols-[64px_minmax(0,1fr)_auto]" style={{ alignItems: 'baseline', padding: '8px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none' }}>
                            <span className="hidden md:block" style={{ fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>{etTime(r.at)}</span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 14, color: 'var(--ink)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.subject}</div>
                              <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.kind} · {r.to}</div>
                            </div>
                            <StatusPill tone={s.tone}>{s.label}</StatusPill>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
          </Panel>
        </div>
      </div>
    </>
  );
}
