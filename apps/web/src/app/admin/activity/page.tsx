import { redirect } from 'next/navigation';
import { Download } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { ACTIVITY_FILTERS, getActivity } from '@/lib/adminActivity';
import { ActivityDays } from '@/components/admin/ActivityRows';
import {
  AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, fmt, rangeSince } from '@/components/admin/kit';
import { Columns } from '@/components/admin/DashboardCharts';
import { Pagination } from '../Pagination';
import { LiveToggle } from './LiveToggle';

// v2.1 redesign admin Activity (session 42): the god view. Everything anyone
// did, newest first, grouped by day (see components/admin/ActivityRows.tsx
// for how a person's burst folds into one row).

export const dynamic = 'force-dynamic';

/** Rows as shown: a person's burst folds into one. */
const PAGE_SIZE = 60;

const TILES: { key: string; label: string }[] = [
  { key: 'all', label: 'Events' },
  { key: 'visits', label: 'Visits' },
  { key: 'posts', label: 'Posts' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'joined', label: 'New members' },
];

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<{ range?: string; type?: string; page?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const type = ACTIVITY_FILTERS.some(f => f.key === sp.type) ? sp.type! : 'all';
  const page = Math.max(1, Number(sp.page) || 1);
  const a = await getActivity(range, type, page, PAGE_SIZE);
  const b = a.bounds;
  const qs = (t: string) => `?range=${range}${t === 'all' ? '' : `&type=${t}`}`;
  const filterLabel = ACTIVITY_FILTERS.find(f => f.key === type)!.label;

  const total = a.series.reduce((s, p) => s + p.count, 0);
  const perDay = new Map(b.unit === 'day' ? a.series.map(p => [p.bucket, p.count]) : []);
  const perUnit = a.series.length ? total / a.series.length : 0;

  return (
    <>
      <AdminPageHeader
        title="Activity"
        subtitle={<>Everything anyone did, newest first. Times are Eastern.</>}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {page === 1 && <LiveToggle />}
            <a
              href={`/api/admin/activity/export${qs(type)}`}
              download
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', color: 'var(--ink-soft)', fontSize: 13.5, fontWeight: 600, textDecoration: 'none' }}
            >
              <Download style={{ width: 15, height: 15 }} strokeWidth={2} /> Export CSV
            </a>
            <RangeControl value={range} basePath="/admin/activity" query={type === 'all' ? '' : `&type=${type}`} />
          </div>
        }
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          {TILES.map(t => (
            <StatTile
              key={t.key}
              label={t.label}
              value={fmt(a.counts[t.key] ?? 0)}
              href={`/admin/activity${qs(t.key)}`}
              compare={<Comparison cur={a.counts[t.key] ?? 0} prev={a.prevCounts?.[t.key] ?? null} priorLabel={b.priorLabel} fallback={rangeSince(b)} />}
            />
          ))}
        </StatStrip>

        {a.hours ? (
          <Panel title={`${type === 'all' ? 'Events' : filterLabel} per hour`}>
            <Columns
              points={a.hours.map(p => ({ bucket: String(p.hour), value: p.count }))}
              unit="hour"
              noun={type === 'all' ? 'events' : filterLabel.toLowerCase()}
              idle={<>{fmt(total)} since midnight, Eastern</>}
            />
          </Panel>
        ) : (
          <Panel title={`${type === 'all' ? 'Events' : filterLabel} per ${b.unit}`}>
            <Columns
              points={a.series.map(p => ({ bucket: p.bucket, value: p.count }))}
              unit={b.unit}
              noun={type === 'all' ? 'events' : filterLabel.toLowerCase()}
              average={b.unit === 'day' ? 7 : undefined}
              idle={<>{fmt(total)} {b.during} · {perUnit >= 10 ? Math.round(perUnit) : perUnit >= 0.1 ? perUnit.toFixed(1) : 'under 0.1'} a {b.unit} on average</>}
            />
          </Panel>
        )}

        <Chips
          label="Event type"
          items={ACTIVITY_FILTERS.map(f => ({ key: f.key, label: f.label, count: a.counts[f.key] ?? 0, href: `/admin/activity${qs(f.key)}`, on: f.key === type }))}
        />

        <Panel>
          {a.events.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing {b.during}.</p>
          ) : (
            <ActivityDays events={a.events} today={b.end} dayCounts={perDay} />
          )}
          {(page > 1 || a.hasMore) && (
            <div style={{ marginTop: 14 }}>
              <Pagination page={page} hasMore={a.hasMore} basePath="/admin/activity" extraParams={`&range=${range}${type === 'all' ? '' : `&type=${type}`}`} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
