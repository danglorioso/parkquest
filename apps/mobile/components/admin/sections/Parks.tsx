import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { MenuView } from '@react-native-menu/menu';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { AddPark, EditPark, NpsUpdates, ParkChangeLog, UploadStamps } from '@/components/admin/ParkEditor';
import { Btn, BtnRow } from '@/components/admin/AdminForm';
import { checkNps, type NpsChange, type NpsDrift } from '@/lib/adminEdit';
import { npsImage } from '@/lib/npsImage';
import { fullStateName } from '@/lib/stateNames';
import { getAdminPage, useAdminRange, type AdminPark } from '@/lib/adminPages';
import {
  AdminScreen, Chips, Comparison, GOLD_INK, GOOD, Meter, Panel, RangeHeader, Row, SearchField, ShowMore, Tile, TileGrid,
  fmt, st, useAdminData, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';

// The app's admin parks (v2.1 redesign, item 58), on the web admin's data
// (/api/admin/pages/parks): visits, ratings, crowds, difficulty and "would go
// back" for every park. Tap one to edit it; the sheets are in ParkEditor.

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

type NpsCheck = { state: 'checking' } | { state: 'error'; message: string } | { state: 'done'; changes: NpsChange[]; drift: NpsDrift[] };

/** What NPS has changed since we last took its data, checked when Parks first opens. */
function useNpsCheck() {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [check, setCheck] = useState<NpsCheck>({ state: 'checking' });
  const run = useCallback(async () => {
    setCheck({ state: 'checking' });
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('you’re signed out');
      const r = await checkNps(tok);
      setCheck({ state: 'done', changes: r.changes ?? [], drift: r.drift ?? [] });
    } catch (e) {
      setCheck({ state: 'error', message: e instanceof Error ? e.message : 'couldn’t reach NPS' });
    }
  }, []);
  useEffect(() => { run(); }, [run]);
  return { check, run };
}

type Sheet = { kind: 'add' | 'log' | 'stamps' | 'nps' } | { kind: 'edit'; code: string; name: string };

export default function Parks() {
  const router = useRouter();
  const range = useAdminRange();
  const res = useAdminData(tok => getAdminPage(tok, 'parks', range), [range]);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('visits');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const T = useColors();
  const nps = useNpsCheck();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);
  const view = (code: string) => router.push(`/park/${code}` as never);
  const waiting = nps.check.state === 'done' ? nps.check.changes.length : 0;
  const drift = nps.check.state === 'done' ? nps.check.drift.length : 0;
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
                {d.rating.cur != null && d.rating.prev != null && b.priorLabel ? `${d.rating.prev.toFixed(1)} before` : `Of visits logged ${rangeDuring(b)}`}
              </Text>} />
            <Tile label="Never visited" value={fmt(all.filter(MATCH.never).length)} onPress={() => setFilter('never')}
              compare={<Text style={st.compareMute}>{fmt(all.filter(p => p.is_national_park && p.visits === 0).length)} of them National Parks</Text>} />
            <Tile label="Custom stamps" value={fmt(all.filter(MATCH.custom).length)} onPress={() => setFilter('custom')}
              compare={<Text style={st.compareMute}>The rest use the default art</Text>} />
          </TileGrid>

          <Panel>
            <View style={{ gap: 10 }}>
              <Text style={st.rowText}>
                {nps.check.state === 'checking' ? 'Checking NPS for updates…'
                  : nps.check.state === 'error' ? `NPS check failed: ${nps.check.message}`
                  : waiting + drift === 0 ? 'Up to date with NPS'
                  : [waiting && `${waiting} ${waiting === 1 ? 'update' : 'updates'} waiting from NPS`, drift && `${drift} designation ${drift === 1 ? 'mismatch' : 'mismatches'}`].filter(Boolean).join(' · ')}
              </Text>
              <BtnRow>
                {waiting + drift > 0 && <Btn tone="primary" label="Review" onPress={() => setSheet({ kind: 'nps' })} />}
                <Btn icon="refresh" label="Check again" disabled={nps.check.state === 'checking'} onPress={nps.run} />
              </BtnRow>
            </View>
          </Panel>
          <BtnRow>
            <Btn tone="primary" icon="add" label="Add park" onPress={() => setSheet({ kind: 'add' })} />
            <Btn icon="cloud-upload-outline" label="Upload stamps" onPress={() => setSheet({ kind: 'stamps' })} />
            <Btn icon="time-outline" label="Change log" onPress={() => setSheet({ kind: 'log' })} />
          </BtnRow>

          <SearchField value={q} onChange={s => { setQ(s); setShown(PAGE); }} placeholder="Name, code or state" />
          <Chips items={FILTERS.map(f => ({ key: f.key, label: f.label, count: all.filter(MATCH[f.key]).length }))} value={filter} onChange={f => { setFilter(f); setShown(PAGE); }} />
          <Chips items={SORTS.map(s => ({ key: s.key, label: s.label }))} value={sort} onChange={setSort} />

          <Panel flush title={`${fmt(list.length)} ${list.length === 1 ? 'park' : 'parks'}`}>
            {list.length === 0 && <Text style={st.empty}>No parks match.</Text>}
            {list.slice(0, shown).map((p, i) => (
              <Row key={p.park_code} first={i === 0} onPress={() => setSheet({ kind: 'edit', code: p.park_code, name: p.name })} style={{ alignItems: 'flex-start' }}>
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
                <MenuView
                  onPressAction={({ nativeEvent }) => {
                    if (nativeEvent.event === 'view') view(p.park_code);
                    if (nativeEvent.event === 'edit') setSheet({ kind: 'edit', code: p.park_code, name: p.name });
                  }}
                  actions={[
                    { id: 'view', title: 'View park', image: 'mappin.and.ellipse', imageColor: T.primary },
                    { id: 'edit', title: 'Edit park', image: 'pencil', imageColor: T.primary },
                  ]}
                >
                  <View style={{ padding: 6 }} accessible accessibilityRole="button" accessibilityLabel={`More for ${p.name}`}><Ionicons name="ellipsis-horizontal" size={18} color={colorStr(C.inkMute)} /></View>
                </MenuView>
              </Row>
            ))}
            <View style={{ paddingVertical: list.length > shown ? 10 : 0 }}>
              <ShowMore hasMore={list.length > shown} loading={false} onPress={() => setShown(n => n + PAGE)} />
            </View>
          </Panel>

          {sheet?.kind === 'add' && <AddPark onClose={close} onChanged={res.reload} />}
          {sheet?.kind === 'log' && <ParkChangeLog onClose={close} onChanged={res.reload} />}
          {sheet?.kind === 'stamps' && <UploadStamps parks={all} onClose={close} onChanged={res.reload} />}
          {sheet?.kind === 'nps' && nps.check.state === 'done' && (
            <NpsUpdates changes={nps.check.changes} drift={nps.check.drift} onClose={() => { close(); nps.run(); }} onChanged={res.reload}
              onView={code => { close(); view(code); }} />
          )}
          {sheet?.kind === 'edit' && (
            <EditPark key={sheet.code} code={sheet.code} name={sheet.name} onClose={close} onChanged={res.reload} onView={() => { close(); view(sheet.code); }} />
          )}
        </>
      )}
    </AdminScreen>
  );
}
