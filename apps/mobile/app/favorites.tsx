import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View, useColorScheme, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle,
  useDerivedValue, useFrameCallback, useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import * as Haptics from 'expo-haptics';
import {
  filterStamps, placeFavorite, placeInShown, shortParkName, stampFilterOptions,
  type FavoritePark, type FavoritePlace, type StampFilter,
} from '@parkquest/types';
import { Text } from '@/components/Text';
import { EmptyState } from '@/components/EmptyState';
import { FavoritePicks } from '@/components/FavoritePicks';
import { LoadFailed } from '@/components/LoadFailed';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { StampFilterPills } from '@/components/StampFilterPills';
import { announce, rowActions, starsLabel } from '@/lib/a11y';
import { getFavorites, putFavorite, removeFavorite } from '@/lib/favorites';
import { STATIC as C, useColors } from '@/lib/palette';
import { loadPassportCache, savePassportCache } from '@/lib/passportCache';
import { YOU_COLUMN } from '@/lib/responsive';
import { statesLabel } from '@/lib/stateNames';
import { showToast } from '@/lib/toast';

// Your favorite parks, ranked (2.2; Dan, Dec 29). One list of any park you've
// visited, best first: drag the handle to reorder, or let This or that place
// one. Nothing is ranked until you add it; the parks still to rank are below,
// your highest rated first. With the National Parks filter on, places count
// from 1 among them, and a move leaves the parks it hides in their own order.
// Opened with `place` (a park code, from the Stamped moment), it goes straight
// to placing that park.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// How close to the top or bottom edge a dragged row starts the page scrolling.
const EDGE = 110;
const SCROLL_STEP = 9;

interface Visit {
  park_code: string;
  park_name?: string | null;
  states?: string | null;
  park_image_url?: string | null;
  is_national_park?: boolean;
  is_bucket_list: boolean;
  visited_date: string | null;
  rating?: number | null;
  cover_photo?: string | null;
  photos?: unknown;
}

interface VisitedPark extends FavoritePark { rating: number; lastVisit: string; photo: string | null }

const firstPhoto = (v: Visit): string | null => {
  if (v.cover_photo) return v.cover_photo;
  const p: unknown = Array.isArray(v.photos) ? v.photos[0] : null;
  if (typeof p === 'string') return p;
  return p && typeof p === 'object' && 'url' in p && typeof p.url === 'string' ? p.url : null;
};

/** Every park with a dated visit, highest rated first, then the latest. */
function parksFromVisits(visits: Visit[]): VisitedPark[] {
  const byPark = new Map<string, VisitedPark>();
  for (const v of visits) {
    if (v.is_bucket_list || !v.visited_date) continue;
    const was = byPark.get(v.park_code);
    byPark.set(v.park_code, {
      park_code: v.park_code,
      name: v.park_name ?? v.park_code,
      states: v.states ?? '',
      image_url: v.park_image_url ?? null,
      is_national_park: v.is_national_park !== false,
      rating: Math.max(was?.rating ?? 0, v.rating ?? 0),
      lastVisit: was && was.lastVisit > v.visited_date ? was.lastVisit : v.visited_date,
      photo: was?.photo ?? firstPhoto(v),
    });
  }
  return [...byPark.values()].sort((a, b) => b.rating - a.rating || b.lastVisit.localeCompare(a.lastVisit));
}

