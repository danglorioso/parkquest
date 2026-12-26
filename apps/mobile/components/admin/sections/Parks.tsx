import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { STATIC as C } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { fullStateName } from '@/lib/stateNames';
import { getAdminPage, useAdminRange, type AdminPark } from '@/lib/adminPages';
import {
  AdminScreen, Chips, Comparison, GOLD_INK, GOOD, Meter, Panel, RangeHeader, Row, SearchField, ShowMore, Tile, TileGrid,
  fmt, st, useAdminData, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';

// The app's admin parks (v2.1 redesign, item 58), on the web admin's data
// (/api/admin/pages/parks): visits, ratings, crowds, difficulty and "would go
// back" for every park. Editing parks and stamps stays on the web admin.

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'np', label: 'National Parks' },
  { key: 'areas', label: 'Park areas' },
  { key: 'custom', label: 'Custom stamp' },
  { key: 'never', label: 'Never visited' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];

const SORTS = [
  { key: 'visits', label: 'Most visits' },
  { key: 'posts', label: 'Most posts' },
  { key: 'rating', label: 'Rating' },
  { key: 'return', label: 'Would go back' },
  { key: 'name', label: 'A to Z' },
] as const;
type Sort = (typeof SORTS)[number]['key'];

const MATCH: Record<Filter, (p: AdminPark) => boolean> = {
  all: () => true,
  np: p => p.is_national_park,
  areas: p => !p.is_national_park,
  custom: p => p.full_stamp,
  never: p => p.visits === 0,
};

const SORT_FN: Record<Sort, (a: AdminPark, b: AdminPark) => number> = {
  visits: (a, b) => b.visits - a.visits || b.bucket - a.bucket || a.name.localeCompare(b.name),
  posts: (a, b) => b.posts - a.posts || b.visits - a.visits,
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.visits - a.visits,
  return: (a, b) => (b.would_return ?? -1) - (a.would_return ?? -1) || b.answered - a.answered,
  name: (a, b) => a.name.localeCompare(b.name),
};

/** "National Park · Utah", "National Monument · Arizona, New Mexico". */
function placeLine(p: AdminPark) {
  const kind = p.designation || (p.is_national_park ? 'National Park' : 'Park area');
  const states = p.states.split(',').map(s => s.trim()).filter(Boolean);
  const where = states.length > 3 ? `${states.length} states` : states.map(s => fullStateName(s)).join(', ');
  return where ? `${kind} · ${where}` : kind;
}

// Crowds and difficulty are 1–5 averages; same words as a post's meters.
const CROWD = ['Empty', 'Quiet', 'Moderate', 'Busy', 'Packed'];
const DIFF = ['Easy', 'Light', 'Moderate', 'Hard', 'Strenuous'];
const word = (labels: string[], v: number) => labels[Math.min(5, Math.max(1, Math.round(v))) - 1];

const PAGE = 50;

