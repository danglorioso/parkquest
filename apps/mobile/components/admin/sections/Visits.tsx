import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C, colorStr } from '@/lib/palette';
import { getAdminPage, useAdminRange, VISIT_FILTERS, type AdminVisit, type VisitFilter } from '@/lib/adminPages';
import {
  AdminScreen, Chips, Comparison, Panel, RangeHeader, Row, ShowMore, SplitBar, Tile, TileGrid,
  dayHeading, dayLabel, etTime, fmt, listOf, st, todayET, useAdminPaged, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';

// The app's admin visits (v2.1 redesign, item 58), on the web admin's data
// (/api/admin/pages/visits): a visibility split, and a log where a batch one
// person logged in one sitting (Add past trips) is one row you can open.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const VIS: Record<string, string> = { private: 'Private', friends: 'Friends', public: 'Public' };

function when(v: AdminVisit) {
  if (v.bucket) return 'Bucket list';
  if (!v.visited) return 'No date';
  const [y, m] = v.visited.split('-').map(Number);
  if (v.precision === 'year') return String(y);
  if (!v.exact) return `${MONTHS[m - 1]} ${y}`;
  return dayLabel(v.visited, true);
}

const meta = (v: AdminVisit) => [
  when(v), !v.bucket && VIS[v.visibility], v.rating != null && `${v.rating}★`,
  v.photos > 0 && `${v.photos} ${v.photos === 1 ? 'photo' : 'photos'}`,
].filter(Boolean).join(' · ');

/** Consecutive visits by one person, each within 10 minutes of the next. */
function batches(visits: AdminVisit[]): AdminVisit[][] {
  const out: AdminVisit[][] = [];
  for (const v of visits) {
    const g = out[out.length - 1];
    const last = g?.[g.length - 1];
    if (g && last && v.username && v.username === last.username && v.day === last.day && v.bucket === last.bucket
      && Date.parse(last.created_at) - Date.parse(v.created_at) < 10 * 60_000) g.push(v);
    else out.push([v]);
  }
  return out;
}

export default function Visits() {
  const range = useAdminRange();
  const [filter, setFilter] = useState<VisitFilter>('all');
  const res = useAdminPaged(
    (tok, page) => getAdminPage(tok, 'visits', range, { filter, page }),
    r => r.visits,
    [range, filter],
  );
  const d = res.data;
  const b = d?.bounds;
  const since = b ? rangeSince(b) : undefined;
  const today = todayET();

  const days: { day: string; groups: AdminVisit[][] }[] = [];
  for (const g of batches(res.all)) {
    const last = days[days.length - 1];
    if (last && last.day === g[0].day) last.groups.push(g);
    else days.push({ day: g[0].day, groups: [g] });
  }
  const logged = d?.tiles.visits.cur ?? 0;

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {d && b && (
        <>
          <TileGrid>
            <Tile label="Visits logged" value={fmt(logged)} compare={<Comparison {...d.tiles.visits} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="People logging" value={fmt(d.tiles.people.cur)} compare={<Comparison {...d.tiles.people} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Past trips" value={fmt(d.tiles.past.cur)} compare={<Comparison {...d.tiles.past} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Bucket list adds" value={fmt(d.tiles.bucket.cur)} compare={<Comparison {...d.tiles.bucket} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="With photos" value={logged ? `${Math.round((d.withPhotos / logged) * 100)}%` : '—'}
              compare={<Text style={st.compareMute}>{fmt(d.withPhotos)} of {fmt(logged)}</Text>} />
            <Tile label="Average rating" value={d.rating != null ? d.rating.toFixed(1) : '—'}
              compare={<Text style={st.compareMute}>Of visits logged</Text>} />
          </TileGrid>

          <Panel title="Who can see them" sub={`Visits logged ${rangeDuring(b)}`}>
            <SplitBar parts={[
              { label: 'Private', value: d.visibility.private },
              { label: 'Friends', value: d.visibility.friends },
              { label: 'Public', value: d.visibility.public },
            ]} />
          </Panel>

          <Chips items={VISIT_FILTERS.map(f => ({ key: f.key, label: f.label, count: d.counts[f.key] }))} value={filter} onChange={setFilter} />

          <Panel>
            {days.length === 0 && <Text style={st.empty}>Nothing logged {rangeDuring(b)}.</Text>}
            <View style={{ gap: 14 }}>
              {days.map(day => (
                <View key={day.day}>
                  <Text style={st.dayHead}>{dayHeading(day.day, today)}</Text>
                  {day.groups.map((g, i) => g.length >= 3
                    ? <Batch key={g[0].id} g={g} first={i === 0} />
                    : g.map((v, j) => <Line key={v.id} v={v} first={i === 0 && j === 0} />))}
                </View>
              ))}
            </View>
            <View style={{ marginTop: res.hasMore ? 12 : 0 }}>
              <ShowMore hasMore={res.hasMore} loading={res.loadingMore} onPress={res.loadMore} />
            </View>
          </Panel>
        </>
      )}
    </AdminScreen>
  );
}

function Who({ u }: { u: string | null }) {
  const router = useRouter();
  return u
    ? <Text style={st.person} onPress={() => router.push(`/u/${encodeURIComponent(u)}` as never)}>@{u}</Text>
    : <Text style={st.person}>Someone</Text>;
}

function Line({ v, first, nested }: { v: AdminVisit; first: boolean; nested?: boolean }) {
  const router = useRouter();
  const icon = v.bucket ? 'bookmark-outline' : v.past ? 'time-outline' : 'location-outline';
  return (
    <Row first={first} onPress={() => router.push(`/park/${v.park_code}` as never)} style={[{ alignItems: 'flex-start' }, nested && { paddingVertical: 7 }]}>
      <Ionicons name={icon} size={16} color={colorStr(C.inkMute)} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.rowText}>
          {!nested && <><Who u={v.username} /> {v.bucket ? 'added ' : 'logged '}</>}
          <Text style={nested ? st.person : undefined}>{v.park}</Text>
          {!nested && v.bucket ? ' to their bucket list' : ''}
        </Text>
        <Text style={st.rowMeta} numberOfLines={2}>{meta(v)} · {etTime(v.created_at)}</Text>
      </View>
    </Row>
  );
}

function Batch({ g, first }: { g: AdminVisit[]; first: boolean }) {
  const [open, setOpen] = useState(false);
  const v = g[0];
  const minutes = Math.max(1, Math.round((Date.parse(g[0].created_at) - Date.parse(g[g.length - 1].created_at)) / 60_000));
  const past = g.every(x => x.past);
  const what = v.bucket ? `${g.length} parks to their bucket list` : past ? `${g.length} past trips` : `${g.length} visits`;
  const preview = [...new Set(g.map(x => x.park.replace(/ National Park$/, '')))];
  return (
    <View>
      <Row first={first} onPress={() => setOpen(o => !o)} style={{ alignItems: 'flex-start' }}>
        <Ionicons name="chevron-forward" size={16} color={colorStr(C.inkMute)} style={{ marginTop: 2, transform: [{ rotate: open ? '90deg' : '0deg' }] }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.rowText}>
            <Who u={v.username} /> {v.bucket || past ? 'added' : 'logged'} <Text style={st.person}>{what}</Text> in {minutes} {minutes === 1 ? 'minute' : 'minutes'}
          </Text>
          <Text style={st.rowMeta} numberOfLines={1}>
            {preview.length > 3 ? `${listOf(preview.slice(0, 3))}…` : listOf(preview)} · {etTime(v.created_at)}
          </Text>
        </View>
      </Row>
      {open && (
        <View style={{ paddingLeft: 28, paddingBottom: 6 }}>
          {g.map((x, i) => <Line key={x.id} v={x} first={i === 0} nested />)}
        </View>
      )}
    </View>
  );
}
