import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Platform, Share, StyleSheet, TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { Text, type TextRef } from '@/components/Text';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';
import { isDrawnStampVersion } from '@parkquest/types';
import { fullStampUri, ParkStamp, stampSeed } from '@/components/ParkStamp';
import { BadgePatch } from '@/components/BadgePatch';
import { useFocusOnMount } from '@/lib/a11y';
import { prefetchToDisk } from '@/lib/imagePrefetch';
import { MONTHS_ABB } from '@/lib/dates';
import type { StampedMoment as StampedData } from '@/lib/moments';

// The Stamped moment (v2.1 redesign), after logging: a cream passport page on a
// dark blurred backdrop, the park stamp slamming onto it in red ink (an ink
// ring blooms, a light haptic), the visit date typed underneath, then the
// National Parks count with the one-tick-per-park bar (new ticks pop in amber) and, if
// a badge came with it, a "New badge" row. Several past trips land one after
// another. A single park can go straight into your favorites from here (2.2).
// Share and Done; no confetti. Reduce Motion: fades only.

const INK = '#8E2B2B';
// The stamp's size when it's the only one on the page.
const ONE_STAMP = 170;
const CREAM = '#F2EBDB';
const MUTED = '#C9C1AF';
const AMBER = '#E8A13F';
const GREEN = '#5DB582';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const PAGE_H = 380;
// Opens the App Store on an iPhone, and the website anywhere else.
const INSTALL_URL = 'https://parkquest.me/download';
const MAX_STAMPS = 9;

function typedDate(d: StampedData['date']): string {
  if (!d) return '';
  const t = new Date(d.iso);
  const when = d.precision === 'year' ? `${t.getFullYear()}`
    : d.precision === 'month' ? `${MONTHS_ABB[t.getMonth()]} ${t.getFullYear()}`
    : `${MONTHS_ABB[t.getMonth()]} ${t.getDate()} ${t.getFullYear()}`;
  return `ENTERED · ${when}`.toUpperCase();
}

/** Saves every uploaded stamp in this page's red ink to disk, so a visit logged
 *  with no signal still stamps its own art (lib/outbox.ts). The ~260 the
 *  server draws would be a lot to download on every phone, so with no signal
 *  those parks get the ring stamp. */
export function prefetchMomentStamps(versions: Record<string, string>) {
  const uris = Object.entries(versions)
    .filter(([, version]) => !isDrawnStampVersion(version))
    .map(([code, version]) => fullStampUri(code, version, { size: ONE_STAMP, dark: false, inkColor: INK }));
  if (uris.length) prefetchToDisk(uris).catch(() => {});
}

function SlamStamp({ park, size, left, top, rotation, delay, reduceMotion }: {
  park: StampedData['parks'][number]; size: number; left: number; top: number; rotation: number;
  delay: number; reduceMotion: boolean;
}) {
  const slam = useRef(new Animated.Value(0)).current;
  const ink = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      Animated.timing(slam, { toValue: 2, duration: 250, delay, useNativeDriver: true }).start();
      return;
    }
    const t = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), delay + 270);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(slam, { toValue: 1, duration: 275, delay, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(slam, { toValue: 2, duration: 225, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.timing(ink, { toValue: 1, duration: 600, delay: delay + 200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    return () => clearTimeout(t);
  }, [slam, ink, delay, reduceMotion]);

  const scale = reduceMotion ? 1 : slam.interpolate({ inputRange: [0, 1, 2], outputRange: [1.9, 0.94, 1] });
  const rotate = reduceMotion ? `${rotation}deg`
    : slam.interpolate({ inputRange: [0, 1, 2], outputRange: [`${rotation - 10}deg`, `${rotation}deg`, `${rotation}deg`] });
  return (
    <View style={{ position: 'absolute', left, top, width: size, height: size }}>
      <Animated.View
        style={{
          width: size, height: size, opacity: slam.interpolate({ inputRange: [0, 0.6, 2], outputRange: [0, 1, 0.92] }),
          transform: [{ scale }, { rotate }],
        }}
      >
        <ParkStamp
          parkCode={park.park_code} name={park.name} states={park.states}
          colorIdx={stampSeed(park.park_code)} size={size} rotated={false}
          inkColor={INK} idSuffix="moment" drawnFallback
        />
      </Animated.View>
      {!reduceMotion && (
        <Animated.View
          pointerEvents="none"
          style={[styles.inkRing, {
            borderRadius: size,
            opacity: ink.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.8, 0] }),
            transform: [{ scale: ink.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }],
          }]}
        />
      )}
    </View>
  );
}