export default function Parks() {
  const router = useRouter();
  const range = useAdminRange();
  const res = useAdminData(tok => getAdminPage(tok, 'parks', range), [range]);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('visits');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const d = res.data;
  const b = d?.bounds;
  const all = d?.parks ?? [];

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter(MATCH[filter])
      .filter(p => !needle || p.name.toLowerCase().includes(needle) || p.park_code.includes(needle)
        || p.states.toLowerCase().split(',').some(s => s.trim() === needle)
        || p.states.split(',').some(s => fullStateName(s.trim()).toLowerCase().includes(needle)))
      .sort(SORT_FN[sort]);
  }, [all, filter, sort, q]);
  const maxVisits = Math.max(1, ...all.map(p => p.visits));
  const since = b ? rangeSince(b) : undefined;

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {d && b && (
        <>
          <TileGrid>
            <Tile label="Visits logged" value={fmt(d.visits.cur)} compare={<Comparison {...d.visits} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Parks visited" value={fmt(d.parksVisited.cur)} compare={<Comparison {...d.parksVisited} priorLabel={b.priorLabel} fallback={since} />} />
            <Tile label="Average rating" value={d.rating.cur != null ? d.rating.cur.toFixed(1) : '—'}
              compare={<Text style={st.compareMute}>
                {d.rating.cur != null && d.rating.prev != null && b.priorLabel ? `${d.rating.prev.toFixed(1)} ${b.priorLabel}` : `Of visits logged ${rangeDuring(b)}`}
              </Text>} />
            <Tile label="Never visited" value={fmt(all.filter(MATCH.never).length)} onPress={() => setFilter('never')}
              compare={<Text style={st.compareMute}>{fmt(all.filter(p => p.is_national_park && p.visits === 0).length)} of them National Parks</Text>} />
            <Tile label="Custom stamps" value={fmt(all.filter(MATCH.custom).length)} onPress={() => setFilter('custom')}
              compare={<Text style={st.compareMute}>The rest use the default art</Text>} />
          </TileGrid>

          <SearchField value={q} onChange={s => { setQ(s); setShown(PAGE); }} placeholder="Name, code or state" />
          <Chips items={FILTERS.map(f => ({ key: f.key, label: f.label, count: all.filter(MATCH[f.key]).length }))} value={filter} onChange={f => { setFilter(f); setShown(PAGE); }} />
          <Chips items={SORTS.map(s => ({ key: s.key, label: s.label }))} value={sort} onChange={setSort} />

          <Panel flush title={`${fmt(list.length)} ${list.length === 1 ? 'park' : 'parks'}`}>
            {list.length === 0 && <Text style={st.empty}>No parks match.</Text>}
            {list.slice(0, shown).map((p, i) => (
              <Row key={p.park_code} first={i === 0} onPress={() => router.push(`/park/${p.park_code}` as never)} style={{ alignItems: 'flex-start' }}>
                <View style={{ width: 44, height: 44, borderRadius: 9, overflow: 'hidden', backgroundColor: C.surfaceAlt }}>
                  {p.image_url && <Image source={{ uri: npsImage(p.image_url) }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Text style={[st.rowTitle, { flex: 1 }]} numberOfLines={1}>{p.name}</Text>
                    {p.full_stamp && <Text style={{ fontSize: 12.5, fontWeight: '600', color: GOLD_INK }}>Custom stamp</Text>}
                  </View>
                  <Text style={st.rowMeta} numberOfLines={1}>{placeLine(p)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 }}>
                    <Meter value={p.visits / maxVisits} width={70} />
                    <Text style={[st.rowMeta, { marginTop: 0, flexShrink: 1 }]} numberOfLines={2}>
                      <Text style={st.person}>{fmt(p.visits)}</Text> visit{p.visits === 1 ? '' : 's'}
                      {p.bucket ? ` · ${fmt(p.bucket)} on bucket lists` : ''}
                      {p.posts ? ` · ${fmt(p.posts)} post${p.posts === 1 ? '' : 's'}` : ''}
                    </Text>
                  </View>
                  {(p.rating != null || p.crowd != null || p.difficulty != null || p.would_return != null) && (
                    <Text style={[st.rowMeta, { marginTop: 4 }]} numberOfLines={2}>
                      {[
                        p.rating != null && `${p.rating.toFixed(1)}★`,
                        p.crowd != null && `Crowds ${word(CROWD, p.crowd).toLowerCase()}`,
                        p.difficulty != null && `Trails ${word(DIFF, p.difficulty).toLowerCase()}`,
                      ].filter(Boolean).join(' · ')}
                      {p.would_return != null && (
                        <Text style={{ color: GOOD, fontWeight: '600' }}>
                          {p.rating != null || p.crowd != null || p.difficulty != null ? ' · ' : ''}{Math.round(p.would_return)}% would go back
                        </Text>
                      )}
                    </Text>
                  )}
                </View>
              </Row>
            ))}
            <View style={{ paddingVertical: list.length > shown ? 10 : 0 }}>
              <ShowMore hasMore={list.length > shown} loading={false} onPress={() => setShown(n => n + PAGE)} />
            </View>
          </Panel>
        </>
      )}
    </AdminScreen>
  );
}
