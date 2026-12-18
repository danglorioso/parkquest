import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { getEnrichedReports, getReportsSummary } from '@/lib/adminReports';
import { AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, StatusPill, REASON_LABEL, ago, dayLabel, fmt } from '@/components/admin/kit';
import { ReportCard } from './ReportCard';

// v2.1 redesign admin Reports (session 42): Open / Dismissed / Actioned, "All
// clear" when the queue is empty, recently resolved and time to resolve.

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'dismissed', 'actioned'] as const;
type Status = (typeof STATUSES)[number];
const LABEL: Record<Status, string> = { open: 'Open', dismissed: 'Dismissed', actioned: 'Actioned' };

/** "40 min", "5 h", "3 days". */
function duration(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} days`;
}

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; status?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const status: Status = (STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as Status) : 'open';
  const [s, list] = await Promise.all([getReportsSummary(range), getEnrichedReports(status)]);
  const b = s.bounds;
  const since = `Since ${dayLabel(b.start, true)}`;
  const q = (st: Status) => `?range=${range}${st === 'open' ? '' : `&status=${st}`}`;

  return (
    <>
      <AdminPageHeader
        title="Reports"
        subtitle="What people flagged, and what was done about it"
        actions={<RangeControl value={range} basePath="/admin/reports" query={status === 'open' ? '' : `&status=${status}`} />}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="Open now" value={fmt(s.byStatus.open)}
            compare={<div style={{ fontSize: 12.5, fontWeight: s.byStatus.open ? 650 : 500, color: s.byStatus.open ? 'var(--destructive)' : 'var(--status-good)' }}>{s.byStatus.open ? `Oldest waiting ${s.oldestOpen ? ago(s.oldestOpen).replace(' ago', '') : ''}` : 'All clear'}</div>} />
          <StatTile label="New reports" value={fmt(s.added.cur)} compare={<Comparison {...s.added} priorLabel={b.priorLabel} goodWhenUp={false} fallback={since} />} />
          <StatTile label="Resolved" value={fmt(s.resolved.cur)} compare={<Comparison {...s.resolved} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Time to resolve" value={s.medianHours.cur != null ? duration(s.medianHours.cur) : '—'}
            compare={s.medianHours.cur != null && s.medianHours.prev != null && b.priorLabel
              ? <div style={{ fontSize: 12.5, color: s.medianHours.cur <= s.medianHours.prev ? 'var(--status-good)' : 'var(--destructive)', fontWeight: 600 }}>{s.medianHours.cur <= s.medianHours.prev ? '↓' : '↑'} median <span style={{ color: 'var(--ink-mute)', fontWeight: 500 }}>vs {duration(s.medianHours.prev)} {b.priorLabel}</span></div>
              : <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{s.medianHours.cur != null ? 'Median' : `Nothing resolved in ${b.label.toLowerCase()}`}</div>} />
          <StatTile label="All time" value={fmt(s.byStatus.open + s.byStatus.dismissed + s.byStatus.actioned)}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(s.byStatus.actioned)} actioned · {fmt(s.byStatus.dismissed)} dismissed</div>} />
        </StatStrip>

        <Chips label="Status" items={STATUSES.map(st => ({ key: st, label: LABEL[st], count: s.byStatus[st], href: `/admin/reports${q(st)}`, on: st === status }))} />

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Panel style={{ padding: '6px 20px' }}>
            {list.length === 0 ? (
              status === 'open' ? (
                <div style={{ padding: '36px 0', textAlign: 'center' }}>
                  <ShieldCheck style={{ width: 30, height: 30, color: 'var(--status-good)', margin: '0 auto' }} strokeWidth={1.8} />
                  <div style={{ fontSize: 18, fontWeight: 750, color: 'var(--ink)', marginTop: 8 }}>All clear</div>
                  <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--ink-mute)' }}>Nothing is waiting for a decision.</p>
                </div>
              ) : (
                <p style={{ margin: 0, padding: '18px 0', fontSize: 14, color: 'var(--ink-mute)' }}>No {LABEL[status].toLowerCase()} reports.</p>
              )
            ) : (
              list.map((r, i) => <ReportCard key={r.id} r={r} first={i === 0} />)
            )}
            {list.length === 100 && <p style={{ margin: 0, padding: '10px 0 14px', fontSize: 13, color: 'var(--ink-mute)' }}>Showing the latest 100.</p>}
          </Panel>

          <Panel title="Recently resolved">
            {s.recent.length === 0 ? (
              <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing resolved yet.</p>
            ) : (
              <div>
                {s.recent.map((r, i) => (
                  <div key={r.id} style={{ padding: '9px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                      <span style={{ fontSize: 13.5, color: 'var(--ink)', fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.target_type === 'user' ? 'Profile' : r.target_type === 'post' ? 'Post' : 'Comment'}
                        {r.target_username && <> by {r.target_username ? <Link href={`/admin/users/${encodeURIComponent(r.target_username)}`} className="pq-admin-person" style={{ color: 'inherit', textDecoration: 'none' }}>@{r.target_username}</Link> : null}</>}
                      </span>
                      <StatusPill tone={r.status === 'actioned' ? 'bad' : 'plain'}>{r.status === 'actioned' ? 'Actioned' : 'Dismissed'}</StatusPill>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', marginTop: 2 }}>
                      {REASON_LABEL[r.reason] ?? r.reason} · resolved in {duration(r.hours)}{r.reviewer ? ` by @${r.reviewer}` : ''} · {ago(r.reviewed_at)}
                    </div>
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