function Tick({ state, delay, reduceMotion }: { state: 'done' | 'new' | 'todo'; delay: number; reduceMotion: boolean }) {
  const pop = useRef(new Animated.Value(state === 'new' ? 0 : 1)).current;
  useEffect(() => {
    if (state !== 'new') return;
    Animated.sequence([
      Animated.timing(pop, { toValue: 0.6, duration: reduceMotion ? 1 : 240, delay, useNativeDriver: true }),
      Animated.timing(pop, { toValue: 1, duration: reduceMotion ? 200 : 160, useNativeDriver: true }),
    ]).start();
  }, [pop, state, delay, reduceMotion]);
  const bg = state === 'done' ? GREEN : state === 'new' ? AMBER : 'rgba(255,251,241,0.12)';
  return (
    <Animated.View
      style={[styles.tick, { backgroundColor: bg }, state === 'new' && {
        opacity: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
        transform: [{ scaleY: reduceMotion ? 1 : pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.2, 1.5, 1] }) }],
      }]}
    />
  );
}

function FadeUp({ delay, children, style }: { delay: number; children: React.ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 400, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function StampedMoment({ data, reduceMotion, onDone, onBadge, onRank }: {
  data: StampedData;
  reduceMotion: boolean;
  onDone: () => void;
  onBadge: () => void;
  /** Ranks the park in your favorites. */
  onRank: (parkCode: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pageW = Math.min(width - 44, 420);
  const shown = data.parks.slice(0, MAX_STAMPS);
  const one = data.parks.length === 1;
  const lastDelay = 350 + (shown.length - 1) * 160;
  const after = lastDelay + 350;

  // The date types itself out under a single stamp.
  const full = one ? typedDate(data.date) : '';
  const [typed, setTyped] = useState(reduceMotion ? full : '');
  useEffect(() => {
    if (!full || reduceMotion) return;
    let i = 0;
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      iv = setInterval(() => {
        i += 1;
        setTyped(full.slice(0, i));
        if (i >= full.length && iv) clearInterval(iv);
      }, 35);
    }, 850);
    return () => { clearTimeout(start); if (iv) clearInterval(iv); };
  }, [full, reduceMotion]);

  const fade = useRef(new Animated.Value(0)).current;
  const page = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.timing(page, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }),
    ]).start();
  }, [fade, page]);

  const layout = useMemo(() => {
    if (one) return [{ size: ONE_STAMP, left: (pageW - ONE_STAMP) / 2, top: 46, rot: -6 }];
    const size = 104;
    const step = (pageW - 40 - size) / 2;
    return shown.map((_, i) => ({
      size, left: 20 + (i % 3) * step, top: 40 + Math.floor(i / 3) * 96 + (i % 2) * 10, rot: ((i * 23) % 17) - 8,
    }));
  }, [one, pageW, shown]);

  const ticks = Array.from({ length: data.npTotal }, (_, i) => {
    const before = data.npVisited - data.newNp;
    const state: 'done' | 'new' | 'todo' = i < before ? 'done' : i < data.npVisited ? 'new' : 'todo';
    return { state, delay: after + 400 + Math.max(0, i - before) * 80 };
  });
  const npName = (p: StampedData['parks'][number]) => p.name;
  const title = one ? npName(data.parks[0]) : `${data.parks.length} parks stamped`;
  const badge = data.badges[0];

  const share = () => {
    // The link's preview shows ParkQuest's name and art, so the words don't have to.
    const what = one ? data.parks[0].name : `${data.parks.length} parks`;
    const msg = `I just stamped ${what} in my park passport. ${data.npVisited} of ${data.npTotal} National Parks so far. Start your own: ${INSTALL_URL}`;
    Share.share({ message: msg }).catch(() => {});
  };

  // VoiceOver starts on the title once it has faded in.
  const titleRef = useRef<TextRef>(null);
  useFocusOnMount(titleRef, after + 250);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,8,6,0.82)' }]} />
      <View style={[styles.column, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 12 }]}>
        {/* The passport page reads as one picture; its print is decoration. */}
        <Animated.View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Passport page with the ${shown.map(p => p.name).join(', ')} ${shown.length > 1 ? 'stamps' : 'stamp'}`}
          style={[styles.page, { width: pageW }, {
            opacity: page,
            transform: [{ translateY: page.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
          }]}
        >
          <LinearGradient colors={['#FBF4E2', '#EADDBF']} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
          {Array.from({ length: Math.floor(PAGE_H / 22) }, (_, i) => (
            <View key={i} style={[styles.rule, { top: 34 + i * 22 }]} />
          ))}
          <View style={styles.pageHead}>
            <Text style={styles.mono}>VISAS · ENTRIES</Text>
            <Text style={styles.mono}>PAGE {Math.max(1, data.npVisited)}</Text>
          </View>
          <Svg width={pageW} height={2} style={{ position: 'absolute', top: 33 }}>
            <Line x1={0} y1={1} x2={pageW} y2={1} stroke="rgba(120,90,50,0.35)" strokeWidth={1} strokeDasharray="4 3" />
          </Svg>
          {shown.map((p, i) => (
            <SlamStamp
              key={p.park_code} park={p} size={layout[i].size} left={layout[i].left} top={layout[i].top}
              rotation={layout[i].rot} delay={350 + i * 160} reduceMotion={reduceMotion}
            />
          ))}
          {one && !!full && <Text style={styles.typed}>{typed}</Text>}
          <View style={styles.pageFoot}>
            <Text style={[styles.mono, { opacity: 0.85 }]}>PARKQUEST · USA</Text>
            <Text style={[styles.mono, { opacity: 0.85 }]}>NO. {String(Math.max(1, data.npVisited)).padStart(4, '0')}</Text>
          </View>
        </Animated.View>

        <FadeUp delay={after} style={{ alignItems: 'center', marginTop: 20 }}>
          <Text style={styles.kicker} accessible={false}>Stamped</Text>
          <Text ref={titleRef} style={styles.title} numberOfLines={2} accessibilityRole="header" accessibilityLabel={one ? `Stamped ${title}` : title}>{title}</Text>
        </FadeUp>

        <FadeUp delay={after + 200} style={{ width: pageW, marginTop: 16 }}>
          <View style={styles.countRow}>
            <Text style={styles.countText}>
              <Text style={styles.countNum}>{data.npVisited}</Text> of {data.npTotal} National Parks
            </Text>
            <Text style={styles.countText}>{Math.max(0, data.npTotal - data.npVisited)} to go</Text>
          </View>
          <View style={styles.ticks}>
            {ticks.map((t, i) => <Tick key={i} state={t.state} delay={t.delay} reduceMotion={reduceMotion} />)}
          </View>
        </FadeUp>

        {data.waiting && (
          <FadeUp delay={after + 800} style={{ width: pageW, marginTop: 18 }}>
            <Text style={[styles.countText, { opacity: 0.85 }]}>
              No signal here, so it’s saved on your phone. It posts on its own once you have service.
            </Text>
          </FadeUp>
        )}

        {badge && (
          <FadeUp delay={after + 800} style={{ width: pageW, marginTop: 18 }}>
            <TouchableOpacity accessibilityRole="button" style={styles.badgeRow} onPress={onBadge} activeOpacity={0.8}>
              <BadgePatch emoji={badge.emoji} tier={badge.tier} size={46} earned design={badge} />
              <View style={{ flex: 1 }}>
                <Text style={styles.badgeKicker}>{data.badges.length > 1 ? `${data.badges.length} new badges` : 'New badge'}</Text>
                <Text style={styles.badgeName} numberOfLines={1}>{badge.name}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="rgba(242,235,219,0.7)" />
            </TouchableOpacity>
          </FadeUp>
        )}

        {/* An offer, never a step: a new badge or no signal takes its place. */}
        {one && !badge && !data.waiting && (
          <FadeUp delay={after + 800} style={{ width: pageW, marginTop: 18 }}>
            <TouchableOpacity accessibilityRole="button" style={[styles.badgeRow, styles.rankRow]} onPress={() => onRank(data.parks[0].park_code)} activeOpacity={0.8}>
              <Text style={[styles.badgeName, { flex: 1 }]}>Rank it in your favorite parks</Text>
              <Ionicons name="chevron-forward" size={18} color="rgba(242,235,219,0.7)" />
            </TouchableOpacity>
          </FadeUp>
        )}

        <View style={{ flex: 1 }} />

        <FadeUp delay={after + 400} style={[styles.buttons, { width: pageW }]}>
          <TouchableOpacity accessibilityRole="button" style={styles.shareBtn} onPress={share} activeOpacity={0.8}>
            <Ionicons name="share-outline" size={19} color={CREAM} />
            <Text style={styles.shareText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Share</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.doneBtn} onPress={onDone} activeOpacity={0.85}>
            <Text style={styles.doneText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Done</Text>
          </TouchableOpacity>
        </FadeUp>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, alignItems: 'center', paddingHorizontal: 22 },
  page: {
    height: PAGE_H, borderRadius: 20, overflow: 'hidden', backgroundColor: '#F3EAD3',
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 30 },
  },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(120,100,60,0.05)' },
  pageHead: {
    height: 34, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  pageFoot: {
    position: 'absolute', left: 16, right: 16, bottom: 14,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  mono: { fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: 'rgba(110,80,40,0.7)' },
  typed: {
    position: 'absolute', left: 0, right: 0, bottom: 62, textAlign: 'center',
    fontFamily: MONO, fontSize: 13, letterSpacing: 2.2, color: INK, transform: [{ rotate: '-2deg' }],
  },
  inkRing: {
    position: 'absolute', top: '-14%', left: '-14%', right: '-14%', bottom: '-14%',
    borderWidth: 2, borderColor: 'rgba(142,43,43,0.35)',
  },
  kicker: { fontSize: 15, fontWeight: '600', color: MUTED },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: CREAM, marginTop: 2, textAlign: 'center' },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  countText: { fontSize: 13.5, color: MUTED },
  countNum: { fontSize: 15, fontWeight: '700', color: CREAM },
  ticks: { flexDirection: 'row', gap: 1.5, height: 12, marginTop: 8 },
  tick: { flex: 1, borderRadius: 1 },
  badgeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, paddingLeft: 10, paddingRight: 14, borderRadius: 18,
    backgroundColor: 'rgba(255,251,241,0.08)', borderWidth: 0.5, borderColor: 'rgba(255,251,241,0.16)',
  },
  rankRow: { paddingLeft: 16, paddingVertical: 14 },
  badgeKicker: { fontSize: 12.5, fontWeight: '700', color: AMBER },
  badgeName: { fontSize: 15, fontWeight: '800', color: CREAM },
  buttons: { flexDirection: 'row', gap: 10 },
  shareBtn: {
    flex: 1, minHeight: 52, paddingVertical: 6, borderRadius: 26, flexDirection: 'row', gap: 7,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,251,241,0.1)', borderWidth: 0.5, borderColor: 'rgba(255,251,241,0.2)',
  },
  shareText: { fontSize: 16, fontWeight: '700', color: CREAM },
  doneBtn: { flex: 1.4, minHeight: 52, paddingVertical: 6, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: CREAM },
  doneText: { fontSize: 16, fontWeight: '800', color: '#12110E' },
});
