import { useState } from 'react';
import { Text } from '@/components/Text';
import { ACTIVITY_FILTERS, getAdminPage, useAdminRange } from '@/lib/adminPages';
import {
  AdminScreen, BarChart, Chips, Comparison, Panel, RangeHeader, ShowMore, Tile, TileGrid,
  bucketLabel, fmt, st, useAdminPaged, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';
import { ActivityDays } from '@/components/admin/ActivityRows';

// The app's admin activity log (v2.1 redesign, item 58; new in the app), on
// the web admin's data (/api/admin/pages/activity): everything anyone did,
// newest first, grouped by day, with a person's bursts folded into one row.

const TILES: { key: string; label: string }[] = [
  { key: 'all', label: 'Events' },
  { key: 'visits', label: 'Visits' },
  { key: 'posts', label: 'Posts' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'joined', label: 'New members' },
];

export default function Activity() {
  const range = useAdminRange();
  const [type, setType] = useState('all');
  const res = useAdminPaged(
    (tok, page) => getAdminPage(tok, 'activity', range, { filter: type, page }),
    r => r.events,
    [range, type],
  );
  const a = res.data;
  const b = a?.bounds;
  const filterLabel = ACTIVITY_FILTERS.find(f => f.key === type)?.label ?? 'Events';
  const total = a ? a.series.reduce((s, p) => s + p.count, 0) : 0;
  const perUnit = a?.series.length ? total / a.series.length : 0;
  const perDay = new Map(a && b?.unit === 'day' ? a.series.map(p => [p.bucket.slice(0, 10), p.count]) : []);
  const noun = type === 'all' ? 'events' : filterLabel.toLowerCase();

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {a && b && (
        <>
          <TileGrid>
            {TILES.map(t => (
              <Tile key={t.key} label={t.label} value={fmt(a.counts[t.key] ?? 0)} onPress={() => setType(t.key)}
                compare={<Comparison cur={a.counts[t.key] ?? 0} prev={a.prevCounts?.[t.key] ?? null} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
            ))}
          </TileGrid>

          {a.hours ? (
            // Today: one bar per Eastern hour, since a day series would be one bar.
            <Panel title={`${type === 'all' ? 'Events' : filterLabel} per hour`}>
              <BarChart
                data={a.hours.map(p => ({ bucket: String(p.hour), value: p.count }))}
                idle={`${fmt(total)} since midnight, Eastern`}
                label={(bk, v) => `${bucketLabel(bk, 'hour')} · ${v == null ? 'still to come' : `${fmt(v)} ${noun}`}`}
                ends={['12 am', '11 pm']}
              />
            </Panel>
          ) : (
            <Panel title={`${type === 'all' ? 'Events' : filterLabel} per ${b.unit}`}>
              <BarChart
                data={a.series.map(p => ({ bucket: p.bucket.slice(0, 10), value: p.count }))}
                idle={`${fmt(total)} ${rangeDuring(b)} · ${perUnit >= 10 ? Math.round(perUnit) : perUnit >= 0.1 ? perUnit.toFixed(1) : 'under 0.1'} a ${b.unit} on average`}
                label={(bk, v) => `${bucketLabel(bk, b.unit)} · ${fmt(v ?? 0)} ${noun}`}
              />
            </Panel>
          )}

          <Chips items={ACTIVITY_FILTERS.map(f => ({ key: f.key, label: f.label, count: a.counts[f.key] ?? 0 }))} value={type} onChange={setType} />

          <Panel sub="Everything anyone did, newest first. Times are Eastern.">
            {res.all.length === 0
              ? <Text style={st.empty}>Nothing {rangeDuring(b)}.</Text>
              : <ActivityDays events={res.all} dayCounts={perDay} />}
            <ShowMore hasMore={res.hasMore} loading={res.loadingMore} onPress={res.loadMore} />
          </Panel>
        </>
      )}
    </AdminScreen>
  );
}