export default function FavoritesScreen() {
  const { getToken, userId } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: winH, fontScale } = useWindowDimensions();
  const { place: placeCode } = useLocalSearchParams<{ place?: string }>();

  const [favorites, setFavorites] = useState<FavoritePark[] | null>(null);
  const [visited, setVisited] = useState<VisitedPark[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pickedFilter, setFilter] = useState<StampFilter>('all');
  const [picking, setPicking] = useState<FavoritePark | null>(null);

  // The list as last saved, to go back to when a change can't be.
  const savedList = useRef<FavoritePark[] | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Signed out');
      const [favs, visits] = await Promise.all([
        getFavorites(tok),
        fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } }).then(r => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json() as Promise<Visit[]>;
        }),
      ]);
      savedList.current = favs;
      setFavorites(favs);
      setVisited(parksFromVisits(visits));
      if (userId) savePassportCache(userId, { favorites: favs, visits });
    } catch {
      // With no signal, the list as it was last seen, to read.
      const saved = userId ? await loadPassportCache(userId) : null;
      if (saved?.favorites && saved.visits) {
        savedList.current ??= saved.favorites;
        setFavorites(f => f ?? saved.favorites!);
        setVisited(v => v ?? parksFromVisits(saved.visits!));
      } else {
        setFailed(true);
      }
    }
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  // Changes show at once and save one after another. The server's list
  // replaces this one only when nothing newer is waiting to save.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const save = useCallback((run: (token: string) => Promise<FavoritePark[]>) => {
    pending.current += 1;
    queue.current = queue.current.then(async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) throw new Error('Signed out');
        const list = await run(tok);
        savedList.current = list;
        pending.current -= 1;
        if (pending.current === 0) {
          setFavorites(list);
          if (userId) savePassportCache(userId, { favorites: list });
        }
      } catch {
        pending.current -= 1;
        showToast('Couldn’t save your list', 'error');
        // Back to what's saved, at once: with no signal the reload can't say.
        if (pending.current === 0) { setFavorites(savedList.current); load(); }
      }
    });
  }, [load, userId]);

  const putPark = useCallback((park: FavoritePark, place: FavoritePlace) => {
    setFavorites(list => {
      const now = list ?? [];
      const byCode = new Map([...now, park].map(p => [p.park_code, p]));
      return placeFavorite(now.map(p => p.park_code), park.park_code, place).map(c => byCode.get(c)!);
    });
    save(tok => putFavorite(tok, park.park_code, place));
  }, [save]);

  const removePark = useCallback((park: FavoritePark) => {
    setFavorites(list => (list ?? []).filter(p => p.park_code !== park.park_code));
    save(tok => removeFavorite(tok, park.park_code));
    announce(`${shortParkName(park.name)} removed`);
  }, [save]);

  const all = useMemo(() => favorites ?? [], [favorites]);
  const filter = visited && stampFilterOptions(visited) ? pickedFilter : 'all';
  const shown = useMemo(() => filterStamps(all, filter), [all, filter]);
  const unranked = useMemo(() => {
    const ranked = new Set(all.map(p => p.park_code));
    return filterStamps((visited ?? []).filter(p => !ranked.has(p.park_code)), filter);
  }, [visited, all, filter]);
  const photos = useMemo(() => new Map((visited ?? []).map(p => [p.park_code, p.photo])), [visited]);

  /** Moves a shown park to a new place among the shown ones. */
  const moveTo = useCallback((code: string, index: number) => {
    const park = shown.find(p => p.park_code === code);
    if (!park || shown[index]?.park_code === code) return;
    const codes = shown.map(p => p.park_code).filter(c => c !== code);
    codes.splice(index, 0, code);
    putPark(park, placeInShown(codes, index));
  }, [shown, putPark]);

  const rank = useCallback((park: FavoritePark) => {
    if (all.some(p => p.park_code !== park.park_code)) { setPicking(park); return; }
    putPark(park, null);
    showToast(`${shortParkName(park.name)} is number 1`);
  }, [all, putPark]);

  // From the Stamped moment: place that park, once both lists are here.
  const placedParam = useRef(false);
  useEffect(() => {
    if (placedParam.current || !placeCode || !favorites || !visited) return;
    placedParam.current = true;
    const park = visited.find(p => p.park_code === placeCode);
    if (park) rank(park);
  }, [placeCode, favorites, visited, rank]);

  const openPark = useCallback((p: FavoritePark) => router.push({
    pathname: '/park/[id]',
    params: { id: p.park_code, name: p.name, states: p.states, imageUrl: p.image_url ?? '' },
  } as never), [router]);

  // ── Dragging ───────────────────────────────────────────────────────────────
  // Rows are laid out by hand, each at its place times one height, so a drop
  // only changes numbers that already match what's on screen: nothing jumps.
  const rowH = Math.round(Math.max(72, 24 + 40 * Math.min(fontScale, 2.6)));
  const codes = useMemo(() => shown.map(p => p.park_code), [shown]);
  const places = useSharedValue<Record<string, number>>({});
  const active = useSharedValue<string | null>(null);
  const startTop = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const moved = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const [dragging, setDragging] = useState(false);

  useEffect(() => { places.value = Object.fromEntries(codes.map((c, i) => [c, i])); }, [codes, places]);

  const onScroll = useAnimatedScrollHandler(e => { scrollY.value = e.contentOffset.y; });
  const count = codes.length;
  const dragTop = useDerivedValue(() =>
    Math.min(Math.max(startTop.value + moved.value + scrollY.value - startScroll.value, 0), Math.max(0, (count - 1) * rowH)));

  useAnimatedReaction(
    () => (active.value === null ? -1 : Math.round(dragTop.value / rowH)),
    (to, was) => {
      const code = active.value;
      if (code === null || to < 0 || to === was) return;
      const from = places.value[code];
      if (from === undefined || from === to) return;
      const next: Record<string, number> = {};
      for (const c in places.value) {
        const at = places.value[c];
        next[c] = c === code ? to
          : from < to && at > from && at <= to ? at - 1
          : to < from && at >= to && at < from ? at + 1
          : at;
      }
      places.value = next;
      runOnJS(tick)();
    },
  );

  // Holding a row near the top or bottom scrolls the page under it.
  const edgeScroll = useFrameCallback(() => {
    if (active.value === null) return;
    const dir = fingerY.value < insets.top + EDGE ? -1 : fingerY.value > winH - EDGE ? 1 : 0;
    const top = dragTop.value;
    if (!dir || (dir < 0 && (scrollY.value <= 0 || top <= 0)) || (dir > 0 && top >= (count - 1) * rowH)) return;
    scrollTo(scrollRef, 0, Math.max(0, scrollY.value + dir * SCROLL_STEP), false);
  }, false);
  useEffect(() => { edgeScroll.setActive(dragging); }, [dragging, edgeScroll]);

  const drop = useCallback((code: string, index: number) => {
    setDragging(false);
    moveTo(code, index);
  }, [moveTo]);

  const drag: DragValues = { active, startTop, startScroll, moved, fingerY, scrollY, places, dragTop };

  // ── Render ─────────────────────────────────────────────────────────────────

  const canShare = all.length > 0;
  const header = (
    <Stack.Screen
      options={{
        title: 'Favorite parks',
        headerRight: canShare ? () => (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/passport-share', params: { card: 'favorites' } } as never)}
            hitSlop={10}
            style={styles.headerBtn}
            accessibilityRole="button"
            accessibilityLabel="Share your top parks"
          >
            <Ionicons name="share-outline" size={22} color={C.ink} />
          </TouchableOpacity>
        ) : undefined,
      }}
    />
  );

  if (!favorites || !visited) {
    return (
      <View style={styles.screen}>
        {header}
        {failed ? <LoadFailed what="your favorite parks" onRetry={load} /> : <ActivityIndicator color={C.inkMute} style={{ marginTop: 80 }} />}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {header}
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={!dragging}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
      >
        <View style={styles.column}>
          {visited.length === 0 ? (
            <EmptyState
              icon="trophy-outline"
              title="No parks to rank yet"
              subtitle="Parks you’ve visited can go on your list."
              action={{ label: 'Log a visit', onPress: () => router.push('/(modals)/log-visit' as never) }}
            />
          ) : (
            <>
              <Text style={styles.intro}>
                {all.length === 0
                  ? 'Put the parks you’d go back to first at the top. Only the ones you add are ranked.'
                  : 'Drag the lines beside a park to move it. Parks you’ve only logged as private stay hidden from everyone else.'}
              </Text>
              <StampFilterPills stamps={visited} value={filter} onChange={setFilter} />

              {shown.length > 0 && (
                <View style={{ height: shown.length * rowH }}>
                  {/* The numbers stay put while the parks move past them. */}
                  <View style={styles.places} pointerEvents="none" accessibilityElementsHidden>
                    {shown.map((_, i) => (
                      <View key={i} style={[styles.placeCell, { height: rowH }]}>
                        <Text style={styles.place} numberOfLines={1} maxFontSizeMultiplier={1.4}>{i + 1}</Text>
                      </View>
                    ))}
                  </View>
                  {shown.map((p, i) => (
                    <RankedRow
                      key={p.park_code}
                      park={p} index={i} count={shown.length} height={rowH} drag={drag}
                      canCompare={all.length > 1}
                      onDragStart={() => setDragging(true)}
                      onDrop={drop}
                      onMove={to => {
                        moveTo(p.park_code, to);
                        announce(`${shortParkName(p.name)}, number ${to + 1}`);
                      }}
                      onOpen={() => openPark(p)}
                      onCompare={() => setPicking(p)}
                      onRemove={() => removePark(p)}
                    />
                  ))}
                </View>
              )}

              {unranked.length > 0 && (
                <>
                  <Text style={styles.sectionTitle} accessibilityRole="header">Not ranked yet</Text>
                  <Text style={styles.sectionSub}>
                    {all.length === 0 ? 'Your highest rated first. Tap one to start your list.' : 'Tap a park to compare it with your favorites, or + to add it last.'}
                  </Text>
                  {unranked.map(p => (
                    <UnrankedRow
                      key={p.park_code}
                      park={p}
                      onRank={() => rank(p)}
                      onAdd={() => {
                        putPark(p, null);
                        announce(`${shortParkName(p.name)} added, number ${all.length + 1}`);
                      }}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </View>
      </Animated.ScrollView>

      {picking && (
        <FavoritePicks
          park={picking}
          ranked={all.filter(p => p.park_code !== picking.park_code)}
          photoOf={p => photos.get(p.park_code) ?? null}
          onPlace={place => putPark(picking, place)}
          onClose={() => setPicking(null)}
        />
      )}
    </View>
  );
}

function tick() {
  Haptics.selectionAsync().catch(() => {});
}

interface DragValues {
  active: SharedValue<string | null>;
  startTop: SharedValue<number>;
  startScroll: SharedValue<number>;
  moved: SharedValue<number>;
  fingerY: SharedValue<number>;
  scrollY: SharedValue<number>;
  places: SharedValue<Record<string, number>>;
  dragTop: Readonly<SharedValue<number>>;
}

function RankedRow({ park, index, count, height, drag, canCompare, onDragStart, onDrop, onMove, onOpen, onCompare, onRemove }: {
  park: FavoritePark;
  index: number;
  count: number;
  height: number;
  drag: DragValues;
  canCompare: boolean;
  onDragStart: () => void;
  onDrop: (code: string, index: number) => void;
  onMove: (to: number) => void;
  onOpen: () => void;
  onCompare: () => void;
  onRemove: () => void;
}) {
  const isDark = useColorScheme() === 'dark';
  const code = park.park_code;
  const { active, startTop, startScroll, moved, fingerY, scrollY, places, dragTop } = drag;

  const pan = Gesture.Pan()
    .minDistance(0)
    .enabled(count > 1)
    .onStart(e => {
      if (active.value !== null) return;
      startTop.value = (places.value[code] ?? index) * height;
      startScroll.value = scrollY.value;
      moved.value = 0;
      fingerY.value = e.absoluteY;
      active.value = code;
      runOnJS(tick)();
      runOnJS(onDragStart)();
    })
    .onUpdate(e => {
      if (active.value !== code) return;
      moved.value = e.translationY;
      fingerY.value = e.absoluteY;
    })
    .onFinalize(() => {
      if (active.value !== code) return;
      active.value = null;
      runOnJS(onDrop)(code, places.value[code] ?? index);
    });

  const place = useAnimatedStyle(() => {
    const on = active.value === code;
    const top = (places.value[code] ?? index) * height;
    return {
      transform: [{ translateY: on ? dragTop.value : withTiming(top, { duration: 180 }) }, { scale: withTiming(on ? 1.03 : 1, { duration: 120 }) }],
      zIndex: on ? 10 : 0,
      shadowOpacity: withTiming(on ? 0.18 : 0, { duration: 120 }),
    };
  });

  const name = shortParkName(park.name);
  return (
    <Animated.View style={[styles.rowOuter, { height }, place]}>
      {/* Its colors are on a plain View: Reanimated can't take the theme's. */}
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.rowMain}
          onPress={onOpen}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Number ${index + 1}, ${name}, ${statesLabel(park.states)}`}
          {...rowActions([
            index > 0 && { name: 'up', label: 'Move up', run: () => onMove(index - 1) },
            index < count - 1 && { name: 'down', label: 'Move down', run: () => onMove(index + 1) },
            index > 0 && { name: 'top', label: 'Move to the top', run: () => onMove(0) },
            canCompare && { name: 'compare', label: 'Compare with other parks', run: onCompare },
            { name: 'remove', label: 'Remove from favorites', run: onRemove },
          ])}
        >
          <ParkStamp parkCode={code} name={park.name} states={park.states} colorIdx={stampSeed(code)} size={52} idSuffix="-ranked" dark={isDark} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            <Text style={styles.state} numberOfLines={1}>{statesLabel(park.states, 24)}</Text>
          </View>
        </TouchableOpacity>
        <MenuView
          onPressAction={({ nativeEvent }) => {
            if (nativeEvent.event === 'top') onMove(0);
            if (nativeEvent.event === 'compare') onCompare();
            if (nativeEvent.event === 'remove') onRemove();
          }}
          actions={[
            ...(index > 0 ? [{ id: 'top', title: 'Move to the top', image: 'arrow.up.to.line' }] : []),
            ...(canCompare ? [{ id: 'compare', title: 'Compare with other parks', image: 'arrow.left.arrow.right' }] : []),
            { id: 'remove', title: 'Remove from favorites', image: 'minus.circle', attributes: { destructive: true } },
          ]}
        >
          {/* VoiceOver has these as actions on the row. */}
          <View style={styles.iconBtn} accessibilityElementsHidden>
            <Ionicons name="ellipsis-horizontal" size={18} color={C.inkMute} />
          </View>
        </MenuView>
        {count > 1 && (
          <GestureDetector gesture={pan}>
            <View style={styles.iconBtn} accessibilityElementsHidden>
              <Ionicons name="reorder-three-outline" size={25} color={C.inkSoft} />
            </View>
          </GestureDetector>
        )}
      </View>
    </Animated.View>
  );
}

function UnrankedRow({ park, onRank, onAdd }: { park: VisitedPark; onRank: () => void; onAdd: () => void }) {
  const { accent } = useColors();
  const isDark = useColorScheme() === 'dark';
  const name = shortParkName(park.name);
  return (
    <TouchableOpacity
      style={styles.unranked}
      onPress={onRank}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${statesLabel(park.states)}${park.rating ? `, ${starsLabel(park.rating)}` : ''}`}
      accessibilityHint="Ranks it in your favorites"
      {...rowActions([{ name: 'last', label: 'Add it last', run: onAdd }])}
    >
      <ParkStamp parkCode={park.park_code} name={park.name} states={park.states} colorIdx={stampSeed(park.park_code)} size={52} idSuffix="-unranked" dark={isDark} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.name} numberOfLines={2}>{name}</Text>
        <Text style={styles.state} numberOfLines={1}>{statesLabel(park.states, 24)}</Text>
      </View>
      {park.rating > 0 && (
        <View style={styles.rating}>
          <Ionicons name="star" size={13} color={accent} />
          <Text style={styles.ratingText}>{park.rating}</Text>
        </View>
      )}
      <TouchableOpacity style={styles.add} onPress={onAdd} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Add ${name} last`}>
        <Ionicons name="add" size={20} color={C.ink} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const NUMBER_W = 34;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 16, paddingTop: 8 },
  column: { width: '100%', maxWidth: YOU_COLUMN, alignSelf: 'center' },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  intro: { fontSize: 15, lineHeight: 21, color: C.inkSoft, marginBottom: 14 },

  places: { position: 'absolute', left: 0, top: 0, width: NUMBER_W },
  placeCell: { justifyContent: 'center' },
  place: { fontSize: 19, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] },
  rowOuter: {
    position: 'absolute', left: NUMBER_W, right: 0, top: 0, paddingVertical: 3,
    shadowColor: '#000', shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
  },
  row: {
    flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 4,
    borderRadius: 16, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  state: { fontSize: 14, color: C.inkMute, marginTop: 1 },

  sectionTitle: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: C.ink, marginTop: 26 },
  sectionSub: { fontSize: 14, color: C.inkMute, marginTop: 2, marginBottom: 6 },
  unranked: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontSize: 14, fontWeight: '700', color: C.inkSoft },
  add: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceAlt },
});
