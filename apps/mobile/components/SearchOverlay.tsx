import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard, LayoutAnimation,
  ScrollView, StyleSheet,
  TextInput, TouchableOpacity, View,
  useWindowDimensions,
  type ColorValue,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, {
  Easing, runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { TeamStar } from '@/components/AdminStar';
import { announce } from '@/lib/a11y';
import { fullStateName, statesLabel } from '@/lib/stateNames';
import { STATIC as C, dyn, useColors } from '@/lib/palette';
import { MOST_VISITED } from '@/lib/mostVisited';
import {
  addRecentSearch, clearRecentSearches, loadRecentSearches, recentSearchId, type RecentSearch,
} from '@/lib/recentSearches';

const UNVISITED = '#A8A29A';
// Let go this far down (points), or flick down this fast (points a second), and search closes.
const CLOSE_DRAG = 120;
const CLOSE_FLICK = 800;

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

interface ParkLite {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean;
  designation?: string | null;
}

interface Visit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
}

interface UserResult {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

type ParkStatus = 'visited' | 'bucketList' | 'notVisited';

interface ParkWithStatus extends ParkLite {
  status: ParkStatus;
}

const STATUS_DOT: Record<ParkStatus, ColorValue> = {
  visited: C.visited,
  bucketList: C.bucket,
  notVisited: UNVISITED,
};

// Scope pills while typing (v2.1 redesign).
type Scope = 'all' | 'np' | 'areas' | 'people';
const SCOPES: { key: Scope; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'np', label: 'National Parks' },
  { key: 'areas', label: 'Park Areas' },
  { key: 'people', label: 'People' },
];
const GROUP_MAX = 5;

const MAX_LIST = 50;

// The page fills the screen and the keyboard sits over its lower part; the
// results get that much room at the bottom so the last ones scroll clear.
// Starts from the last keyboard height iOS reported (an estimate the first
// time), corrected as the keyboard comes up.
let lastKeyboardHeight = 0;

function resolveParkStatus(code: string, visits: Visit[]): ParkStatus {
  const pv = visits.filter(v => v.park_code === code);
  if (pv.some(v => !v.is_bucket_list && v.visited_date)) return 'visited';
  if (pv.some(v => v.is_bucket_list)) return 'bucketList';
  return 'notVisited';
}

