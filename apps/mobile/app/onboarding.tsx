import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, ScrollView, StyleSheet, TouchableOpacity, View, useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { NATIONAL_PARK_COUNT, shortParkName, type Badge, type InterestId } from '@parkquest/types';
import { PassportCard } from '@/components/PassportCard';
import { InterestTiles } from '@/components/InterestTiles';
import { LineIcon } from '@/components/LineIcon';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { STATIC as C, useColors } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import { loadOfflineParks } from '@/lib/offlineParks';
import { saveInterests } from '@/lib/interests';
import { getDefaultVisibility } from '@/lib/settings';
import { finishOnboarding } from '@/lib/onboarding';
import { badgeOutcome, showMoment } from '@/lib/moments';

// Onboarding (v2.1 redesign), once per new account. Simple and fun:
// 1. Welcome: your empty passport tilts up into place.
// 2. What are you into? The interest tiles (at least one).
// 3. Been anywhere already? Twelve popular parks to tick, then a rough year
//    for each (Dan, Dec 3: a visit needs a date), or Skip for now.
// 4. Passport reveal: the count, and the new stamps slamming onto the card.
// Back and Skip on the middle steps, and a 4-part progress bar. No location
// prompt here: it's asked for where it's needed.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const POPULAR = ['yose', 'zion', 'grca', 'acad', 'yell', 'arch', 'glac', 'grte', 'olym', 'romo', 'jotr', 'grsm'];
// One left edge with the passport card (its inset is 16).
const EDGE = 16;
// How long the passport takes to tilt up into place.
const TILT_MS = 800;
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1969 }, (_, i) => THIS_YEAR - i);

type Step = 'welcome' | 'interests' | 'parks' | 'when' | 'reveal';
interface ObPark {
  park_code: string; name: string; states: string; image_url: string | null;
  /** Set once stamped: the new visit, for writing it up as a post. */
  visitId?: number;
}

const shortPark = shortParkName;

function Bars({ step }: { step: Step }) {
  const T = useColors();
  const n = { welcome: 1, interests: 2, parks: 3, when: 3, reveal: 4 }[step];
  return (
    <View style={styles.bars}>
      {[1, 2, 3, 4].map(i => (
        <View key={i} style={[styles.bar, { backgroundColor: i <= n ? T.primary : C.hairline }]} />
      ))}
    </View>
  );
}

