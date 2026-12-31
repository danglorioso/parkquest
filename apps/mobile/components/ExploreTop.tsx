import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Animated, Easing, Platform, Pressable, StyleSheet, TouchableOpacity, View, useColorScheme,
  type ColorValue,
} from 'react-native';
import { Text } from '@/components/Text';
import { SIDEBAR_HEADER_MID, useContentWidth, usePadSidebar } from '@/lib/tabBar';
import { useLargeText } from '@/lib/responsive';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { openYouMenuItem, youMenuActions, youMenuHint } from '@/lib/youMenu';
import Svg, { Line } from 'react-native-svg';
import { Avatar } from '@/components/Avatar';
import { NotificationBell } from '@/components/NotificationCenter';
import { BadgeLightbox, type LightboxBadge } from '@/components/BadgeLightbox';
import { prefetchLightboxStamps, StampLightbox } from '@/components/StampLightbox';
import { prefetchMomentStamps } from '@/components/StampedMoment';
import { NATIONAL_PARK_COUNT, parkCountName, parkDotColumns, shortParkName } from '@parkquest/types';
import * as Location from 'expo-location';
import { STATIC as C } from '@/lib/palette';
import { chooseGreeting } from '@/lib/greeting';
import { markLandingReady } from '@/lib/landingReady';
import { statesLabel } from '@/lib/stateNames';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStampVersions } from '@/lib/stampVersions';
import { useFormatTemp } from '@/lib/temperature';

// The top of Explore (v2.1 redesign): the date over a greeting that changes
// with context, season and time of day (lib/greeting.ts), the bell and your
// avatar, then one card: "You're in {park}" while you're in a National Park,
// otherwise the National Parks card. ("Just back" and "Trip soon" come once there's trip
// data to build them from.) Until your parks and visits load, the greeting,
// the count, "to go" and the dots are a pulsing skeleton, as on the web, so
// the card never says 0 first.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const IS_PAD = Platform.OS === 'ios' && Platform.isPad;
// The date line's height, and how far the date and greeting drop below their
// place in the layout (styles.drop).
const DATE_LINE = 18;
const DROP = 6;
const H_PAD = 20;
// Close enough to a National Park's center to count as being in it. Parks
// have no boundaries in our data; this catches the big parks' main areas.
const IN_PARK_MILES = 15;
const GOLD = '#E0A44A';
// The touched dot's ring: a 1.5pt line with a 2pt gap around the dot.
const RING_W = 1.5;
const RING_OUT = 2 + RING_W;
const ACCENT = '#C56B3D';

export interface ExplorePark {
  park_code: string;
  name: string;
  states: string;
  image_url: string | null;
  latitude: string | null;
  longitude: string | null;
  is_national_park?: boolean;
}

export interface ExploreVisit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
  // For how well other parks fit you (packages/types/src/taste.ts).
  park_name?: string | null;
  rating?: number | null;
  would_return?: string | null;
  activities?: string[] | null;
}

export const shortPark = shortParkName;

function miles(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

// One pulse for every bone, like the web's animate-pulse (opacity 1 → 0.5 →
// 1 over 2s). Back at 1 once it stops.
function usePulse(on: boolean) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) return;
    const half = { duration: 1000, easing: Easing.bezier(0.4, 0, 0.6, 1), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.5, ...half }),
      Animated.timing(pulse, { toValue: 1, ...half }),
    ]));
    loop.start();
    return () => { loop.stop(); pulse.setValue(1); };
  }, [on, pulse]);
  return pulse;
}

// A loading block shaped like what it stands in for. Only mounted while
// loading, so the real content never sits under the pulse. The color is on
// the inner View, outside the animated style.
function Bone({ w, h, r = 8, pulse, style }: {
  w: number | `${number}%`;
  h: number;
  r?: number;
  pulse: Animated.Value;
  style?: object;
}) {
  return (
    <Animated.View style={[{ width: w, height: h, opacity: pulse }, style]} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: C.surfaceAlt }]} />
    </Animated.View>
  );
}

