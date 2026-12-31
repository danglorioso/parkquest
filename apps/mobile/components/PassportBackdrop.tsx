import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { YOU_COLUMN, YOU_LEFT_W, YOU_SPLIT_PAD, useYouSplit } from '@/lib/responsive';
import {
  ActivityIndicator, Animated, Dimensions, Easing, Platform, ScrollView, StyleSheet,
  TouchableOpacity, View, useColorScheme, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '@/components/Text';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Line } from 'react-native-svg';
import { useContentWidth, useTabBarSpace } from '@/lib/tabBar';
import { runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { HolographicShine } from '@/components/HolographicShine';
import { EmblemMark, PASSPORT_CARD_RADIUS, PASSPORT_COVER, PASSPORT_LINES, PassportBand, PassportEmblem, PassportFace, passportSeal, type PassportFaceStat, type PassportStatsRect } from '@/components/PassportFace';
import { Avatar } from '@/components/Avatar';
import { TeamStar } from '@/components/AdminStar';
import { GlassButton } from '@/components/GlassButton';
import { PassportStamps, type PassportStampItem } from '@/components/PassportStamps';
import { stampsFromVisits, type YouStamp } from '@/components/YouTabs';
import { fmtDate } from '@/lib/dates';
import { YourStats, shortPark } from '@/components/YourStats';
import { PassportWatermark } from '@/components/PassportWatermark';
import { getStatsRanks, type ParkDetail } from '@/lib/api';
import { STATIC as C } from '@/lib/palette';
import { NATIONAL_PARK_COUNT } from '@parkquest/types';
import type { StatsRanks } from '@parkquest/types';
import { statLabel } from '@/lib/a11y';

// The full passport — cover + Your stats (components/YourStats.tsx; Dan,
// Dec 11: where the stamp and badge grids were before the v2.1 redesign, now
// that both sit on You) — and the ONLY place the passport cover (pattern + PassportFace) is
// rendered at all. It lives permanently behind the profile screen's own
// content (app/(tabs)/profile/index.tsx), mounted once and never torn down
// or resized. The profile screen does not draw a passport card of its own:
// its "card" is a transparent, rounded hole cut out of the page, through
// which this layer's cover shows — so what you see in the card at rest and
// what you see on the open passport are literally the same pixels, not two
// copies kept in sync. The cover's card block (`st.cardBlock`) is
// positioned at exactly that hole's rect, and the whole layer tracks the
// profile's scroll offset (`shiftY`) while closed so the hole and the
// block never drift apart.
//
// "Opening" is the profile screen's own job: it scales its foreground
// (the hole's frame and everything around it) up and off past the screen
// edges, so the hole simply grows — uncovering more of this unchanging
// layer, the pattern continuing outward from what the card already
// showed, rather than this layer animating itself into existence. Every
// earlier attempt at animating THIS layer's own bounds, or at keeping a
// second card-sized copy of the cover visually in sync with this one,
// visibly glitched (pattern stretch, stat grid jumps, a duplicate avatar
// bleeding through the top bar's blur). Nothing here ever needs to animate
// its own frame, and nothing else ever draws the cover.
//
// ── The scroll-collapse header, take two ──────────────────────────────────
// The first version tried to make ONE set of elements (avatar, bio, the
// 2×2 stat grid) physically reflow into a compact header as the user
// scrolled — animating height, padding and font size on the JS thread
// (React Native's `Animated` can't run layout-affecting properties on the
// native thread at all), triggered by a hand-rolled scroll-position state
// machine. Every layer of that turned out fragile: the JS-thread animation
// was inherently janky under any load, and the state machine had a real
// bug (a native-driven scroll handler that got silently re-registered
// mid-session) that left it stuck or flashing.
//
// This version doesn't reflow anything. The cover is ORDINARY scrolling
// content — it has no pin, no collapsing height, nothing tracks scroll
// position at all for its own layout. It simply scrolls away like anything
// else when the user scrolls down. A completely separate, always-mounted
// CompactBar overlay sits fixed at the top of the screen, invisible until
// the cover has scrolled substantially out of view, then crossfades in —
// driven by ONE Animated.Value, ONE property (opacity), fully native-
// driven, with no layout properties involved anywhere. There is no shared
// animation between "expanded" and "collapsed" states to keep in sync;
// they're two independent, statically-laid-out views that happen to
// crossfade. That's what makes this version actually smooth: the native
// thread owns the entire transition once it starts, and the JS thread's
// only job is a cheap threshold comparison on each scroll event.

const GOLD        = '#F0C550';
// PassportFace's name and label colors.
const CREAM       = '#FFFCF2';
const CREAM_SOFT  = '#CDC4B1';

// The passport fills the screen like any page (Dan, Dec 4: the iPad column
// looked strangely narrow). SCREEN_W is the width its stats are laid out in: the screen on phones, a centered 600pt column on iPad
// (YOU_COLUMN). The pattern covers the screen's long side, and SCREEN_H its
// height, so a rotated iPad is still covered. The card and its seal follow
// the live width (useContentWidth), so rotating re-centers them.
const WINDOW = Dimensions.get('window');
const SCREEN_W = Math.min(WINDOW.width, YOU_COLUMN);
const SCREEN_H = Math.max(WINDOW.width, WINDOW.height);
// Phones keep the screen width, so the pattern draws exactly as before.
const PATTERN_W = Platform.OS === 'ios' && Platform.isPad ? SCREEN_H : WINDOW.width;

// Geometry of the cover's card block — shared with the profile screen,
// which cuts its hole to exactly this rect. Keep these the single source of
// truth for both sides.
/** Horizontal inset of the card block (and hole) from the screen edges on phones. */
export const PASSPORT_CARD_INSET = 20;
/** Corner radius of the hole the profile screen cuts (PassportFace's, shared with every passport card). */
export { PASSPORT_CARD_RADIUS };
/** Rendered width of the card block (and hole): the screen less the insets, 560pt at most. */
export const PASSPORT_CARD_W = Math.min(WINDOW.width - PASSPORT_CARD_INSET * 2, 560);
/** Where the card (and the hole) starts across a screen this wide: centered. */
export const passportCardLeft = (screenW: number) => (screenW - PASSPORT_CARD_W) / 2;
/**
 * The closed card's width and left edge at the You page's current width:
 * centered, or the left column on a wide iPad (useYouSplit). The profile
 * screen's hole and this cover both read it, so they always line up.
 */
export function usePassportCardRect() {
  const winW = useContentWidth();
  const split = useYouSplit();
  return split
    ? { w: YOU_LEFT_W, left: YOU_SPLIT_PAD }
    : { w: PASSPORT_CARD_W, left: passportCardLeft(winW) };
}
// Gap between the card block's bottom and the binding, where the page starts.
const CARD_GAP_BELOW = 26;
// The stitches' height above the page's top edge, on the green.
const STITCH_GAP = 12;

// ── The page ── Your stats is a page of the book, bound along the stitches
// under the card (Dan, Dec 26: the open passport used to be a screen of the
// card's own numbers again, and the stats under it were easy to miss). As the
// cover grows to the screen's edges the page swings down from behind it and
// lands over the bottom half, so the stats are there without scrolling.
// The You page runs the clock (pageProgress): 0 folded away edge-on behind the
// cover, 1 lying flat. Transform and opacity only, on the native driver.
/** The page's timings, in ms: it starts falling `delay` after the tap. */
export const PASSPORT_PAGE = { delay: 200, fall: 290, bounce: 80, foldUp: 220 } as const;
const PAGE_SETTLED_MS = PASSPORT_PAGE.delay + PASSPORT_PAGE.fall + PASSPORT_PAGE.bounce * 2 + 60;
const PAGE_PERSPECTIVE = 1100;
// The page is never shorter than this while it swings (a very tall card).
const PAGE_MIN_H = 160;
// How much of the page should show above the tab bar: its heading and totals.
const PAGE_ROOM = 140;
const PAGE_TOTALS = ['days', 'visits', 'states'] as const;

// Fixed pattern geometry — never changes, so the pattern never stretches.
// Tall enough to cover the hero at its resting height on any device
// (hole top + a bio-heavy card + gap), with overflow clipping absorbing the
// rest; the pattern tiles horizontally, so a taller size just shows more of
// it, not a rescaled version.
const PATTERN_H = Math.round(SCREEN_H * 0.85);

// The seal and line work are the design's (see PASSPORT_LINES and
// passportSeal); the tilt shimmer runs on the same lines, as before.

const H_PAD = 16;
// The cover emblem: ring diameter, and the whole lockup's height with
// PARKQUEST under it (6 gap + ~13 text).
const EMBLEM_RING = 40;
const EMBLEM_H = EMBLEM_RING + 19;
// The emblem watermark on the open passport's page.
const PAGE_MARK = Math.min(320, Math.round(SCREEN_W * 0.78));

export interface PassportBackdropProps {
  /** Gates pointer events only — while closed, the profile screen's own
      foreground owns every touch (its hole has a tap target that opens the
      passport); once open, touches fall through the by-then-cleared
      foreground to this layer. Never affects what's rendered. */
  active: boolean;
  onRequestClose: () => void;
  /** Screen-absolute Y of the top of the hole the profile screen cuts (at
      scroll offset 0). The cover's card block is positioned at exactly this
      Y (plus PASSPORT_CARD_INSET from the left, PASSPORT_CARD_W wide). */
  holeTop: number;
  /** translateY applied to this whole layer — the profile screen drives it
      to -scrollY while closed so the block stays glued to the hole as the
      profile scrolls, and to 0 once open. */
  shiftY: Animated.AnimatedNode;
  /** Reports the card block's rendered height so the profile screen can
      size its hole to match. */
  onCardHeight: (h: number) => void;
  /** The profile screen's open value (0 closed, 1 open, native-driven): the
      stamps come up with it as the MRZ slides down to make room. */
  openProgress: Animated.Value;
  /** One of the cover's stamps was tapped: the You page opens its popup. */
  onOpenStamp: (stamp: YouStamp) => void;
  /** The stats page's swing (0 folded behind the cover, 1 flat), native-driven
      by the profile screen; it goes a little back up as the page bounces. */
  pageProgress: Animated.Value;
  /** With Reduce Motion the page fades in flat instead of swinging. */
  reduceMotion: boolean;
  /** Reports the cover's 2×2 stat grid rect (relative to the card block =
      the hole) so the profile screen can float its own tap targets over the
      stats while the passport is closed — its hole tap target otherwise
      swallows every touch on the card (see PASSPORT_STAT_LINKS). The cover
      never collapses now, so unlike before this fires whenever the grid's
      own layout genuinely changes (e.g. bio length) — there's no
      "collapsed" variant of it to filter out. */
  onStatsLayout?: (rect: PassportStatsRect) => void;
  /** Same idea, for the avatar — see PassportFace's own onAvatarLayout. */
  onAvatarLayout?: (rect: PassportStatsRect) => void;
  getToken: () => Promise<string | null>;
  rawVisits: any[];
  profile: {
    avatarUrl: string | null;
    name: string | null;
    username: string;
    joinDate: string | null;
    bio: string | null;
  };
  stats: {
    parksVisited: number;
    parksTotal: number;
    areasVisited: number;
    badgesEarned: number;
    friendCount: number;
  };
  /** Per-fetch flags from the profile screen — stats show "–" (not 0)
      until their own data has actually arrived. */
  // The park numbers in stats are known (the screen counts them from the
  // visits and parks list, or has /api/badges' own); the badge count is
  // badgesLoaded.
  parksLoaded: boolean;
  // Every park, loaded by the screen (saved copy first, then fresh).
  allParks: ParkDetail[];
  parksListLoaded: boolean;
  badgesLoaded: boolean;
  friendsLoaded: boolean;
  mrzLine1: string;
  mrzLine2: string;
}

/** Where each stat leads, shared by the expanded grid and the compact bar's
    row (in the same NP VISITED / NPS AREAS / BADGES / FRIENDS order). NP
    VISITED and NPS AREAS both go to Visits (formerly "Journal") — the two
    counts are really two views of the same visit log. null would mean
    inert — on the closed card the tap falls through to the hole and opens
    the passport instead — but every stat here links somewhere now.
    Shared with the profile screen so the closed card's own floating tap
    targets land on the same places. */
// The card's three stats, in order: National Parks, Park Areas, Badges.
export const PASSPORT_STAT_LINKS: readonly (string | null)[] = [
  '/profile/journal', '/profile/journal', '/profile/badges', '/profile/friends',
];

/** The compact bar's own stat row — independent from PassportFace's grid,
    not a collapsed version of it. Plain, static layout; nothing here
    animates except the bar's own opacity (handled by its parent). Plain
    words over gold numbers, with hairlines between, like Your stats' strip
    (Dan, Dec 11), in place of tracked caps under the numbers. */
function CompactStats({ stats, parksLoaded, badgesLoaded, friendsLoaded, onPress }: {
  stats: PassportBackdropProps['stats'];
  parksLoaded: boolean;
  badgesLoaded: boolean;
  friendsLoaded: boolean;
  onPress: (href: string) => void;
}) {
  const items: { label: string; value: string; of?: string; href: string | null }[] = [
    { label: 'National Parks', value: parksLoaded ? String(stats.parksVisited) : '–', of: parksLoaded ? String(stats.parksTotal || NATIONAL_PARK_COUNT) : undefined, href: PASSPORT_STAT_LINKS[0] },
    { label: 'Park Areas', value: parksLoaded ? String(stats.areasVisited) : '–', href: PASSPORT_STAT_LINKS[1] },
    { label: 'Badges', value: badgesLoaded ? String(stats.badgesEarned) : '–', href: PASSPORT_STAT_LINKS[2] },
    { label: stats.friendCount === 1 ? 'Friend' : 'Friends', value: friendsLoaded ? String(stats.friendCount) : '–', href: PASSPORT_STAT_LINKS[3] },
  ];
  return (
    <View style={st.compactStatsRow}>
      {items.map((it, i) => {
        const body = (
          <View style={st.compactStat}>
            <Text style={st.compactStatLabel} numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit minimumFontScale={0.8}>{it.label}</Text>
            <View style={st.compactValueRow}>
              <Text style={st.compactStatValue} numberOfLines={1} maxFontSizeMultiplier={1.3}>{it.value}</Text>
              {it.of ? <Text style={[st.compactStatOf, st.compactStatSlash]} maxFontSizeMultiplier={1.3}>/</Text> : null}
              {it.of ? <Text style={st.compactStatOf} maxFontSizeMultiplier={1.3}>{it.of}</Text> : null}
            </View>
          </View>
        );
        const cell = [st.compactStatTap, i > 0 && st.compactStatSep];
        return it.href ? (
          <TouchableOpacity key={it.label} style={cell} onPress={() => onPress(it.href!)} hitSlop={4} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={statLabel(it.label, it.value, it.of)}>
            {body}
          </TouchableOpacity>
        ) : <View key={it.label} style={cell} accessible accessibilityLabel={statLabel(it.label, it.value, it.of)}>{body}</View>;
      })}
    </View>
  );
}

export function PassportBackdrop({
  active, onRequestClose, holeTop, shiftY, onCardHeight, openProgress, onOpenStamp, pageProgress, reduceMotion, onStatsLayout, onAvatarLayout,
  getToken, rawVisits, profile, stats, parksLoaded, allParks, parksListLoaded, badgesLoaded, friendsLoaded, mrzLine1, mrzLine2,
}: PassportBackdropProps) {
  const insets = useSafeAreaInsets();
  // The live width: the card re-centers when an iPad rotates.
  const winW = useContentWidth();
  const card = usePassportCardRect();
  const router = useRouter();
  const tabBarSpace = useTabBarSpace();
  const isDark = useColorScheme() === 'dark';
  const winH = useWindowDimensions().height;

  const parksLoading = !parksListLoaded;
  const [ranks, setRanks] = useState<StatsRanks | null>(null);
  const [cardH, setCardH] = useState(0);
  const [compactH, setCompactH] = useState(0);
  // The cover's gold stamps, your first and latest (Dan, Dec 26: as on the
  // share image). Only on the open passport: they take the MRZ's place on the
  // card, and the MRZ moves down by their height, so it still ends the cover.
  const [mrzH, setMrzH] = useState(0);
  const [stampsH, setStampsH] = useState(0);
  const coverStamps = useMemo<PassportStampItem[]>(() => {
    const all = stampsFromVisits(rawVisits).sort((a, b) => a.visited_date.localeCompare(b.visited_date));
    const item = (label: string, stamp: YouStamp): PassportStampItem => {
      const visit = rawVisits.find((v: any) => v.park_code === stamp.park_code && v.visited_date === stamp.visited_date);
      return { label, stamp, park: shortPark(stamp.name), // Short months ("Oct 18, 2026"), to fit beside the stamp.
        date: fmtDate(stamp.visited_date, visit?.visited_date_precision ?? 'day').replace(/^([A-Z][a-z]{2})[a-z]+/, '$1') };
    };
    return [
      ...(all.length ? [item('First stamp', all[0])] : []),
      ...(all.length > 1 ? [item('Latest stamp', all[all.length - 1])] : []),
    ];
  }, [rawVisits]);
  // On a wide iPad the closed card is the left column. As the passport opens,
  // everything on the cover but its band slides to the middle with it, over the centered
  // stats (Dan, Dec 26). Zero elsewhere: the card is already centered.
  const coverSlide = Math.max(0, (winW - card.w) / 2 - card.left);
  const coverSlideStyle = useMemo(() => ({
    transform: [{ translateX: openProgress.interpolate({ inputRange: [0, 1], outputRange: [0, coverSlide], extrapolate: 'clamp' }) }],
  }), [openProgress, coverSlide]);
  const stampsFull = coverStamps.length ? stampsH : 0;
  // Short of room (a small iPhone, or large text): the stamps take the MRZ's
  // place instead of pushing it down, and the page starts at its heading, so
  // your stats still show above the tab bar.
  const tight = winH - tabBarSpace - (holeTop + cardH + stampsFull + CARD_GAP_BELOW) < PAGE_ROOM;
  const mrzGoes = tight && stampsFull > 0;
  const stampsRoom = mrzGoes ? stampsFull - mrzH : stampsFull;
  const mrzStyle = useMemo(() => (mrzGoes
    ? { opacity: openProgress.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' }) }
    : { opacity: 1, transform: [{ translateY: openProgress.interpolate({ inputRange: [0, 1], outputRange: [0, stampsRoom], extrapolate: 'clamp' }) }] }
  ), [openProgress, stampsRoom, mrzGoes]);
  const stampsOpacity = useMemo(() => openProgress.interpolate({ inputRange: [0.45, 1], outputRange: [0, 1], extrapolate: 'clamp' }), [openProgress]);
  // Whether the page has landed. Until then it's cut to the part on screen,
  // so what swings is one leaf with a bottom edge, not the whole long list.
  const [pageFlat, setPageFlat] = useState(false);
  const pageSwing = useMemo(() => ({
    opacity: pageProgress.interpolate({ inputRange: [0, 0.02], outputRange: [0, 1], extrapolate: 'clamp' }),
    transformOrigin: 'top',
    transform: [
      { perspective: PAGE_PERSPECTIVE },
      // Negative: the free edge points away behind the cover, then comes down.
      { rotateX: pageProgress.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) },
    ],
  }), [pageProgress]);
  // In the cover's shadow until it's flat.
  const pageShade = useMemo(() => pageProgress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0], extrapolate: 'clamp' }), [pageProgress]);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // Ranks on every open, so they're current; the stats don't wait for them.
  useEffect(() => {
    if (!active) return;
    (async () => {
      const tok = await getTokenRef.current();
      if (tok) getStatsRanks(tok).then(setRanks).catch(() => {});
    })();
  }, [active]);

  // ── Cover geometry ── The hero starts at -insets.top (screen-absolute 0
  // is insets.top into it), so the card block's local top is
  // holeTop + insets.top — a plain spacer view achieves that offset; no
  // absolute positioning needed since the cover is ordinary flow content
  // now. The hero's own height is never set explicitly — it's just
  // whatever its children (the spacer + card block + gap) add up to.
  const blockTopRest = holeTop + insets.top;
  // Where the page is bound, in the hero's own space (screen y + insets.top).
  const pageTop = blockTopRest + cardH + stampsRoom + CARD_GAP_BELOW;
  // The green fills the screen behind the page, so the pattern carries on
  // under it while it falls; the page then covers the lower part.
  const heroH = Math.max(insets.top + winH, pageTop);
  const pageOnScreenH = Math.max(PAGE_MIN_H, winH - (pageTop - insets.top));

  const scrollRef = useRef<ScrollView>(null);
  // Native-driven mirror of scroll position — exists for exactly one
  // reason: overscrollCompensation below, a UI-thread-only transform that
  // cancels the ScrollView's own rubber-band shift on the way up. A JS-side
  // reaction (however small the threshold) always lags the touch by at
  // least one round trip, which is what made the avatar/text visibly
  // slide down and then snap back once a JS check finally caught up and
  // closed things. This has no such lag: both the native overscroll shift
  // and this counter-shift are driven off the same value in the same
  // native commit, so content just doesn't appear to move, full stop.
  const scrollYNative = useRef(new Animated.Value(0)).current;
  // 1 while a pull-down close runs (see closeFromPull): then the counter-
  // shift cancels the scroll both ways, not just past the top, so wherever
  // the finger takes the list after the close starts, the passport doesn't
  // move (Dan, Dec 11: it slid up and back down on the way into the hole).
  const closeLock = useRef(new Animated.Value(0)).current;
  const overscrollCompensation = useMemo(() => Animated.add(
    scrollYNative.interpolate({ inputRange: [-1000, 0], outputRange: [-1000, 0], extrapolateRight: 'clamp' }),
    Animated.multiply(
      scrollYNative.interpolate({ inputRange: [0, 1000], outputRange: [0, 1000], extrapolateLeft: 'clamp' }),
      closeLock,
    ),
  ), [scrollYNative, closeLock]);

  // ── Compact bar crossfade ── A single native-driven opacity value, shown
  // once the cover has scrolled substantially out of view and hidden again
  // once scrolled back near the top. Two thresholds with a gap between them
  // (not one) so ordinary finger wobble near a single crossing point can't
  // retrigger it back and forth. `compactVisible` (plain React state, not
  // animated) gates pointerEvents — shown the instant the fade-in starts,
  // but only hidden once the fade-out has actually finished, so the bar's
  // tap targets never intercept a touch while invisible mid-fade, but also
  // never go dead half-visible.
  const compactAnim = useRef(new Animated.Value(0)).current;
  const compactShownRef = useRef(false);
  const [compactVisible, setCompactVisible] = useState(false);
  const thresholdsRef = useRef({ on: pageTop * 0.55, off: pageTop * 0.35 });
  thresholdsRef.current = { on: pageTop * 0.55, off: pageTop * 0.35 };

  const lastYRef = useRef(0);
  const onRequestCloseRef = useRef(onRequestClose);
  onRequestCloseRef.current = onRequestClose;
  // Every close goes through here: the list scrolls back to the top so the
  // cover (not whatever's scrolled to) is what's glued to the profile's
  // hole by the time the close animation lands.
  const requestClose = useCallback(() => {
    setClosing(true);
    // Back to one leaf to fold up, unless you've scrolled into it.
    if (lastYRef.current < 8) setPageFlat(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    onRequestCloseRef.current();
  }, []);

  // A pull-down close is different: the finger is still on the list. It
  // used to lock the ScrollView and scroll it home right then, which fought
  // the drag in progress and could move the passport on its way into the
  // hole. Now nothing touches the scroll until the finger lifts; closeLock
  // holds the passport still meanwhile, and the scroll goes home, unseen,
  // once the drag is over.
  const pullLockedRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;
  const closeFromPull = useCallback(() => {
    pullLockedRef.current = true;
    closeLock.setValue(1);
    setPageFlat(false);
    onRequestCloseRef.current();
  }, [closeLock]);
  // Back home and unlocked, once closed and the finger is up. The unlock
  // waits a beat so the scroll is home before the lock lets go.
  const releasePullLock = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setTimeout(() => { closeLock.setValue(0); pullLockedRef.current = false; }, 120);
  }, [closeLock]);

  // How far past the top a pull has to go before it dismisses — as small
  // as tolerable. This fires LIVE, mid-drag (inside the same scroll
  // listener that drives the compact bar below), not on release: waiting
  // for onScrollEndDrag meant the user had to pull however far AND let go
  // before anything happened, which both let the rubber-band overscroll
  // reveal the plain backdrop above the hero (the "white space") and never
  // read as "instant." There's still necessarily ONE scroll event's worth
  // of real overscroll travel before this can react and close things —
  // dismissing is a JS-side state change (this whole layer un-mounting
  // back to the profile screen), so there's no way to make that happen on
  // the same native frame as the touch with zero JS round-trip at all; a
  // small threshold plus the color-matched bleed behind the ScrollView
  // (below) is what keeps that unavoidable sliver from reading as a glitch.
  const DISMISS_PULL = 14;
  // PassportBackdrop stays mounted for the app's whole lifetime (see the
  // file-top comment) — closing never unmounts it, so a ref set once and
  // left set would stay set forever, silently eating every dismiss after
  // the first. Re-armed on every reopen instead of ever being reset by the
  // dismiss path itself, which only runs once per genuine pull.
  const dismissingRef = useRef(false);
  // Locks the ScrollView the instant a close is requested — see
  // requestClose below. Without this, a pull-to-dismiss that fires mid-drag
  // (live, not on release) left the user's finger still driving the native
  // pan: continuing to scroll right after the swipe-down could out-race the
  // scrollTo(0) reset below and park the ScrollView mid-content. Since this
  // layer never unmounts and the profile's hole just shows whatever's at
  // its scroll offset 0, a stuck nonzero offset meant the stats (not
  // the cover) showed through the hole back on the profile screen.
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (active) {
      dismissingRef.current = false; setClosing(false);
      pullLockedRef.current = false; closeLock.setValue(0);
    } else if (pullLockedRef.current) {
      // Still dragging: onScrollEndDrag releases it instead.
      if (!isDraggingRef.current) releasePullLock();
    } else {
      // Hard reset once fully closed (pointerEvents already none by then) —
      // a belt-and-suspenders guarantee independent of whatever race did or
      // didn't happen during the close animation.
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [active, closeLock, releasePullLock]);
  // The whole list once the page has landed; one leaf again once closed.
  useEffect(() => {
    if (!active) { setPageFlat(false); return; }
    const t = setTimeout(() => setPageFlat(true), PAGE_SETTLED_MS);
    return () => clearTimeout(t);
  }, [active]);
  // Whether a touch is CURRENTLY driving the scroll — set true/false by
  // onScrollBeginDrag/onScrollEndDrag (below), which only fire for an
  // actual finger-driven drag, never for momentum deceleration once it's
  // lifted. Without this, flinging the list from deep in the stamps could
  // overshoot back up to y<0 purely on momentum/rubber-band with no
  // finger down at all, and that also used to dismiss the passport — the
  // dismiss should only ever fire while the user is still physically
  // pulling, not from physics carrying the list to the top on its own.
  const isDraggingRef = useRef(false);
  // The actual per-event reaction (compact bar crossfade, dismiss-on-pull)
  // — unchanged logic, just called from inside the Animated.event listener
  // below instead of being the onScroll handler directly. Reassigned into a
  // ref on every render (cheap; not a hook) rather than depended on by the
  // Animated.event itself, which is what keeps THAT stable — see its own
  // comment for why depending on anything that legitimately changes over
  // time (thresholds, requestClose) bit this component before.
  const onScrollReactRef = useRef((_y: number) => {});
  onScrollReactRef.current = (y: number) => {
    lastYRef.current = y;
    // Closing: the list's position doesn't mean anything until it's home.
    if (pullLockedRef.current) return;
    if (isDraggingRef.current && y < -DISMISS_PULL) {
      if (dismissingRef.current) return;
      dismissingRef.current = true;
      closeFromPull();
      return;
    }
    const { on, off } = thresholdsRef.current;
    if (!compactShownRef.current && y > on) {
      compactShownRef.current = true;
      setCompactVisible(true);
      Animated.timing(compactAnim, {
        toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();
    } else if (compactShownRef.current && y < off) {
      compactShownRef.current = false;
      Animated.timing(compactAnim, {
        toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start(({ finished }) => { if (finished) setCompactVisible(false); });
    }
  };
  // Created exactly once — deps are ONLY scrollYNative, a ref that never
  // changes identity for the life of this component. Do not add anything
  // else to this array: an earlier version depended on values derived from
  // measured layout (which legitimately change once, shortly after mount),
  // and recreating a useNativeDriver: true handler while the ScrollView
  // was already live re-registered it with the native side mid-session —
  // that was the actual cause of the collapsed-state flashing/stuck-open
  // bugs from earlier in this file's history, not anything about what the
  // handler computed.
  const handleScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollYNative } } }],
    { useNativeDriver: true, listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => onScrollReactRef.current(e.nativeEvent.contentOffset.y) },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [scrollYNative]);

  // Edge-swipe to close, like iOS's own interactive-pop gesture — this
  // screen isn't a real navigation route (it's a permanently-mounted
  // overlay, not pushed on the Stack), so there's no native swipe-back to
  // inherit; this reproduces the gesture by hand. Confined to a narrow
  // strip right at the left edge (below) rather than the whole screen, so
  // it never competes with ordinary drags on the stamps/cover — activation
  // itself also requires a clearly horizontal motion (activeOffsetX) and
  // bails out to whatever's underneath on a vertical one (failOffsetY), so
  // even a touch that starts in the strip but turns into a scroll doesn't
  // get eaten. requestClose isn't a worklet, so it's called via runOnJS.
  const edgeSwipe = Gesture.Pan()
    .activeOffsetX(15)
    .failOffsetY([-15, 15])
    .onEnd(e => {
      if (e.translationX > 60 || e.velocityX > 600) runOnJS(requestClose)();
    });

  const go = useCallback((path: string) => { requestClose(); router.push(path as never); }, [requestClose, router]);

  const faceStats: PassportFaceStat[] = [
    { label: 'National Parks', value: parksLoaded ? String(stats.parksVisited) : '–', of: String(stats.parksTotal || NATIONAL_PARK_COUNT) },
    { label: 'Park Areas', value: parksLoaded ? String(stats.areasVisited) : '–' },
    { label: 'Badges', value: badgesLoaded ? String(stats.badgesEarned) : '–' },
    // Friends on the face too, so your friends list is a tap from the top
    // of the You page (Dan, Dec 23).
    { label: stats.friendCount === 1 ? 'Friend' : 'Friends', value: friendsLoaded ? String(stats.friendCount) : '–' },
  ].map((item, i) => {
    const href = PASSPORT_STAT_LINKS[i];
    return href ? { ...item, onPress: () => go(href) } : item;
  });

  // The chevron: Your stats up under the compact bar.
  const scrollToStats = useCallback(() => {
    scrollRef.current?.scrollTo({ y: Math.max(0, pageTop - insets.top - compactH), animated: true });
  }, [pageTop, insets.top, compactH]);

  // The band's microprint, personal to the holder:
  // "DAN GLORIOSO ✦ HOLDER SINCE AUG 2014 ✦ FIRST STAMP ACADIA ✦ 16 OF 65 ✦"
  const microprint = useMemo(() => {
    const visited = rawVisits
      .filter((v: any) => !v.is_bucket_list && v.visited_date)
      .sort((a: any, b: any) => String(a.visited_date).localeCompare(String(b.visited_date)));
    const first = visited[0];
    const since = first
      ? new Date(`${String(first.visited_date).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      : profile.joinDate?.replace(/^(\w{3})\w*/, '$1') ?? null;
    const parts = [
      (profile.name || profile.username || 'Explorer').toUpperCase(),
      since ? `HOLDER SINCE ${since.toUpperCase()}` : null,
      first ? `FIRST STAMP ${String(first.park_name ?? first.park_code).toUpperCase()}` : null,
      `${stats.parksVisited} OF ${stats.parksTotal || NATIONAL_PARK_COUNT}`,
    ].filter(Boolean);
    // Four times: enough to cross a landscape iPad on the open passport.
    return `${parts.join(' ✦ ')} ✦ `.repeat(4);
  }, [rawVisits, profile.name, profile.username, profile.joinDate, stats.parksVisited, stats.parksTotal]);

  // Where the pattern starts fading out: its last 240pt, never above the
  // card's bottom.
  const patternFadeTop = Math.min(PATTERN_H, Math.max(PATTERN_H - 240, pageTop));

  // The seal sits large and faint, partly off the card's right edge, and
  // centered on the card's height. That's about 280pt; a constant rather than
  // the measured height, so the pattern isn't rebuilt when the card is laid out.
  const seal = useMemo(() => {
    const s = passportSeal(card.w, blockTopRest + 165);
    return { ...s, cx: card.left + coverSlide + s.cx };
  }, [blockTopRest, card.w, card.left, coverSlide]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFillObject, { transform: [{ translateY: shiftY }] }]}
      pointerEvents={active ? 'auto' : 'none'}
      // VoiceOver: closed, the profile screen's own targets over the hole
      // stand in for the card; open, the passport is the whole screen.
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      accessibilityViewIsModal={active}
      onAccessibilityEscape={active ? requestClose : undefined}
    >
      {/* Paper backdrop, with a strip of the hero's own color bled across
          its top — an overscroll bounce at the top reveals whatever's back
          here for the instant before handleScroll's live check (below)
          fires requestClose, and the plain cream/dark paper was that "white
          space" showing through above the dark cover for that instant.
          150px comfortably covers any pull the guard lets through. */}
      <View style={[StyleSheet.absoluteFillObject, st.paper]}>
        <View style={{ height: 150, backgroundColor: PASSPORT_COVER }} />
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        style={StyleSheet.absoluteFill}
        onScroll={handleScroll}
        onScrollBeginDrag={() => { isDraggingRef.current = true; }}
        onScrollEndDrag={() => {
          isDraggingRef.current = false;
          if (!pullLockedRef.current) return;
          // Finger up mid-close: home now (no bounce or momentum on the way),
          // and unlocked too if the close has already finished.
          if (activeRef.current) scrollRef.current?.scrollTo({ y: 0, animated: false });
          else releasePullLock();
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!closing}
      >
        {/* Cancels the ScrollView's own overscroll shift — see
            overscrollCompensation above. Wraps everything that scrolls, so
            the cover and the sheet move together as one unit exactly like
            before; only their combined response to a top-overscroll changes. */}
        <Animated.View style={{ transform: [{ translateY: overscrollCompensation }] }}>
        {/* Cover — ordinary scroll content, no pin, no collapsing height.
            It just scrolls away like anything else; the compact bar
            (below, outside this ScrollView) is what stays on screen. */}
        <View
          style={[st.hero, { marginTop: -insets.top, backgroundColor: PASSPORT_COVER, height: heroH }]}
        >
          {/* Drawn coverSlide further left, so the green still has its lines
              at the left edge once it has slid over. */}
          <Animated.View style={[{ minHeight: heroH }, coverSlideStyle]} pointerEvents="box-none">
          <View style={{ position: 'absolute', top: 0, left: -coverSlide, width: PATTERN_W, height: PATTERN_H }}>
            <HolographicShine
              staticSize={{ w: PATTERN_W, h: PATTERN_H }}
              seal={seal}
              edgeLockup={false}
              wavesAboveSeal
              {...PASSPORT_LINES}
            />
          </View>
          {/* The open page runs past the pattern's bottom: the line work
              fades into the plain cover there instead of stopping on a line.
              Below the card, so the closed card looks the same. */}
          <LinearGradient
            pointerEvents="none"
            colors={[`${PASSPORT_COVER}00`, PASSPORT_COVER]}
            style={{ position: 'absolute', left: -coverSlide, width: PATTERN_W + coverSlide, top: patternFadeTop, height: PATTERN_H + 2 - patternFadeTop }}
          />

          {/* The cover emblem, centered over the card in the space above
              it (the status bar's bottom to the hole's top). Hidden behind
              the You page's frame while closed; the zoom uncovers it. The
              hero's y runs insets.top below the screen's. */}
          <View
            pointerEvents="none"
            style={[st.emblemWrap, {
              top: insets.top + (insets.top + holeTop) / 2 - EMBLEM_H / 2,
              left: card.left, width: card.w,
            }]}
          >
            <PassportEmblem size={EMBLEM_RING} live={active} />
          </View>

          {/* Pushes the card block down to line up with the profile's hole
              — a plain spacer, not padding, so it can't interact with the
              pattern's own absolute positioning above. */}
          <View style={{ height: blockTopRest }} />

          <View
            style={[st.cardBlock, { width: card.w, marginLeft: card.left }]}
            onLayout={e => {
              const h = e.nativeEvent.layout.height;
              setCardH(h);
              onCardHeight(h);
            }}
          >
            <PassportFace
              avatarUrl={profile.avatarUrl}
              name={profile.name}
              username={profile.username || null}
              microprint={microprint}
              stats={faceStats}
              ticksFilled={parksLoaded ? stats.parksVisited : 0}
              ticksTotal={stats.parksTotal}
              mrzLine1={mrzLine1}
              mrzLine2={mrzLine2}
              onShare={() => go('/passport-share')}
              shareHidden={active}
              onStatsLayout={onStatsLayout}
              onAvatarLayout={onAvatarLayout}
              bandless
              mrzStyle={mrzStyle}
              onMrzHeight={setMrzH}
            />
          </View>

          {coverStamps.length > 0 && (
            <Animated.View
              pointerEvents={active ? 'box-none' : 'none'}
              style={{ position: 'absolute', top: blockTopRest + cardH - mrzH, left: card.left, width: card.w, opacity: stampsOpacity }}
              onLayout={e => setStampsH(e.nativeEvent.layout.height)}
            >
              <PassportStamps items={coverStamps} small={winH < 740 || winW < 390} onOpen={onOpenStamp} />
            </Animated.View>
          )}

          </Animated.View>

          {/* The band, the screen's width (Dan, Dec 11): the top edge of the
              book, not just of the card. At the card's own band's place and
              phase, so the closed card shows exactly the slice it always did. It
              runs edge to edge, so it doesn't slide with the rest. */}
          <View pointerEvents="none" style={[st.bandWrap, { top: blockTopRest }]}>
            <PassportBand microprint={microprint} textLeft={card.left - 150} />
          </View>

          {/* The binding's stitches, on the green just above
              the page: what it swings from. winW, not 100%: an absolute
              child's percentage resolves against a padded width. */}
          <Svg pointerEvents="none" width={winW} height={2} style={[st.stitches, { top: pageTop - STITCH_GAP }]}>
            <Line
              x1="0" y1="1" x2={winW} y2="1"
              stroke="rgba(232,226,204,0.3)"
              strokeWidth={1.2} strokeDasharray="6 5" strokeLinecap="round"
            />
          </Svg>
        </View>

        {/* The plain outer view keeps the 3D swing to itself: iOS sorts
            rotated siblings by depth, which would cut the page with the cover. */}
        <View collapsable={false} style={{ marginTop: pageTop - heroH }}>
        <Animated.View style={reduceMotion ? { opacity: pageProgress } : pageSwing}>
        <View
          style={[st.sheet, {
            // Always at least a screen tall so the page, not the raw
            // backdrop, is what's under short stats.
            ...(pageFlat ? { minHeight: SCREEN_H } : { height: pageOnScreenH }),
            paddingBottom: tabBarSpace + 24,
            // iPad: the stats are a centered column.
            paddingHorizontal: Math.max(0, (winW - SCREEN_W) / 2) + H_PAD,
          }]}
        >
          {/* The book (Dan, Dec 11): under the cover the passport lies open
              flat, so where the green meets the page is the binding, a
              fold's shadow and a row of stitches, and the page is security
              paper, faint wavy print with the emblem big behind it, as on a
              real passport's visa pages. */}
          <PassportWatermark dark={isDark} width={winW} />
          <View pointerEvents="none" style={st.pageMark}>
            <EmblemMark size={PAGE_MARK} color={isDark ? 'rgba(232,220,192,0.05)' : 'rgba(58,46,28,0.05)'} />
          </View>
          <LinearGradient
            pointerEvents="none"
            colors={isDark ? ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)'] : ['rgba(40,30,10,0.13)', 'rgba(40,30,10,0)']}
            style={st.fold}
          />
          {/* A chevron down, not a sheet's grabber pill (Dan, Dec 19): it
              says there's more below. Tapping it brings the stats up. */}
          {!tight && <TouchableOpacity
            onPress={scrollToStats}
            activeOpacity={0.6}
            hitSlop={{ top: 10, bottom: 10, left: 30, right: 30 }}
            style={st.chevronHit}
            accessibilityRole="button"
            accessibilityLabel="See your stats"
          >
            <Ionicons name="chevron-down" size={24} color={isDark ? 'rgba(232,220,192,0.5)' : 'rgba(58,46,28,0.42)'} />
          </TouchableOpacity>}

          <Text accessibilityRole="header" style={[st.sectionTitle, tight && st.sectionTitleTight]}>Your stats</Text>
          {parksLoading ? (
            <ActivityIndicator size="small" color={C.inkMute} style={{ marginTop: 24 }} />
          ) : (
            // Only what the cover above doesn't have.
            <YourStats visits={rawVisits} parks={allParks} ranks={ranks} totals={PAGE_TOTALS} paper />
          )}
        </View>
        {!reduceMotion && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st.pageShade, { opacity: pageShade }]} />}
        </Animated.View>
        </View>
        </Animated.View>
      </Animated.ScrollView>

      {/* Left-edge swipe-to-close hot zone — see edgeSwipe above. Sits on
          top (after the ScrollView in paint order) but is only as wide as
          the edge itself, so it never shadows real content underneath. */}
      <GestureDetector gesture={edgeSwipe}>
        <View style={st.edgeSwipeZone} />
      </GestureDetector>

      {/* Compact bar — a completely separate, statically-laid-out overlay,
          not a collapsed version of the cover above. Only its own opacity
          is ever animated. */}
      <Animated.View
        style={[st.compactBar, { paddingTop: insets.top, backgroundColor: PASSPORT_COVER, opacity: compactAnim }]}
        pointerEvents={compactVisible ? 'auto' : 'none'}
        accessibilityElementsHidden={!compactVisible}
        importantForAccessibility={compactVisible ? 'auto' : 'no-hide-descendants'}
        onLayout={e => setCompactH(e.nativeEvent.layout.height)}
      >
        <View style={st.compactIdRow} accessible accessibilityRole="header" accessibilityLabel={`${profile.name || profile.username}${profile.username && profile.name ? `, @${profile.username}` : ''}`}>
          <Avatar url={profile.avatarUrl} name={profile.name || profile.username || ''} size={30} />
          <Text style={st.compactName} numberOfLines={1} maxFontSizeMultiplier={1.2}>{profile.name || profile.username}</Text>
          <TeamStar username={profile.username} size={16} bg={CREAM} fg={PASSPORT_COVER} />
          {profile.username && profile.name ? (
            <Text style={st.compactHandle} numberOfLines={1} maxFontSizeMultiplier={1.2}>@{profile.username}</Text>
          ) : null}
        </View>
        <CompactStats stats={stats} parksLoaded={parksLoaded} badgesLoaded={badgesLoaded} friendsLoaded={friendsLoaded} onPress={go} />
      </Animated.View>

      <View style={[st.topBar, { top: insets.top + 4 }]} pointerEvents="box-none">
        <GlassButton onPress={requestClose} hitSlop={8} style={st.topBarBtn} onMedia fallbackColor="rgba(8,16,12,0.45)" accessibilityLabel="Close passport">
          <Ionicons name="close" size={22} color={GOLD} />
        </GlassButton>
        {/* Open, the share button is up here across from the close button,
            not beside the name, where it sat oddly (Dan, Dec 18); the card
            keeps its space so the name doesn't resize. One share button at
            a time (Dan, Dec 11). Mounted, not faded: glass under a fading
            parent loses its material. */}
        {active && (
          <GlassButton onPress={() => router.push('/passport-share' as never)} hitSlop={8} style={st.topBarBtn} onMedia fallbackColor="rgba(8,16,12,0.45)" accessibilityLabel="Share passport">
            <Ionicons name="share-outline" size={20} color={GOLD} />
          </GlassButton>
        )}
      </View>

    </Animated.View>
  );
}

const st = StyleSheet.create({
  hero: {
    overflow: 'hidden',
  },
  // The face draws its own padding, so its band runs edge to edge.
  // Width and left edge from usePassportCardRect.
  cardBlock: {
    alignSelf: 'flex-start',
  },
  emblemWrap: { position: 'absolute', alignItems: 'center' },
  bandWrap: { position: 'absolute', left: 0, right: 0 },
  edgeSwipeZone: {
    position: 'absolute', top: 0, bottom: 0, left: 0, width: 24, zIndex: 15,
  },
  // The card's own colors: cream name, softer cream for the handle and
  // labels, gold numbers.
  compactBar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5,
    paddingBottom: 12,
    borderBottomWidth: 0.5, borderBottomColor: 'rgba(255,252,242,0.14)',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8,
  },
  compactIdRow: {
    height: 44, paddingHorizontal: 64,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  compactName: {
    fontSize: 16, fontWeight: '800', color: CREAM, letterSpacing: -0.3, flexShrink: 1,
  },
  compactHandle: {
    fontSize: 13, color: CREAM_SOFT, flexShrink: 1,
  },
  compactStatsRow: {
    // Clear of the close button, which hangs 4 below the name row.
    flexDirection: 'row', paddingHorizontal: 12, marginTop: 18,
  },
  compactStatTap: { flex: 1, paddingHorizontal: 4 },
  compactStatSep: { borderLeftWidth: 0.5, borderLeftColor: 'rgba(255,252,242,0.14)' },
  compactStat: { alignItems: 'center', gap: 1 },
  compactStatLabel: { fontSize: 12, fontWeight: '600', color: CREAM_SOFT },
  compactStatValue: { fontSize: 18, fontWeight: '800', color: GOLD, letterSpacing: -0.3 },
  compactValueRow: { flexDirection: 'row', alignItems: 'baseline' },
  compactStatOf: { fontSize: 12, fontWeight: '600', color: CREAM_SOFT },
  // A thin gap each side of the slash, a little more before the total.
  compactStatSlash: { marginLeft: 1.5, marginRight: 3 },
  topBar: {
    position: 'absolute', left: 12, right: 12, zIndex: 20,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  topBarBtn: {
    width: 44, height: 44, borderRadius: 22, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  // The page behind the cover and the sheet the stats sit on: the app's
  // own background, as on every other page.
  paper: { backgroundColor: C.bg },
  // Square at the top: it's the page meeting the cover at the binding.
  sheet: {
    overflow: 'hidden', backgroundColor: C.bg,
  },
  pageShade: { backgroundColor: '#000' },
  // Clear of the page's top edge (Dan, Dec 23: at -1 it crowded it).
  chevronHit: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center' },
  fold: { position: 'absolute', top: 0, left: 0, right: 0, height: 22 },
  // On the green, just above the page (top set inline).
  stitches: { position: 'absolute', left: 0 },
  pageMark: { position: 'absolute', top: 64, left: 0, right: 0, alignItems: 'center' },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: C.ink, paddingHorizontal: 2, paddingTop: 46, paddingBottom: 12 },
  sectionTitleTight: { paddingTop: 18, paddingBottom: 10 },
});