function SlamIn({ delay, rotate, children }: { delay: number; rotate: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), delay + 250);
    Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
    return () => clearTimeout(t);
  }, [v, delay]);
  return (
    <Animated.View style={{
      opacity: v,
      transform: [
        { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.9, 1] }) },
        { rotate: `${rotate}deg` },
      ],
    }}>
      {children}
    </Animated.View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const T = useColors();
  const { width } = useWindowDimensions();
  const dark = useColorScheme() === 'dark';
  const { user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [step, setStep] = useState<Step>('welcome');
  const [interests, setInterests] = useState<Set<InterestId>>(new Set());
  const [parks, setParks] = useState<ObPark[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [years, setYears] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [stamped, setStamped] = useState<ObPark[]>([]);
  const [npTotal, setNpTotal] = useState(NATIONAL_PARK_COUNT);
  const earned = useRef<Badge[]>([]);

  // The welcome passport tilts up into place.
  const tilt = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (step !== 'welcome' && step !== 'reveal') return;
    tilt.setValue(0);
    Animated.timing(tilt, { toValue: 1, duration: TILT_MS, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }).start();
  }, [step, tilt]);

  useEffect(() => {
    (async () => {
      let all: ObPark[] = (await loadOfflineParks())?.parks ?? [];
      if (!all.length) {
        try {
          const res = await fetch(`${BASE}/api/parks`);
          if (res.ok) all = await res.json();
        } catch { /* the grid waits */ }
      }
      setParks(POPULAR.map(c => all.find(p => p.park_code === c)).filter((p): p is ObPark => !!p));
    })();
  }, []);

  const done = () => {
    finishOnboarding();
    router.replace('/(tabs)/parks' as never);
    // Badges the stamps earned play once the tabs are up.
    if (earned.current.length) showMoment({ kind: 'badge', badges: earned.current });
  };

  // Write a new stamp up as a full post: the log-visit editor opens over
  // Explore with "Share as a post" on (Dan, Dec 3). The Badge moments are
  // skipped on this path (they'd sit under the sheet); the badges still land
  // in notifications.
  const writeUp = (p: ObPark) => {
    finishOnboarding();
    router.replace('/(tabs)/parks' as never);
    setTimeout(() => router.push({
      pathname: '/(modals)/log-visit',
      params: { visitId: String(p.visitId), share: '1' },
    } as never), 400);
  };

  const toggleInterest = (id: InterestId) => setInterests(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const afterInterests = async () => {
    setStep('parks');
    const tok = await getTokenRef.current();
    if (tok) saveInterests(tok, { interests: [...interests], check_in_dismissed: true });
  };

  const togglePark = (code: string) => {
    Haptics.selectionAsync();
    setPicked(prev => (prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]));
  };

  const stampAll = async () => {
    if (saving) return;
    setSaving(true);
    const tok = await getTokenRef.current();
    const visibility = await getDefaultVisibility();
    const ok: ObPark[] = [];
    for (const code of picked) {
      const y = years[code];
      if (!tok || !y) continue;
      try {
        const res = await fetch(`${BASE}/api/visits`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            park_code: code, visibility,
            visited_date: new Date(y, 0, 1, 12).toISOString(),
            visited_date_exact: false, visited_date_precision: 'year',
          }),
        });
        const p = parks.find(x => x.park_code === code);
        if (res.ok && p) {
          const body = await res.json().catch(() => null) as { visit?: { id?: number } } | null;
          ok.push({ ...p, visitId: body?.visit?.id });
        }
      } catch { /* left out of the reveal */ }
    }
    // Badges are awarded on this call; they play after the reveal.
    if (tok && ok.length) {
      const out = await badgeOutcome(tok);
      earned.current = out.badges;
      setNpTotal(out.npTotal);
    }
    setStamped(ok);
    setSaving(false);
    setStep('reveal');
  };

  const person = useMemo(() => ({
    userId: user?.id ?? 'new',
    name: user?.fullName ?? null,
    username: user?.username ?? null,
    avatarUrl: user?.imageUrl ?? null,
    joinedAt: user?.createdAt ? new Date(user.createdAt).toISOString() : null,
    parksVisited: step === 'reveal' ? stamped.length : 0,
    parksTotal: npTotal,
    areasVisited: 0,
    badgeCount: step === 'reveal' ? earned.current.length : 0,
  }), [user, step, stamped.length, npTotal]);

  const cardAnim = {
    opacity: tilt,
    transform: [
      { perspective: 900 },
      { translateY: tilt.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
      { rotateX: tilt.interpolate({ inputRange: [0, 1], outputRange: ['35deg', '0deg'] }) },
    ],
  };

  const allDated = picked.length > 0 && picked.every(c => years[c]);
  const tileW = Math.floor((Math.min(width, 560) - EDGE * 2 - 20) / 3);

  const topBar = (back: () => void) => (
    <View style={[styles.top, { paddingTop: insets.top + 14 }]}>
      <Bars step={step} />
      <View style={styles.navRow}>
        <TouchableOpacity accessibilityRole="button" onPress={back} hitSlop={8}><Text style={styles.nav}>Back</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={done} hitSlop={8}><Text style={styles.nav}>Skip</Text></TouchableOpacity>
      </View>
    </View>
  );

  const button = (label: string, onPress: () => void, enabled = true, busy = false) => (
    <TouchableOpacity accessibilityRole="button"
      onPress={onPress}
      disabled={!enabled || busy}
      style={[styles.button, { backgroundColor: enabled ? T.primary : C.surfaceAlt }]}
      activeOpacity={0.85}
    >
      {busy ? <ActivityIndicator color="#FFFBF1" /> : (
        <Text style={[styles.buttonText, !enabled && { color: C.inkMute }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );

  if (step === 'welcome') {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.welcome}>
          <View style={styles.tiltRoom}><Animated.View style={cardAnim}><PassportCard person={person} foilAfter={TILT_MS} /></Animated.View></View>
          <View style={[styles.pad, { marginTop: 30 }]}>
            <Text style={styles.kicker}>Welcome to ParkQuest</Text>
            <Text style={styles.bigTitle}>Here&apos;s your passport.</Text>
            <Text style={styles.body}>It&apos;s empty for now. Three quick steps and you&apos;ll be ready to fill it. Takes about a minute.</Text>
          </View>
        </View>
        <View style={styles.pad}>{button('Let\'s go', () => setStep('interests'))}</View>
      </View>
    );
  }

  if (step === 'interests') {
    return (
      <View style={styles.screen}>
        {topBar(() => setStep('welcome'))}
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.kicker}>Step 1 of 3</Text>
          <Text accessibilityRole="header" style={styles.title}>What are you into?</Text>
          <Text style={styles.body}>Pick a few. They shape Picked for you on Explore.</Text>
          <InterestTiles picked={interests} onToggle={toggleInterest} style={{ marginTop: 18 }} />
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          {button(interests.size ? 'Continue' : 'Pick at least one', afterInterests, interests.size > 0)}
        </View>
      </View>
    );
  }

  if (step === 'parks') {
    return (
      <View style={styles.screen}>
        {topBar(() => setStep('interests'))}
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.kicker}>Step 2 of 3</Text>
          <Text accessibilityRole="header" style={styles.title}>Been anywhere already?</Text>
          <Text style={styles.body}>Tap the parks you&apos;ve visited. You can add the rest, and the details, later.</Text>
          <View style={[styles.grid, { marginTop: 16 }]}>
            {parks.map(p => {
              const on = picked.includes(p.park_code);
              const img = npsImage(p.image_url);
              return (
                <TouchableOpacity
                  key={p.park_code}
                  onPress={() => togglePark(p.park_code)}
                  activeOpacity={0.85}
                  style={[styles.tile, { width: tileW, height: tileW / 0.82, backgroundColor: parkColor(p.park_code) }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={p.name}
                >
                  {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.6)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
                  {on && <View style={styles.ring} />}
                  {on && (
                    <View style={styles.tick}>
                      <LineIcon name="check" size={14} strokeWidth={2.6} color="#FFFFFF" />
                    </View>
                  )}
                  <View style={styles.tileText}>
                    <Text style={styles.tileName} numberOfLines={2}>{shortPark(p.name)}</Text>
                    <Text style={styles.tileState} numberOfLines={1}>{p.states.split(',').map(s => s.trim()).join(', ')}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          {!parks.length && <ActivityIndicator style={{ marginTop: 30 }} color={C.inkMute} />}
          <Text style={styles.note}>Not here? Search every Park Area from + later.</Text>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <Text style={styles.count}>
            {picked.length ? `${picked.length} ${picked.length === 1 ? 'park' : 'parks'} selected` : 'Tap the ones you\'ve visited'}
          </Text>
          {button(
            picked.length ? 'Continue' : 'Skip for now',
            () => setStep(picked.length ? 'when' : 'reveal'),
          )}
        </View>
      </View>
    );
  }

  if (step === 'when') {
    return (
      <View style={styles.screen}>
        {topBar(() => setStep('parks'))}
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.kicker}>Step 2 of 3</Text>
          <Text accessibilityRole="header" style={styles.title}>Roughly when?</Text>
          <Text style={styles.body}>A rough year is fine. You can add the exact dates later.</Text>
          <View style={{ gap: 12, marginTop: 16 }}>
            {picked.map(code => {
              const p = parks.find(x => x.park_code === code);
              if (!p) return null;
              return (
                <View key={code} style={styles.whenCard}>
                  <Text style={styles.whenName}>{shortPark(p.name)}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
                    {YEARS.map(y => {
                      const on = years[code] === y;
                      return (
                        <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: on }}
                          key={y}
                          onPress={() => setYears(prev => ({ ...prev, [code]: y }))}
                          style={[styles.chip, on && { backgroundColor: T.primary, borderColor: T.primary }]}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.chipText, on && { color: '#FFFBF1' }]}>{y}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          {button(
            allDated ? `Stamp ${picked.length} ${picked.length === 1 ? 'park' : 'parks'}` : 'Pick a year for each',
            stampAll, allDated, saving,
          )}
        </View>
      </View>
    );
  }

  // Reveal
  const n = stamped.length;
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.pad}><Bars step="reveal" /></View>
      <View style={styles.welcome}>
      <View style={styles.pad}><Text style={styles.kicker}>Step 3 of 3</Text></View>
      <View style={{ marginTop: 12 }}>
        <View style={styles.tiltRoom}><Animated.View style={cardAnim}><PassportCard person={person} foilAfter={TILT_MS} /></Animated.View></View>
        {n > 0 && (
          <View style={styles.stamps} pointerEvents="none">
            {stamped.slice(0, 3).map((p, i) => (
              <View key={p.park_code} style={{ marginLeft: i ? -26 : 0 }}>
                <SlamIn delay={500 + i * 160} rotate={((i * 23) % 17) - 8}>
                  <ParkStamp
                    parkCode={p.park_code} name={p.name} states={p.states}
                    colorIdx={stampSeed(p.park_code)} size={74} rotated={false}
                    idSuffix="onboarding" dark={dark}
                  />
                </SlamIn>
              </View>
            ))}
          </View>
        )}
      </View>
      <View style={[styles.pad, { marginTop: n ? 62 : 30 }]}>
        <Text style={styles.revealTitle}>
          {n ? `Your passport has ${n} ${n === 1 ? 'stamp' : 'stamps'}` : 'Your passport is ready'}
        </Text>
        <Text style={[styles.body, { marginTop: 8 }]}>
          {n ? 'Want the whole story? Write one up as a post with photos, now or later from You › Stamps.' : 'Log your first park when you get there. Tap + anytime.'}
        </Text>
      </View>
      {n > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginTop: 14 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: EDGE }}
        >
          {stamped.filter(p => p.visitId != null).map(p => (
            <TouchableOpacity accessibilityRole="button"
              key={p.park_code}
              onPress={() => writeUp(p)}
              style={styles.chip}
              activeOpacity={0.8}
              accessibilityLabel={`Write up ${p.name}`}
            >
              <Text style={styles.chipText}>Write up {shortPark(p.name)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      </View>
      <View style={styles.pad}>{button('Start exploring', done)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  // The tilting passport gets a clipped box of its own, with room around it.
  // Loose on the page, the half tilting away went behind the page's
  // background, so the passport seemed to load from the bottom up.
  tiltRoom: { overflow: 'hidden', paddingVertical: 60, marginVertical: -60 },
  welcome: { flex: 1, justifyContent: 'center', paddingBottom: 20 },
  pad: { paddingHorizontal: EDGE, width: '100%', maxWidth: 560, alignSelf: 'center' },
  top: { paddingHorizontal: EDGE, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  navRow: { flexDirection: 'row', justifyContent: 'space-between' },
  nav: { fontSize: 14, fontWeight: '600', color: C.inkMute },
  scroll: { paddingHorizontal: EDGE, paddingTop: 14, paddingBottom: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  kicker: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  bigTitle: { fontSize: 34, fontWeight: '800', letterSpacing: -1, lineHeight: 38, color: C.ink, marginTop: 4 },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.9, lineHeight: 34, color: C.ink, marginTop: 2 },
  revealTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -1, lineHeight: 36, color: C.ink },
  body: { fontSize: 16, lineHeight: 23, color: C.inkSoft, marginTop: 10 },
  footer: {
    paddingTop: 12, paddingHorizontal: EDGE, gap: 8,
    borderTopWidth: 0.5, borderTopColor: C.hairline,
    width: '100%', maxWidth: 560, alignSelf: 'center',
  },
  button: { minHeight: 52, paddingVertical: 6, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
  count: { textAlign: 'center', fontSize: 13, fontWeight: '600', color: C.inkSoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { borderRadius: 16, overflow: 'hidden' },
  ring: { ...StyleSheet.absoluteFillObject, borderRadius: 16, borderWidth: 3, borderColor: C.visited },
  tick: {
    position: 'absolute', top: 7, right: 7, width: 24, height: 24, borderRadius: 12,
    backgroundColor: C.visited, alignItems: 'center', justifyContent: 'center',
  },
  tileText: { position: 'absolute', left: 8, right: 8, bottom: 7 },
  tileName: { fontSize: 13, fontWeight: '800', lineHeight: 15, color: '#FFFBF1' },
  tileState: { fontSize: 11, color: '#FFFBF1', opacity: 0.8 },
  note: { textAlign: 'center', fontSize: 13, color: C.inkMute, marginTop: 14 },
  whenCard: {
    borderRadius: 16, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 12, gap: 10,
  },
  whenName: { fontSize: 15, fontWeight: '700', color: C.ink },
  chip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100,
    backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
  },
  chipText: { fontSize: 13, fontWeight: '700', color: C.inkSoft },
  // Straddling the card's bottom edge, mostly on the page, where the inks read.
  stamps: { position: 'absolute', right: 28, bottom: -50, flexDirection: 'row' },
});