// The count's digits the last time it loaded, so its placeholder is as wide
// as the number that replaces it and "of 65" doesn't move. One until it's
// known: most people have stamped fewer than 10. Read at startup, well
// before Explore draws.
const COUNT_DIGITS_KEY = 'pq_sixty_four_digits';
let countDigits = 1;
AsyncStorage.getItem(COUNT_DIGITS_KEY).then(v => { if (v === '2') countDigits = 2; }).catch(() => {});

// ── The National Parks card ────────────────────────────────────────────────────────────

function SixtyFour({ nationalParks, visited, bucket, areasLogged, loaded, pulse, onPress, onOpenStamp }: {
  nationalParks: ExplorePark[];
  visited: Set<string>;
  bucket: Set<string>;
  areasLogged: number;
  /** Parks and your visits are in; until then the card is a skeleton. */
  loaded: boolean;
  pulse: Animated.Value;
  onPress: () => void;
  /** A park's dot opens its stamp (Dan, Dec 5). The count and "to go" open
   *  You; the rest of the card does nothing (Dan, Dec 11). */
  onOpenStamp: (park: ExplorePark) => void;
}) {
  const width = useContentWidth();
  const total = nationalParks.length || NATIONAL_PARK_COUNT;
  const count = nationalParks.filter(p => visited.has(p.park_code)).length;
  const inner = width - H_PAD * 2 - 36;
  // Every row full: 65 parks are five rows of 13.
  const cols = parkDotColumns(total);
  const dot = Math.floor((inner - (cols - 1) * 5) / cols);
  // VoiceOver: the dots are one adjustable element. Swiping up or down
  // steps through the parks; a double-tap opens the one it's on.
  const [a11yIdx, setA11yIdx] = useState(0);
  const a11yPark = nationalParks[Math.min(a11yIdx, nationalParks.length - 1)];
  const parkStatus = (p: ExplorePark) => visited.has(p.park_code) ? 'stamped' : bucket.has(p.park_code) ? 'on your bucket list' : 'not stamped yet';
  const bucketCount = nationalParks.filter(p => !visited.has(p.park_code) && bucket.has(p.park_code)).length;
  useEffect(() => {
    const digits = String(count).length;
    if (!loaded || digits === countDigits) return;
    countDigits = digits;
    AsyncStorage.setItem(COUNT_DIGITS_KEY, String(digits)).catch(() => {});
  }, [loaded, count]);

  // A ring around the dot you touch (Dan, Dec 11): the dots are small enough
  // that a finger hides which one it's on. One ring, always mounted and
  // moved to the touched dot, so the fade (native driver) always attaches.
  // Hidden the moment a dot is touched and faded in only once it has moved
  // there: started on touch, the fade ran a frame ahead of the move and
  // flashed the ring on the first dot, or the last one touched.
  const [touched, setTouched] = useState<{ i: number; color: ColorValue; n: number } | null>(null);
  const ring = useRef(new Animated.Value(0)).current;
  const touches = useRef(0);
  // Still touching, and whether the fade-in has finished: a quick tap can
  // lift before the fade-in starts, so the fade-out waits for it.
  const holding = useRef(false);
  const shown = useRef(false);
  const fadeOut = () => {
    Animated.timing(ring, { toValue: 0, duration: 320, delay: 380, useNativeDriver: true }).start();
  };
  const showRing = (i: number, color: ColorValue) => {
    holding.current = true;
    shown.current = false;
    ring.stopAnimation();
    ring.setValue(0);
    setTouched({ i, color, n: ++touches.current });
  };
  useLayoutEffect(() => {
    if (!touched) return;
    Animated.timing(ring, { toValue: 1, duration: 110, useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      shown.current = true;
      if (!holding.current) fadeOut();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touched, ring]);
  const hideRing = () => {
    holding.current = false;
    if (shown.current) fadeOut();
  };

  return (
    <View style={styles.sixty}>
      <View style={styles.sixtyTop}>
        <Text style={styles.sixtyLabel}>The {parkCountName(total)}</Text>
        {!loaded ? (
          <Bone w={72} h={15} r={6} pulse={pulse} />
        ) : total - count > 0 && (
          <TouchableOpacity onPress={onPress} activeOpacity={0.6} hitSlop={8} accessibilityRole="button">
            <Text style={styles.toGo}>{total - count} to go</Text>
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity
        style={styles.sixtyCount}
        onPress={onPress}
        disabled={!loaded}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={loaded ? `${count} of ${total} National Parks` : 'Loading your National Parks'}
      >
        {loaded
          ? <Text style={styles.bigNum}>{count}</Text>
          // An unseen number as many digits long as last time keeps the
          // line box, width and baseline, so nothing moves when it arrives.
          : (
            <View>
              <Text style={[styles.bigNum, styles.bigNumHidden]}>{'0'.repeat(countDigits)}</Text>
              <Bone w="100%" h={46} r={14} pulse={pulse} style={styles.bigNumBone} />
            </View>
          )}
        <Text style={styles.bigOf}>of {total} National Parks</Text>
      </TouchableOpacity>
      <View
        style={styles.dots}
        accessible
        accessibilityRole={loaded && a11yPark ? 'adjustable' : undefined}
        accessibilityLabel={loaded
          ? `National Parks, ${count} stamped${bucketCount ? `, ${bucketCount} on your bucket list` : ''}`
          : 'Loading your National Parks'}
        accessibilityValue={loaded && a11yPark ? { text: `${shortPark(a11yPark.name)}, ${parkStatus(a11yPark)}` } : undefined}
        accessibilityHint={loaded && a11yPark ? 'Swipe up or down to go through the parks. Double-tap to open its stamp.' : undefined}
        accessibilityActions={loaded && a11yPark ? [{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }] : undefined}
        onAccessibilityAction={e => {
          if (!a11yPark) return;
          switch (e.nativeEvent.actionName) {
            case 'increment': setA11yIdx(i => Math.min(i + 1, nationalParks.length - 1)); break;
            case 'decrement': setA11yIdx(i => Math.max(i - 1, 0)); break;
            case 'activate': onOpenStamp(a11yPark); break;
          }
        }}
      >
        {!loaded && (
          <Animated.View style={[styles.dots, styles.dotsSkeleton, { opacity: pulse }]} pointerEvents="none">
            {Array.from({ length: total }, (_, i) => (
              <View key={i} style={{ width: dot, height: dot, borderRadius: dot / 2, borderWidth: 1.2, borderColor: C.hairline }} />
            ))}
          </Animated.View>
        )}
        {loaded && nationalParks.map((p, i) => {
          const v = visited.has(p.park_code);
          const bk = !v && bucket.has(p.park_code);
          const dotStyle = [
            { width: dot, height: dot, borderRadius: dot / 2 },
            v ? { backgroundColor: C.visited } : { borderWidth: 1.2, borderColor: bk ? GOLD : C.hairline },
          ];
          // Every dot opens its park's stamp, earned or still to earn (Dan,
          // Dec 5). The dot is its own View inside the tap target: drawn as
          // the Pressable's own style, the green fill didn't show.
          return (
            <Pressable
              key={p.park_code}
              onPress={() => onOpenStamp(p)}
              onPressIn={() => showRing(i, v ? C.visited : bk ? GOLD : C.inkSoft)}
              onPressOut={hideRing}
              hitSlop={2}
            >
              <View style={dotStyle} />
            </Pressable>
          );
        })}
        {/* Last child, so it draws over the neighboring dots. The color is on
            the inner View, outside the animated style. */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dotRing,
            {
              width: dot + RING_OUT * 2, height: dot + RING_OUT * 2,
              left: (touched ? touched.i % cols : 0) * (dot + 5) - RING_OUT,
              top: (touched ? Math.floor(touched.i / cols) : 0) * (dot + 5) - RING_OUT,
              opacity: ring,
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
            },
          ]}
        >
          <View style={[StyleSheet.absoluteFill, { borderRadius: dot / 2 + RING_OUT, borderWidth: RING_W, borderColor: touched?.color ?? C.inkSoft }]} />
        </Animated.View>
      </View>
      <View style={styles.sixtyFoot}>
        {/* No "+ 0" (Dan, Dec 5); the empty View keeps What counts? on the right. */}
        {loaded && areasLogged > 0
          ? <Text style={styles.areas}>+ {areasLogged} Park {areasLogged === 1 ? 'Area' : 'Areas'} logged</Text>
          : <View />}
        <TouchableOpacity accessibilityRole="button"
          hitSlop={8}
          onPress={() => Alert.alert(
            `What counts toward the ${total}?`,
            `Only the ${total} designated National Parks count. Monuments, historic sites, seashores, and other NPS units are Park Areas. They still go in your passport and earn badges.`,
          )}
        >
          <Text style={styles.whatCounts}>What counts?</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── You're in a park ──────────────────────────────────────────────────────────

function InPark({ park, stampedToday }: { park: ExplorePark; stampedToday: boolean }) {
  const router = useRouter();
  const fmtTemp = useFormatTemp();
  const [weather, setWeather] = useState<{ temp: number; unit: string; text: string } | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, {
      toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true,
    }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  useEffect(() => {
    let active = true;
    fetch(`${BASE}/api/parks/${park.park_code}/weather`)
      .then(r => (r.ok ? r.json() : null))
      .then(w => {
        const p = w?.periods?.[0];
        if (active && p) setWeather({ temp: p.temperature, unit: p.temperatureUnit, text: p.shortForecast });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [park.park_code]);

  const img = npsImage(park.image_url);
  const openPark = () => router.push({
    pathname: '/park/[id]',
    params: { id: park.park_code, name: park.name, states: park.states, imageUrl: park.image_url ?? '' },
  } as never);
  const logVisit = () => router.push({
    pathname: '/(modals)/log-visit',
    params: { parkCode: park.park_code, parkName: park.name, parkStates: park.states, parkImageUrl: park.image_url ?? '' },
  } as never);

  return (
    <View style={[styles.inPark, { backgroundColor: parkColor(park.park_code) }]}>
      {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <LinearGradient
        colors={['rgba(0,0,0,0.1)', 'rgba(10,20,14,0.82)']}
        locations={[0, 0.7]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.inParkBody}>
        <View style={styles.inParkTop}>
          <View style={styles.youreIn}>
            <View style={styles.pulseDot}>
              <View style={[StyleSheet.absoluteFill, styles.dotCore]} />
              <Animated.View
                style={[StyleSheet.absoluteFill, styles.dotCore, {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
                }]}
              />
            </View>
            <Text style={styles.youreInText}>You're in</Text>
          </View>
          {weather ? <Text style={styles.weather} numberOfLines={1}>{fmtTemp(weather.temp, weather.unit)} · {weather.text}</Text> : null}
        </View>
        <View style={{ marginTop: 56 }}>
          <Text style={styles.inParkState} numberOfLines={1}>{statesLabel(park.states, 34)}</Text>
          <Text style={styles.inParkName}>{park.name}</Text>
        </View>
        <View style={styles.inParkBtns}>
          <TouchableOpacity accessibilityRole="button"
            style={[styles.stampBtn, { backgroundColor: stampedToday ? '#2F7A4A' : ACCENT }]}
            onPress={stampedToday ? openPark : logVisit}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark" size={19} color="#FFFBF1" />
            <Text style={styles.stampText}>{stampedToday ? 'Stamped today' : `Stamp ${shortPark(park.name)}`}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.parkBtn} onPress={openPark} activeOpacity={0.8} accessibilityLabel={`${park.name} guide`}>
            <Ionicons name="compass-outline" size={22} color="#FFFBF1" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

// ── Explore top ───────────────────────────────────────────────────────────────

// The greeting when it names a badge ("One more for State Hopper"): the name
// has a fine dotted underline and opens the badge's popup, so it reads as a
// badge (Dan, Dec 5). iOS's own dashed and dotted underlines scale with the
// 31pt type into a few long dashes, so the dots are drawn here. The line is
// sized to fit the width the same way as the plain greeting (down to 80%).
// At the accessibility text sizes it wraps instead (lib/responsive.ts).
function BadgeGreeting({ parts, onBadge }: { parts: readonly [string, string, string]; onBadge: () => void }) {
  const dark = useColorScheme() === 'dark';
  const large = useLargeText();
  const lines = large ? undefined : 1;
  const [naturalW, setNaturalW] = useState(0);
  const [boxW, setBoxW] = useState(0);
  const [badge, setBadge] = useState({ w: 0, h: 0 });
  const scale = naturalW && boxW && !large ? Math.max(0.8, Math.min(1, boxW / naturalW)) : 1;
  const type = {
    fontSize: 31 * scale, letterSpacing: -0.9 * scale, lineHeight: 35 * scale,
  };
  const DOT = 5 * scale;
  return (
    <View style={[styles.greetingRow, large && styles.greetingRowWrap]} onLayout={e => setBoxW(e.nativeEvent.layout.width)}>
      {/* The whole line at full size, unseen, to know how much to shrink it. */}
      <View style={styles.greetingMeasure} pointerEvents="none">
        <Text style={[styles.greeting, { marginTop: 0, alignSelf: 'flex-start' }]} onLayout={e => setNaturalW(e.nativeEvent.layout.width)}>
          {parts.join('')}
        </Text>
      </View>
      <Text style={[styles.greeting, type, { marginTop: 0 }]} numberOfLines={lines}>{parts[0]}</Text>
      <Pressable onPress={onBadge} accessibilityRole="link" accessibilityHint="Shows what this badge takes" hitSlop={6}>
        <Text
          style={[styles.greeting, type, { marginTop: 0 }]}
          numberOfLines={lines}
          onLayout={e => setBadge({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {parts[1]}
        </Text>
        {badge.w > 0 && (
          <Svg
            width={badge.w}
            height={4}
            style={{ position: 'absolute', left: 0, top: badge.h * 0.86 }}
            pointerEvents="none"
          >
            <Line
              x1={1.5} y1={2} x2={badge.w - 1.5} y2={2}
              stroke={dark ? '#8E8676' : '#A39A88'}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeDasharray={`0.1 ${DOT}`}
            />
          </Svg>
        )}
      </Pressable>
      {parts[2] ? <Text style={[styles.greeting, type, { marginTop: 0 }]} numberOfLines={lines}>{parts[2]}</Text> : null}
    </View>
  );
}

export function ExploreTop({ parks, visits, loaded, userLocation, onHeaderHeight }: {
  parks: ExplorePark[];
  visits: ExploreVisit[];
  /** Parks and your visits have loaded (or failed). */
  loaded: boolean;
  userLocation: { lat: number; lng: number } | null;
  /** The date and greeting's height, so the iPad rail can start level with the card below them. */
  onHeaderHeight?: (h: number) => void;
}) {
  const router = useRouter();
  const sidebar = usePadSidebar();
  const { user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [greeting, setGreeting] = useState<string | null>(null);
  const [milestone, setMilestone] = useState<string | null | undefined>(undefined);
  // That badge, for its popup from the greeting's link.
  const [nearBadge, setNearBadge] = useState<LightboxBadge | null>(null);
  const [badgeOpen, setBadgeOpen] = useState(false);
  // A stamped park from the National Parks card, for its stamp popup.
  const [stampPark, setStampPark] = useState<ExplorePark | null>(null);
  const [now] = useState(() => new Date());
  // Location only counts if it's already allowed. Then give it a moment to
  // arrive, so "Welcome to Zion" can win the greeting.
  const [locationSettled, setLocationSettled] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    Location.getForegroundPermissionsAsync()
      .then(({ status }) => {
        if (status !== 'granted') setLocationSettled(true);
        else t = setTimeout(() => setLocationSettled(true), 2500);
      })
      .catch(() => setLocationSettled(true));
    return () => { if (t) clearTimeout(t); };
  }, []);
  useEffect(() => { if (userLocation) setLocationSettled(true); }, [userLocation]);

  const nationalParks = useMemo(
    () => parks.filter(p => p.is_national_park).sort((a, b) => a.name.localeCompare(b.name)),
    [parks],
  );
  const visited = useMemo(() => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)), [visits]);
  const bucket = useMemo(() => new Set(visits.filter(v => v.is_bucket_list).map(v => v.park_code)), [visits]);
  const npCodes = useMemo(() => new Set(nationalParks.map(p => p.park_code)), [nationalParks]);
  const areasLogged = [...visited].filter(c => !npCodes.has(c)).length;

  // Every dot's stamp popup, saved to disk ahead, so a tap shows its stamp at
  // once and the press plays on it (Dan, Dec 18).
  const stampVersions = useStampVersions();
  const dark = useColorScheme() === 'dark';
  useEffect(() => {
    if (!loaded || !stampVersions) return;
    prefetchLightboxStamps(
      stampVersions,
      nationalParks.map(p => ({ code: p.park_code, earned: visited.has(p.park_code) })),
      dark,
    );
  }, [loaded, stampVersions, nationalParks, visited, dark]);
  // The Stamped moment's too: visits get logged where there's no signal.
  useEffect(() => {
    if (loaded && stampVersions) prefetchMomentStamps(stampVersions);
  }, [loaded, stampVersions]);

  // In a National Park right now (only when location is already allowed; the
  // primer that asks comes in its own session).
  const inPark = useMemo(() => {
    if (!userLocation) return null;
    let best: { park: ExplorePark; d: number } | null = null;
    for (const p of nationalParks) {
      if (!p.latitude || !p.longitude) continue;
      const d = miles(userLocation.lat, userLocation.lng, parseFloat(p.latitude), parseFloat(p.longitude));
      if (d <= IN_PARK_MILES && (!best || d < best.d)) best = { park: p, d };
    }
    return best?.park ?? null;
  }, [userLocation, nationalParks]);

  const today = new Date().toDateString();
  const stampedToday = !!inPark && visits.some(v =>
    v.park_code === inPark.park_code && !v.is_bucket_list && v.visited_date && new Date(v.visited_date).toDateString() === today);

  // The badge you're one park away from, for "One more for {badge}".
  useEffect(() => {
    let active = true;
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) { if (active) setMilestone(null); return; }
      try {
        const res = await fetch(`${BASE}/api/badges`, { headers: { Authorization: `Bearer ${tok}` } });
        const badges: LightboxBadge[] = res.ok ? (await res.json()).badges ?? [] : [];
        const near = badges.find(b => !b.earned && b.progress_target && b.progress_target > 1
          && (b.progress_target - (b.progress_current ?? 0)) === 1);
        if (active) { setMilestone(near?.name ?? null); setNearBadge(near ?? null); }
      } catch {
        if (active) setMilestone(null);
      }
    })();
    return () => { active = false; };
  }, []);

  // One greeting per app open, picked once everything it depends on is in.
  useEffect(() => {
    if (greeting || !loaded || milestone === undefined || !locationSettled) return;
    const dated = visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));
    const first = dated[0];
    const firstPark = first ? parks.find(p => p.park_code === first.park_code) : undefined;
    chooseGreeting({
      now,
      inPark: inPark ? shortPark(inPark.name) : null,
      nearMilestone: milestone,
      bucketParks: nationalParks.filter(p => bucket.has(p.park_code)).map(p => shortPark(p.name)),
      toGo: nationalParks.length ? nationalParks.length - nationalParks.filter(p => visited.has(p.park_code)).length : null,
      joinedAt: user?.createdAt ? new Date(user.createdAt).toISOString() : null,
      firstStamp: first && firstPark ? { date: first.visited_date!, park: shortPark(firstPark.name) } : null,
    }).then(text => {
      setGreeting(text);
      markLandingReady();
    });
  }, [greeting, loaded, milestone, locationSettled, visits, parks, nationalParks, bucket, visited, inPark, user?.createdAt, now]);

  const dateLine = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  // The greeting split around the badge it names, if it names one.
  const badgeAt = greeting && milestone && nearBadge ? greeting.indexOf(milestone) : -1;
  const largeText = useLargeText();
  const greetingParts = greeting && milestone && badgeAt >= 0
    ? [greeting.slice(0, badgeAt), milestone, greeting.slice(badgeAt + milestone.length)] as const
    : null;
  const goYou = () => router.navigate('/(tabs)/profile' as never);
  const pulse = usePulse(!loaded || !greeting);
  // Your avatar opens a menu of your own places (lib/youMenu.ts).
  const menuInk = dark ? '#FFFBF1' : '#26231C';
  const isAdmin = user?.publicMetadata?.role === 'admin';
  return (
    <View style={styles.wrap}>
      {/* The bell and avatar sit beside the date, so the greeting gets the
          full width: a 28-character line doesn't fit next to them at 31pt. */}
      <View style={[styles.header, sidebar === 'full' && styles.headerBesideSidebar]} onLayout={onHeaderHeight ? e => onHeaderHeight(Math.round(e.nativeEvent.layout.height)) : undefined}>
        <View style={styles.headerRow}>
          <Text style={[styles.date, styles.drop]}>{dateLine}</Text>
          {/* iPad: the sidebar has the bell and you (components/PadSidebar.tsx). */}
          {!IS_PAD && (
            <View style={styles.headerBtns}>
              <NotificationBell style={styles.bell} />
              <MenuView
                // Opens under the avatar, not grown out of it over the photo
                // (Dan, Dec 18; patches/@react-native-menu__menu@2.0.0.patch).
                testID="menu-opens-below"
                title={user?.fullName ?? (user?.username ? `@${user.username}` : undefined)}
                actions={youMenuActions(isAdmin, menuInk)}
                onPressAction={({ nativeEvent }) => openYouMenuItem(router, nativeEvent.event)}
              >
                <View style={styles.avatarRing} accessible accessibilityRole="button" accessibilityLabel="You" accessibilityHint={youMenuHint(isAdmin)}>
                  <Avatar url={user?.imageUrl ?? null} name={user?.fullName ?? user?.username ?? null} size={36} />
                </View>
              </MenuView>
            </View>
          )}
        </View>
        <View style={styles.drop}>
          {greetingParts ? (
            <BadgeGreeting parts={greetingParts} onBadge={() => setBadgeOpen(true)} />
          ) : (
            <View>
              <Text style={styles.greeting} numberOfLines={largeText ? undefined : 1} adjustsFontSizeToFit={!largeText} minimumFontScale={0.8}>
                {greeting ?? ' '}
              </Text>
              {/* Over the empty line, which keeps its height for the greeting. */}
              {!greeting && <Bone w="70%" h={30} r={10} pulse={pulse} style={styles.greetingBone} />}
            </View>
          )}
        </View>
      </View>
      {badgeOpen && nearBadge && <BadgeLightbox badge={nearBadge} onClose={() => setBadgeOpen(false)} />}
      {stampPark && (
        <StampLightbox
          stamp={{
            park_code: stampPark.park_code, name: stampPark.name, states: stampPark.states,
          }}
          // The full visit rows from /api/visits (ExploreVisit only names the fields used here).
          visits={visits.filter(v => v.park_code === stampPark.park_code && !v.is_bucket_list && v.visited_date) as never}
          unearned={visited.has(stampPark.park_code) ? undefined : { bucketListed: bucket.has(stampPark.park_code) }}
          onClose={() => setStampPark(null)}
          onViewPark={() => {
            const p = stampPark;
            setStampPark(null);
            router.push({
              pathname: '/park/[id]',
              params: { id: p.park_code, name: p.name, states: p.states, imageUrl: p.image_url ?? '' },
            } as never);
          }}
          onLogVisit={() => {
            const p = stampPark;
            setStampPark(null);
            router.push({
              pathname: '/(modals)/log-visit',
              params: { parkCode: p.park_code, parkName: p.name, parkStates: p.states },
            } as never);
          }}
          onOpenVisit={id => {
            setStampPark(null);
            router.push(`/parks/journal/${id}` as never);
          }}
        />
      )}

      {inPark ? (
        <View style={styles.cardWrap}><InPark park={inPark} stampedToday={stampedToday} /></View>
      ) : (
        <View style={styles.cardWrap}>
          <SixtyFour
            nationalParks={nationalParks}
            visited={visited}
            bucket={bucket}
            areasLogged={areasLogged}
            loaded={loaded}
            pulse={pulse}
            onPress={goYou}
            onOpenStamp={setStampPark}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: 6 },
  header: { paddingHorizontal: H_PAD, paddingTop: 8, paddingBottom: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  date: { fontSize: 15, lineHeight: DATE_LINE, fontWeight: '600', color: C.inkMute },
  // The date and greeting sit 6 lower than their place in the layout, closer
  // to the card below, while the bell, avatar and card stay put (Dan, Dec 11).
  drop: { top: DROP },
  // iPad: the date level with the sidebar's logo row (Dan, Dec 12), both
  // measured from the top safe inset.
  headerBesideSidebar: { paddingTop: SIDEBAR_HEADER_MID - DROP - DATE_LINE / 2 },
  // Clear of the bell and avatar above it (Dan, Dec 4: 2pt was too tight on iPhone).
  greeting: { fontSize: 31, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: C.ink, marginTop: 9 },
  greetingRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 9, overflow: 'hidden' },
  greetingRowWrap: { flexWrap: 'wrap' },
  greetingMeasure: { position: 'absolute', top: 0, left: 0, width: 2000, opacity: 0 },
  // Centered on the greeting's 35pt line, below its 9pt top margin.
  greetingBone: { position: 'absolute', left: 0, top: 9 + (35 - 30) / 2 },
  bell: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarRing: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: GOLD,
    alignItems: 'center', justifyContent: 'center',
  },
  cardWrap: { paddingHorizontal: H_PAD, paddingTop: 12 },

  sixty: {
    borderRadius: 22, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    paddingTop: 18, paddingHorizontal: 18, gap: 14,
  },
  // Rows wrap rather than run off the card at the larger text sizes.
  sixtyTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12, rowGap: 4 },
  sixtyLabel: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: C.ink },
  toGo: { fontSize: 14, fontWeight: '700', color: ACCENT },
  // Only as wide as its text: it's the tap target for You.
  sixtyCount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, alignSelf: 'flex-start' },
  bigNum: { fontSize: 52, fontWeight: '800', letterSpacing: -2, lineHeight: 54, color: C.ink },
  bigNumHidden: { color: 'transparent' },
  bigNumBone: { position: 'absolute', left: 0, top: 5 },
  bigOf: { fontSize: 17, color: C.inkSoft, flexShrink: 1 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  dotRing: { position: 'absolute' },
  dotsSkeleton: { width: '100%' },
  sixtyFoot: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12, rowGap: 6,
    borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 13, paddingBottom: 15,
  },
  areas: { fontSize: 14, color: C.inkSoft },
  whatCounts: { fontSize: 14, fontWeight: '700', color: C.ink },

  inPark: { borderRadius: 24, overflow: 'hidden' },
  inParkBody: { padding: 16, gap: 12 },
  inParkTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  youreIn: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingVertical: 6, paddingHorizontal: 10, borderRadius: 100,
    backgroundColor: 'rgba(255,251,241,0.18)',
  },
  pulseDot: { width: 8, height: 8 },
  dotCore: { borderRadius: 4, backgroundColor: '#F0A04B' },
  youreInText: { fontSize: 12, fontWeight: '800', color: '#FFFBF1' },
  weather: { flexShrink: 1, fontSize: 13, color: 'rgba(255,251,241,0.9)' },
  inParkState: { fontSize: 13, fontWeight: '700', color: 'rgba(255,251,241,0.85)' },
  inParkName: { fontSize: 27, fontWeight: '800', letterSpacing: -0.6, lineHeight: 29, color: '#FFFBF1' },
  inParkBtns: { flexDirection: 'row', gap: 8 },
  stampBtn: {
    flex: 1, minHeight: 50, paddingVertical: 6, borderRadius: 25,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  stampText: { fontSize: 16, fontWeight: '700', color: '#FFFBF1' },
  parkBtn: {
    width: 50, height: 50, borderRadius: 25,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,251,241,0.18)',
  },
});