function ParkRow({ park, onPress }: { park: ParkWithStatus; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.statusDot, { backgroundColor: STATUS_DOT[park.status] }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{park.name}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {statesLabel(park.states, !park.is_national_park && park.designation ? 18 : 34)}
          {!park.is_national_park && park.designation ? ` · ${park.designation}` : ''}
        </Text>
      </View>
      {park.status !== 'notVisited' && (
        <View style={[styles.tag, park.status === 'visited' ? styles.tagVisited : styles.tagBucket]}>
          <Text style={[styles.tagText, { color: park.status === 'visited' ? C.visited : C.bucket }]}>
            {park.status === 'visited' ? 'Visited' : 'Bucket list'}
          </Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={14} color={C.inkMute} />
    </TouchableOpacity>
  );
}

function UserRow({ u, onPress }: { u: UserResult; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.row} onPress={onPress} activeOpacity={0.7}>
      {u.avatar_url ? (
        <Image source={{ uri: u.avatar_url }} style={styles.rowAvatar} />
      ) : (
        <View style={styles.rowIcon}>
          <Ionicons name="person" size={14} color={C.inkMute} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={[styles.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>
            {u.display_name ?? (u.username ? `@${u.username}` : 'Member')}
          </Text>
          <TeamStar id={u.clerk_user_id} username={u.username} size={13} />
        </View>
        {u.display_name && u.username ? (
          <Text style={styles.rowSub} numberOfLines={1}>@{u.username}</Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={14} color={C.inkMute} />
    </TouchableOpacity>
  );
}

export function SearchOverlay({ visible, onClose, onShown, onReveal }: {
  visible: boolean;
  onClose: () => void;
  /** The overlay is on screen, covering the page behind it. */
  onShown?: () => void;
  /** The page behind is about to show again: search is closing, or being dragged down. The keyboard has already been told to go. */
  onReveal?: () => void;
}) {
  const T = useColors();
  const { getToken, userId } = useAuth();
  // clerk-expo returns a new getToken every render — keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();

  const [keyboardH, setKeyboardH] = useState(() => lastKeyboardHeight || Math.round(windowH * 0.4));
  const keyboardHRef = useRef(keyboardH);
  const openedAt = useRef(0);
  const closing = useRef(false);
  // The page being dragged down (the keyboard goes away as it starts).
  const sheetDragging = useRef(false);
  // The drag put the keyboard away. Its keyboardWillHide can arrive after
  // you've let go (a short, hesitant drag), and mustn't close search then.
  const dragHidKeyboard = useRef(false);

  const [query, setQuery]             = useState('');
  const [parks, setParks]             = useState<ParkLite[]>([]);
  const [visits, setVisits]           = useState<Visit[]>([]);
  const [userResults, setUserResults] = useState<UserResult[]>([]);
  const [friends, setFriends]         = useState<UserResult[]>([]);
  const [scope, setScope]             = useState<Scope>('all');
  const [searching, setSearching]     = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [recents, setRecents]         = useState<RecentSearch[]>([]);

  const parksLoaded = useRef(false);
  const timer       = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq         = useRef(0);
  const inputRef    = useRef<TextInput>(null);

  // ── Animation ─────────────────────────────────────────────────────────────
  // A full-screen page over the app (Dan, Dec 5): it fades in with a small
  // drop rather than sliding down, and the keyboard covers its lower part
  // (results scroll under it). The field focuses itself as it appears
  // (autoFocus, then onShow as a fallback), so the keyboard comes up while
  // the page fades in.
  //
  // It closes like a sheet (Dan, Dec 19): drag it down from the top of the
  // results and it follows your finger; let go past CLOSE_DRAG, or flick it,
  // and it slides off at the flick's speed; otherwise it springs back and
  // the keyboard returns. Cancel and picking a result slide it down too.
  // (It used to fade out when you swiped the keyboard away, which felt slow,
  // and a slow swipe could close it with the finger still down and leave a
  // blank page.)
  const ty = useSharedValue(-12);
  const opacity = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const dragBase = useSharedValue(0);
  const keyboardAway = useSharedValue(false);

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: ty.value }],
  }));

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;
  const finishClose = useCallback(() => { onCloseRef.current(); }, []);

  // Runs once per open, however many ways it's closed at the same time.
  // `speed` is the flick's, in points per second; 0 from Cancel or a result.
  const dismiss = useCallback((speed = 0) => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    onRevealRef.current?.();
    const left = Math.max(0, windowH - ty.value);
    const duration = speed > 0
      ? Math.min(320, Math.max(140, (left / Math.max(speed, 1400)) * 1000))
      : 280;
    ty.value = withTiming(
      windowH,
      { duration, easing: speed > 0 ? Easing.out(Easing.quad) : Easing.inOut(Easing.cubic) },
      // Closes even if something interrupts the slide, so it can't get stuck.
      () => { runOnJS(finishClose)(); },
    );
  }, [windowH, ty, finishClose]);
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (visible) {
      closing.current = false;
      sheetDragging.current = false;
      dragHidKeyboard.current = false;
      openedAt.current = Date.now();
      ty.value = -12;
      opacity.value = 0;
      scrollY.value = 0;
      ty.value = withTiming(0, { duration: 220 });
      opacity.value = withTiming(1, { duration: 200 });
    }
  }, [visible, ty, opacity, scrollY]);

  const onDragStart = useCallback(() => { sheetDragging.current = true; }, []);
  const putKeyboardAway = useCallback(() => {
    dragHidKeyboard.current = true;
    Keyboard.dismiss();
    onRevealRef.current?.();
  }, []);
  const onDragEnd = useCallback((close: boolean, speed: number, hadKeyboardAway: boolean) => {
    sheetDragging.current = false;
    if (close) dismissRef.current(speed);
    else if (hadKeyboardAway) inputRef.current?.focus();
  }, []);

  // The list scrolls as usual; once it's at the top, dragging further down
  // moves the whole page instead.
  const scrollHandler = useAnimatedScrollHandler({ onScroll: e => { scrollY.value = e.contentOffset.y; } });
  const { listGesture, sheetGesture } = useMemo(() => {
    const listGesture = Gesture.Native();
    const sheetGesture = Gesture.Pan()
      .activeOffsetY(10)
      .failOffsetX([-24, 24])
      .simultaneousWithExternalGesture(listGesture)
      .onStart(e => {
        dragBase.value = e.translationY;
        keyboardAway.value = false;
        runOnJS(onDragStart)();
      })
      .onUpdate(e => {
        if (scrollY.value > 0.5 && ty.value <= 0) { dragBase.value = e.translationY; return; }
        const y = Math.max(0, e.translationY - dragBase.value);
        ty.value = y;
        if (y > 6 && !keyboardAway.value) { keyboardAway.value = true; runOnJS(putKeyboardAway)(); }
      })
      .onEnd(e => {
        const moved = ty.value;
        const close = moved > CLOSE_DRAG || (moved > 24 && e.velocityY > CLOSE_FLICK);
        if (!close && moved > 0) ty.value = withSpring(0, { damping: 24, stiffness: 280, velocity: e.velocityY });
        runOnJS(onDragEnd)(close, Math.max(0, e.velocityY), keyboardAway.value);
      })
      .onFinalize((_, success) => {
        // A cancelled drag (another touch took over) settles back.
        if (!success && ty.value > 0 && ty.value < windowH) ty.value = withSpring(0, { damping: 24, stiffness: 280 });
      });
    return { listGesture, sheetGesture };
  }, [windowH, ty, scrollY, dragBase, keyboardAway, onDragStart, putKeyboardAway, onDragEnd]);

  // Follow the keyboard's height while open: the first open's estimate, or a
  // different keyboard (emoji, another language). Hiding the keyboard leaves
  // the sheet as it is.
  useEffect(() => {
    if (!visible) return;
    const sub = Keyboard.addListener('keyboardWillShow', e => {
      dragHidKeyboard.current = false;
      const h = e.endCoordinates.height;
      lastKeyboardHeight = h;
      if (Math.abs(h - keyboardHRef.current) < 1) return;
      keyboardHRef.current = h;
      const duration = Math.max(e.duration || 0, 10);
      LayoutAnimation.configureNext({ duration, update: { duration, type: LayoutAnimation.Types.keyboard } });
      setKeyboardH(h);
    });
    // Putting the keyboard away another way (an iPad's hide-keyboard key)
    // closes search too: the page is for typing. Dragging the page puts it
    // away on purpose, and the drag decides on release.
    const hide = Keyboard.addListener('keyboardWillHide', () => {
      if (dragHidKeyboard.current) { dragHidKeyboard.current = false; return; }
      if (closing.current || sheetDragging.current || Date.now() - openedAt.current <= 400) return;
      dismissRef.current();
    });
    return () => { sub.remove(); hide.remove(); };
  }, [visible]);

  // ── Data loading ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible) return;
    let live = true;
    loadRecentSearches(userId).then(list => { if (live) setRecents(list); });
    return () => { live = false; };
  }, [visible, userId]);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const headers = { Authorization: `Bearer ${tok}` };
        const [parksRes, visitsRes, friendsRes] = await Promise.all([
          parksLoaded.current ? null : fetch(`${BASE}/api/parks`, { headers }),
          fetch(`${BASE}/api/visits`, { headers }),
          userId ? fetch(`${BASE}/api/friends?userId=${userId}&type=friends`, { headers }) : null,
        ]);
        if (parksRes?.ok) {
          const data: ParkLite[] = await parksRes.json();
          setParks(data.map(p => ({
            park_code: p.park_code, name: p.name, states: p.states,
            is_national_park: p.is_national_park, designation: p.designation ?? null,
          })));
          parksLoaded.current = true;
        }
        if (visitsRes.ok) setVisits(await visitsRes.json());
        if (friendsRes?.ok) setFriends(await friendsRes.json());
      } catch { /* ignore */ }
    })();
  }, [visible, userId]);

  const searchUsers = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) { setUserResults([]); return; }
    const mySeq = ++seq.current;
    setSearchFailed(false);
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('No sign-in token');
      const res = await fetch(
        `${BASE}/api/users?q=${encodeURIComponent(trimmed)}&limit=5`,
        { headers: { Authorization: `Bearer ${tok}` } }
      );
      if (res.ok) {
        const data: UserResult[] = await res.json();
        if (mySeq === seq.current) { setUserResults(data.slice(0, 5)); setSearching(false); }
      } else { throw new Error(`HTTP ${res.status}`); }
    } catch { if (mySeq === seq.current) { setSearchFailed(true); setSearching(false); } }
  }, []);

  const handleChange = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    if (!q.trim()) { setUserResults([]); setSearching(false); return; }
    setSearching(true);
    timer.current = setTimeout(() => searchUsers(q), 250);
  };

  const close = () => {
    if (timer.current) clearTimeout(timer.current);
    setQuery('');
    setScope('all');
    setUserResults([]);
    setSearching(false);
    dismiss();
  };

  const remember = (item: RecentSearch) => {
    addRecentSearch(userId, item).then(setRecents).catch(() => {});
  };

  const openPark = (park: ParkLite) => {
    remember({
      kind: 'park', park_code: park.park_code, name: park.name, states: park.states,
      is_national_park: park.is_national_park, designation: park.designation ?? null,
    });
    close();
    router.push({
      pathname: '/park/[id]',
      params: { id: park.park_code, name: park.name, states: park.states },
    } as never);
  };

  const openUser = (u: UserResult) => {
    remember({
      kind: 'user', clerk_user_id: u.clerk_user_id, username: u.username,
      display_name: u.display_name, avatar_url: u.avatar_url,
    });
    close();
    router.push(`/user/${u.clerk_user_id}` as never);
  };

  const clearRecents = () => {
    setRecents([]);
    clearRecentSearches(userId).catch(() => {});
  };

  const trimmedQuery = query.trim().toLowerCase();

  const parksWithStatus: ParkWithStatus[] = parks.map(p => ({
    ...p,
    status: resolveParkStatus(p.park_code, visits),
  }));

  // Every word has to match the name, a state (code or full name) or the
  // designation (v2.1 redesign): "utah monument", "wy", "grand".
  const words = trimmedQuery.split(/\s+/).filter(Boolean);
  const filteredParks = parksWithStatus.filter(p => {
    if (!words.length) return true;
    const states = p.states.split(',').map(st => st.trim());
    const hay = [p.name, ...states, ...states.map(st => fullStateName(st)), p.designation ?? ''].join(' ').toLowerCase();
    return words.every(w => hay.includes(w));
  });
  const byName = (x: ParkWithStatus, y: ParkWithStatus) => x.name.localeCompare(y.name);
  const npResults = filteredParks.filter(p => p.is_national_park).sort(byName);
  const areaResults = filteredParks.filter(p => !p.is_national_park).sort(byName);

  const latestVisitDate = (code: string) =>
    visits
      .filter(v => v.park_code === code && !v.is_bucket_list && v.visited_date)
      .map(v => v.visited_date!)
      .sort()
      .reverse()[0] ?? '';

  const suggestions =
    !trimmedQuery
      ? {
          recent: parksWithStatus
            .filter(p => p.status === 'visited')
            .sort((a, b) => latestVisitDate(b.park_code).localeCompare(latestVisitDate(a.park_code)))
            .slice(0, 3),
          bucket: parksWithStatus.filter(p => p.status === 'bucketList').slice(0, 3),
          // No visits yet: the busiest national parks (it used to take the
          // first five in list order).
          popular: visits.length ? [] : MOST_VISITED
            .map(c => parksWithStatus.find(p => p.park_code === c))
            .filter((p): p is NonNullable<typeof p> => !!p)
            .slice(0, 5),
        }
      : null;

  const noResults   = trimmedQuery.length > 0 && !searching && filteredParks.length === 0 && userResults.length === 0;
  // "All" shows a few of each group; a scope pill shows that group in full.
  const cap = (n: number) => (scope === 'all' ? Math.min(n, GROUP_MAX) : Math.min(n, MAX_LIST));
  const showNp = trimmedQuery && (scope === 'all' || scope === 'np') && npResults.length > 0;
  const showAreas = trimmedQuery && (scope === 'all' || scope === 'areas') && areaResults.length > 0;
  const showPeople = trimmedQuery && (scope === 'all' || scope === 'people') && userResults.length > 0;

  // VoiceOver hears how many results there are once typing pauses, rather
  // than having to go looking under the field.
  const resultCount = trimmedQuery && !searching ? filteredParks.length + userResults.length : null;
  useEffect(() => {
    if (resultCount == null) return;
    const t = setTimeout(() => announce(resultCount === 0 ? (searchFailed ? 'Search couldn’t load' : 'No results') : resultCount === 1 ? '1 result' : `${resultCount} results`), 700);
    return () => clearTimeout(t);
  }, [resultCount, trimmedQuery, searchFailed]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={close}
      onShow={() => {
        onShown?.();
        if (!closing.current) inputRef.current?.focus();
      }}
      statusBarTranslucent
    >
      {/* A modal is its own native root, so gestures need their own root view. */}
      <GestureHandlerRootView style={{ flex: 1, justifyContent: 'flex-start' }}>
        <GestureDetector gesture={sheetGesture}>
        {/* Moves and fades only: the page color is on the plain View inside
            (dynamic colors crash in Reanimated styles). */}
        <Reanimated.View style={[{ height: windowH }, sheetStyle]}>
        <View style={[styles.sheet, { height: windowH, paddingTop: insets.top + 6 }]} onAccessibilityEscape={close}>
          {/* Search field with Cancel (v2.1 redesign) */}
          <View style={styles.searchWrap}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={16} color={C.inkMute} />
              <TextInput
                ref={inputRef}
                // Focuses as soon as the field is on screen, a little before
                // the modal reports it's shown (onShow, kept as a fallback),
                // so the keyboard starts sooner (tester, Dec 18).
                autoFocus
                style={styles.searchInput}
                value={query}
                onChangeText={handleChange}
                placeholder="Parks, states, or people…"
                accessibilityRole="search"
                placeholderTextColor={C.inkMute}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {query.length > 0 && (
                <TouchableOpacity accessibilityRole="button" onPress={() => handleChange('')} hitSlop={8} accessibilityLabel="Clear">
                  <Ionicons name="close-circle" size={16} color={C.inkMute} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={close} hitSlop={8}>
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {trimmedQuery.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.scopes} keyboardShouldPersistTaps="handled">
              {SCOPES.map(sc => {
                const on = scope === sc.key;
                return (
                  <TouchableOpacity key={sc.key} onPress={() => setScope(sc.key)} style={[styles.scope, on && { backgroundColor: T.primary, borderColor: T.primary }]} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[styles.scopeText, on && styles.scopeTextOn]}>{sc.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Results */}
          {/* The top rule is on a plain View: dynamic colors crash in Reanimated styles. */}
          <View style={styles.resultsScroll}>
          <GestureDetector gesture={listGesture}>
          <Reanimated.ScrollView
            style={{ flex: 1 }}
            // Room to scroll the last results out from under the keyboard.
            contentContainerStyle={{ paddingBottom: keyboardH }}
            keyboardShouldPersistTaps="handled"
            // Swiping down closes search by moving the whole page (the
            // sheet gesture above), so the list itself doesn't bounce at the
            // top or drag the keyboard.
            keyboardDismissMode="none"
            bounces={false}
            onScroll={scrollHandler}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
          >
            {suggestions ? (
              <>
                {recents.length > 0 && (
                  <>
                    <View style={styles.sectionHead}>
                      <Text style={[styles.sectionTitle, styles.sectionTitleInHead]} accessibilityRole="header">Recent searches</Text>
                      <TouchableOpacity accessibilityRole="button" onPress={clearRecents} hitSlop={8} accessibilityLabel="Clear recent searches">
                        <Text style={[styles.sectionAction, { color: T.primary }]}>Clear</Text>
                      </TouchableOpacity>
                    </View>
                    {recents.map(r => r.kind === 'park' ? (
                      <ParkRow
                        key={recentSearchId(r)}
                        park={parksWithStatus.find(p => p.park_code === r.park_code)
                          ?? { ...r, designation: r.designation ?? null, status: resolveParkStatus(r.park_code, visits) }}
                        onPress={() => openPark(r)}
                      />
                    ) : (
                      <UserRow key={recentSearchId(r)} u={r} onPress={() => openUser(r)} />
                    ))}
                  </>
                )}
                {suggestions.recent.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">Recently visited</Text>
                    {suggestions.recent.map(p => (
                      <ParkRow key={p.park_code} park={p} onPress={() => openPark(p)} />
                    ))}
                  </>
                )}
                {suggestions.bucket.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">On your bucket list</Text>
                    {suggestions.bucket.map(p => (
                      <ParkRow key={p.park_code} park={p} onPress={() => openPark(p)} />
                    ))}
                  </>
                )}
                {suggestions.popular.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">Popular parks</Text>
                    {suggestions.popular.map(p => (
                      <ParkRow key={p.park_code} park={p} onPress={() => openPark(p)} />
                    ))}
                  </>
                )}
                {friends.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">People</Text>
                    {friends.slice(0, 3).map(u => (
                      <UserRow key={u.clerk_user_id} u={u} onPress={() => openUser(u)} />
                    ))}
                  </>
                )}
              </>
            ) : noResults && searchFailed ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Couldn’t search</Text>
                <Text style={styles.emptyMuted}>Check your connection and try again.</Text>
              </View>
            ) : noResults ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>No results</Text>
                <Text style={styles.emptyMuted}>Nothing matched &ldquo;{query.trim()}&rdquo;.</Text>
              </View>
            ) : (
              <>
                {showNp && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">National Parks ({npResults.length})</Text>
                    {npResults.slice(0, cap(npResults.length)).map(p => (
                      <ParkRow key={p.park_code} park={p} onPress={() => openPark(p)} />
                    ))}
                  </>
                )}
                {showAreas && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">Park Areas ({areaResults.length})</Text>
                    {areaResults.slice(0, cap(areaResults.length)).map(p => (
                      <ParkRow key={p.park_code} park={p} onPress={() => openPark(p)} />
                    ))}
                  </>
                )}
                {showPeople && (
                  <>
                    <Text style={styles.sectionTitle} accessibilityRole="header">People</Text>
                    {userResults.map(u => (
                      <UserRow key={u.clerk_user_id} u={u} onPress={() => openUser(u)} />
                    ))}
                  </>
                )}
              </>
            )}
            <View style={{ height: 8 }} />
          </Reanimated.ScrollView>
          </GestureDetector>
          </View>

        </View>
        </Reanimated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // The whole screen, in the page color.
  sheet: {
    backgroundColor: C.bg,
    overflow: 'hidden',
  },


  // The field and Cancel on one row (v2.1 redesign; there's no title row).
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  cancel: { fontSize: 15, fontWeight: '600', color: C.ink },
  scopes: { gap: 6, paddingHorizontal: 14, paddingBottom: 10 },
  scope: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100,
    backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
  },
  scopeText: { fontSize: 13, fontWeight: '600', color: C.inkSoft },
  scopeTextOn: { color: C.onPrimary },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tagVisited: { backgroundColor: dyn('rgba(47,122,74,0.12)', 'rgba(93,181,130,0.18)') },
  tagBucket: { backgroundColor: 'rgba(224,164,74,0.16)' },
  tagText: { fontSize: 11, fontWeight: '700' },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.surfaceAlt,
    borderWidth: 0.5,
    borderColor: C.hairline,
    // Overshoots on purpose — clamps to a full pill (iOS 26 search bar
    // look, matches the map page's search bar) regardless of exact height.
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: C.ink,
    padding: 0,
  },

  resultsScroll: {
    flex: 1,
    borderTopWidth: 0.5,
    borderTopColor: C.hairlineSoft,
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.inkMute,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 2,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingRight: 16,
  },
  sectionTitleInHead: { flexShrink: 1 },
  sectionAction: { fontSize: 13, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: C.ink,
  },
  rowSub: {
    fontSize: 13,
    color: C.inkMute,
    marginTop: 1,
  },

  emptyBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.ink,
    letterSpacing: -0.2,
  },
  emptyMuted: {
    fontSize: 13,
    color: C.inkMute,
    textAlign: 'center',
  },
});
