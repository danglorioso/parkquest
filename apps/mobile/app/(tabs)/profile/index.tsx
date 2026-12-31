import {
  AccessibilityInfo, Animated, DeviceEventEmitter, Dimensions, Easing, Image, Linking, RefreshControl, ScrollView, Share, StyleSheet,
  TouchableOpacity, View, Alert, useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { PASSPORT_COVER, PASSPORT_SHARE_TARGET, passportStatHitRects, type PassportStatsRect } from '@/components/PassportFace';
import type { BadgeColors } from '@/lib/badges';
import { BadgeLightbox } from '@/components/BadgeLightbox';
import { BadgeShareSheet } from '@/components/BadgeShareSheet';
import { StampLightbox } from '@/components/StampLightbox';
import { YouTabs, stampsFromVisits, type YouStamp } from '@/components/YouTabs';
import { FavoritesTop } from '@/components/FavoritesTop';
import { getFavorites } from '@/lib/favorites';
import type { FavoritePark } from '@parkquest/types';
import type { BadgeCellData } from '@/components/BadgeCell';
import { GlassButton } from '@/components/GlassButton';
import {
  PassportBackdrop, PASSPORT_CARD_RADIUS, PASSPORT_PAGE, PASSPORT_STAT_LINKS, usePassportCardRect,
} from '@/components/PassportBackdrop';
import { useAvatarExpandViewer } from '@/lib/avatarViewer';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { ColumnWidthContext, EXPAND_TAB_BAR, useContentWidth, useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { TopFade } from '@/components/TopFade';
import { NotificationBell } from '@/components/NotificationCenter';
import { journalCount, setSidebarCounts } from '@/lib/sidebarCounts';
import { YOU_COLUMN, YOU_LEFT_W, YOU_SPLIT_GAP, YOU_SPLIT_PAD, useYouSplit } from '@/lib/responsive';
import { useSignOut } from '@/components/SettingsKit';
import Svg, { Path } from 'react-native-svg';
import { NATIONAL_PARK_COUNT, mrzHandle, mrzNameParts, type BadgeDesign } from '@parkquest/types';
import { CLIENT_HEADERS } from '@/lib/clientPlatform';
import { loadPassportCache, savePassportCache, type PassportCache, type PassportParkScopes } from '@/lib/passportCache';
import { countPassportParks, type PassportParkCounts } from '@/lib/passport';
import { getParks, type ParkDetail } from '@/lib/api';
import { loadOfflineParks } from '@/lib/offlineParks';
import { statLabel } from '@/lib/a11y';

// Passport gold foil — fixed across palettes, matches the passport screen
const GOLD = '#F0C550';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// Cream frame below the hole, between the card and the section under it.
const HOLE_TOP_PAD = 20;
// The page header ("Your passport" and the gear) is part of the page:
// it starts 72pt down on Dynamic Island iPhones, and the card sits 14pt
// under it.
const HEADER_H = 56;
const HEADER_GAP = 14;

// SVG path for the page's cream "frame": a full-width rect with the card's
// rounded rect cut out of it (evenodd), so the passport backdrop shows
// through the cutout. This is how the profile screen shows a passport card
// without drawing one — see PassportBackdrop's own comment.
function frameHolePath(frameH: number, holeTop: number, holeH: number, screenW: number, card: { w: number; left: number }) {
  const x = card.left, y = holeTop, w = card.w, h = holeH, r = PASSPORT_CARD_RADIUS;
  const SCREEN_W = screenW;
  // Before the backdrop has reported its card block's height there's no
  // hole to cut yet — a degenerate rounded rect would draw garbage arcs.
  // The rect runs 1pt past frameH — see the Svg it's drawn into.
  if (h < r * 2) return { frame: `M0 0 H${SCREEN_W} V${frameH + 1} H0 Z`, hole: null };
  const hole =
    `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} ` +
    `A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} ` +
    `V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
  return { frame: `M0 0 H${SCREEN_W} V${frameH + 1} H0 Z ${hole}`, hole };
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface ProfileInfo {
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
}

interface BadgeSummary extends BadgeDesign {
  id: string;
  name: string;
  emoji: string;
  tier: string;
  colors?: BadgeColors | null;
  earned: boolean;
  earned_at: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────


async function apiFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { ...CLIENT_HEADERS, Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ── Loading skeletons — subtle placeholders while data streams in ──────────────

function usePulse() {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 750, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return pulse;
}

// Passport card placeholder, painted over the hole before the real cover
// (PassportBackdrop) has reported its card block's height. Mirrors that
// card's own padding/spacing (not its styles) so its natural height lands
// close to the real one — the hole sizes itself off WHICHEVER height has
// been measured so far (this or the real card's), so it never has to sit at
// 0 and pop open once the real height finally lands.
function PassportSkeleton({ width, onLayout }: { width: number; onLayout: (h: number) => void }) {
  const T = useColors();
  const pulse = usePulse();
  const Bar = ({ w, h, mt = 0 }: { w: number | `${number}%`; h: number; mt?: number }) => (
    <Animated.View style={[styles.skelBar, { width: w, height: h, marginTop: mt, opacity: pulse }]} />
  );
  return (
    <View
      style={[styles.skelCard, { width, backgroundColor: PASSPORT_COVER }]}
      onLayout={e => onLayout(e.nativeEvent.layout.height)}
    >
      {/* Same shape as PassportFace: band, holder row, three stats,
          ticks, MRZ. */}
      <View style={styles.skelBand} />
      <View style={styles.skelBody}>
        <View style={styles.skelHolder}>
          <Animated.View style={[styles.skelAvatar, { opacity: pulse }]} />
          <View style={{ flex: 1 }}>
            <Bar w={120} h={8} />
            <Bar w={150} h={24} mt={6} />
            <Bar w={70} h={11} mt={6} />
          </View>
        </View>
        <View style={styles.skelStatsRow}>
          {[1.25, 0.95, 0.75, 0.75].map((flex, i) => (
            <View key={i} style={{ flex }}>
              <Bar w={50} h={9} />
              <Bar w={34} h={24} mt={4} />
            </View>
          ))}
        </View>
        <Bar w="100%" h={5} />
      </View>
      <View style={styles.skelMrz}>
        <Bar w="80%" h={10} />
        <Bar w="65%" h={10} mt={4} />
      </View>
    </View>
  );
}

// ── Nav row ───────────────────────────────────────────────────────────────────

function NavRow({
  icon, label, subtitle, count, onPress, danger,
}: {
  icon: string; label: string; subtitle?: string;
  count?: number | string; onPress: () => void; danger?: boolean;
}) {
  const T = useColors();
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.navRow} activeOpacity={0.7}>
      <View style={[styles.navIcon, { backgroundColor: T.primary + '12' }, danger && { backgroundColor: `${T.accent}1F` }]}>
        <Ionicons name={icon as any} size={18} color={danger ? T.accent : T.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.navLabel, danger && { color: T.accent }]}>{label}</Text>
        {subtitle ? <Text style={styles.navSub}>{subtitle}</Text> : null}
      </View>
      {count != null ? (
        <View style={styles.navCount}>
          <Text style={styles.navCountText}>{count}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={15} color={C.inkMute} style={{ opacity: 0.6 }} />
    </TouchableOpacity>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const router   = useRouter();
  const { getToken } = useAuth();
  const C = useColors();
  const tabBarSpace = useTabBarSpace();
  const { user }     = useUser();
  const insets = useSafeAreaInsets();
  // The page fills the screen (Dan, Dec 4: the iPad column looked narrow);
  // the card is centered and follows the live width when an iPad rotates.
  const winW = useContentWidth();
  // The card (and its hole): centered, or the left column of a wide iPad's
  // two columns (useYouSplit: the card and the groups on the left, Stamps ·
  // Journal · Badges on the right, as in the design).
  const winH = useWindowDimensions().height;
  const card = usePassportCardRect();
  const split = useYouSplit();
  const holeX = card.left;
  // The page itself fills the screen, so it scrolls and takes touches
  // anywhere, but its content is a centered column on iPad (YOU_COLUMN; Dan,
  // Dec 5), lined up with the card. The header sits on the column's edges.
  const headerInset = split ? YOU_SPLIT_PAD : Math.max(20, (winW - YOU_COLUMN) / 2 + 20);
  // Two columns: the left one ends YOU_SPLIT_GAP past the card, less the
  // tabs' own 16pt padding; the tabs get the rest, less the page edge's 20.
  const SPLIT_LEFT = YOU_SPLIT_PAD + YOU_LEFT_W + YOU_SPLIT_GAP - 16;
  const splitTabsW = winW - SPLIT_LEFT - (YOU_SPLIT_PAD - 16);
  // Under the status bar.
  const topInset = useTopInset();
  const HEADER_TOP = topInset + 13;

  const [profile,      setProfile]      = useState<ProfileInfo | null>(null);
  // The cover's park numbers (National Parks on the curated list, and every
  // park area): /api/badges' own stats.parkScopes once that request has
  // returned this session; until then counted on the phone from the visits
  // and the parks list (countPassportParks, same rules), so the card doesn't
  // wait on badge checks; the saved copy's numbers as a last resort.
  const [serverScopes, setServerScopes] = useState<{ scopes: PassportParkScopes; live: boolean } | null>(null);
  // Every park, for those counts and the open passport's "Your stats": the
  // copy the Parks and Explore tabs saved on the phone, then a fresh one.
  const [allParks, setAllParks] = useState<ParkDetail[]>([]);
  const [parksListLoaded, setParksListLoaded] = useState(false);
  const [badgesEarned, setBadgesEarned] = useState(0);
  const [totalBadges,  setTotalBadges]  = useState(0);
  const [friendCount,  setFriendCount]  = useState(0);
  // Every badge, earned or not, with progress — the Badges tab's grid.
  const [allBadges, setAllBadges] = useState<BadgeCellData[]>([]);
  const [selectedBadge, setSelectedBadge] = useState<BadgeCellData | null>(null);
  const [sharingBadge, setSharingBadge] = useState<BadgeCellData | null>(null);
  const [lightboxStamp, setLightboxStamp] = useState<YouStamp | null>(null);
  // Avatar's own rect within the card (see PassportFace's onAvatarLayout) —
  // used to float a dedicated avatar-shaped tap target over the hole while
  // the passport is closed, same idea as PASSPORT_STAT_LINKS's stat rects.
  const [avatarRect, setAvatarRect] = useState<PassportStatsRect | null>(null);
  const handleAvatarLayout = useCallback((r: PassportStatsRect) => {
    setAvatarRect(prev =>
      prev && Math.abs(prev.x - r.x) < 0.5 && Math.abs(prev.y - r.y) < 0.5
        && Math.abs(prev.width - r.width) < 0.5 && Math.abs(prev.height - r.height) < 0.5
        ? prev : r,
    );
  }, []);
  const [rawVisits, setRawVisits] = useState<any[]>([]);
  // Null until it loads, and with no signal and nothing saved: the page leaves it out.
  const [favorites, setFavorites] = useState<FavoritePark[] | null>(null);
  const [error,        setError]        = useState(false);
  // Per-fetch success flags — sections show skeletons until their data has
  // actually arrived, so an offline/slow start never looks like an empty account
  const [visitsLoaded,  setVisitsLoaded]  = useState(false);
  const [badgesLoaded,  setBadgesLoaded]  = useState(false);
  const [friendsLoaded, setFriendsLoaded] = useState(false);

  const parkCounts = useMemo<PassportParkCounts | null>(() => {
    const fromServer = (sc: PassportParkScopes): PassportParkCounts => ({
      parksVisited: sc.national_park?.visited ?? 0,
      parksTotal: sc.national_park?.total ?? 0,
      areasVisited: sc.all?.visited ?? 0,
    });
    if (serverScopes?.live) return fromServer(serverScopes.scopes);
    if (visitsLoaded && allParks.length) return countPassportParks(rawVisits, allParks);
    return serverScopes ? fromServer(serverScopes.scopes) : null;
  }, [serverScopes, visitsLoaded, rawVisits, allParks]);
  const parksVisited = parkCounts?.parksVisited ?? 0;
  const parksTotal   = parkCounts?.parksTotal ?? 0;
  const areasVisited = parkCounts?.areasVisited ?? 0;

  // getToken from @clerk/clerk-expo is a new function every render — keeping it
  // in dep arrays re-triggers effects on each render and loops fetches forever.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // A second tap on the You tab scrolls back to the top (the tab layout sends
  // it; iOS's own version can't find this page's scroll view). One that
  // arrives as the page reappears, from a pushed screen popping, isn't a tap.
  const scrollRef = useRef<ScrollView>(null);
  const focusedAtRef = useRef(0);
  useFocusEffect(useCallback(() => { focusedAtRef.current = Date.now(); }, []));
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('profileTabPress', () => {
      if (Date.now() - focusedAtRef.current < 800) return;
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  // The passport "card" on this screen is a hole, not a component — see the
  // render below and PassportBackdrop's own comment. Its rect: HOLE_TOP
  // from the screen top (at scroll 0), PASSPORT_CARD_INSET from the sides,
  // and as tall as the backdrop reports its card block to be.
  const HOLE_TOP = HEADER_TOP + HEADER_H + HEADER_GAP;
  const [holeH, setHoleH] = useState(0);
  // True once the REAL cover (PassportBackdrop) has reported its own card
  // height — until then the hole sizes itself off the skeleton's height
  // instead (see PassportSkeleton/handleSkeletonHeight below), so the frame
  // never collapses to a blank cutout-less rect and then pops open once the
  // real height finally lands.
  const [cardMeasured, setCardMeasured] = useState(false);
  // A ref, not just the `cardMeasured` state: the skeleton and the real
  // card's onLayout can both fire in the same batch (both mount and lay out
  // together), and a state-only check reads whatever `cardMeasured` was at
  // the time each callback was CREATED, not at the time it actually runs —
  // if the skeleton's stale-false closure ran after the real one in that
  // batch, it clobbered the just-set real height back down to the smaller
  // skeleton estimate, permanently capping the hole short of the progress
  // bar/MRZ footer. The ref is mutated synchronously, so whichever callback
  // runs second always sees the truth.
  const cardMeasuredRef = useRef(false);
  const handleCardHeight = useCallback((h: number) => {
    cardMeasuredRef.current = true;
    setCardMeasured(true);
    setHoleH(h);
  }, []);
  const handleSkeletonHeight = useCallback((h: number) => {
    if (!cardMeasuredRef.current) setHoleH(h);
  }, []);
  // The cover's stat grid, relative to the hole — the closed card's stat
  // links are this screen's own transparent tap targets floated over the
  // hole at these positions (the hole's open-passport target underneath
  // would otherwise take every touch, and the backdrop can't own them
  // itself: dragging on the card has to scroll this page, so the touch has
  // to land inside this ScrollView). Only stored when actually different —
  // the backdrop re-reports on every layout pass.
  const [statsRect, setStatsRect] = useState<PassportStatsRect | null>(null);
  const handleStatsLayout = useCallback((r: PassportStatsRect) => {
    setStatsRect(prev =>
      prev && Math.abs(prev.x - r.x) < 0.5 && Math.abs(prev.y - r.y) < 0.5
        && Math.abs(prev.width - r.width) < 0.5 && Math.abs(prev.height - r.height) < 0.5
        ? prev : r,
    );
  }, []);
  // Native-driven scroll offset — the backdrop is shifted by -scrollY while
  // the passport is closed so its card block stays glued to the hole as
  // this page scrolls (the hole scrolls; the backdrop otherwise wouldn't).
  const scrollY = useRef(new Animated.Value(0)).current;
  // The compact header shows once the passport's name row has scrolled up
  // behind the status bar (its threshold is set below, once the hole and the
  // card's avatar row are known), and hides again when it comes back.
  const [compactShown, setCompactShown] = useState(false);
  const compactAtRef = useRef(Number.MAX_VALUE);
  // The page's scroll offset, for scrolling the journal's search bar up.
  const scrollAtRef = useRef(0);
  const onProfileScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
      useNativeDriver: true,
      listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
        scrollAtRef.current = e.nativeEvent.contentOffset.y;
        const show = e.nativeEvent.contentOffset.y > compactAtRef.current;
        setCompactShown(prev => (prev === show ? prev : show));
      },
    }),
    [scrollY],
  );
  const compactAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(compactAnim, {
      toValue: compactShown ? 1 : 0, useNativeDriver: true, damping: 22, stiffness: 260, mass: 1,
    }).start();
  }, [compactShown, compactAnim]);

  // Each part of the page fills in as soon as its own data is known: from
  // the copy saved on the phone (lib/passportCache.ts) the moment the tab
  // opens, then from each request as it returns. It used to be one
  // full-screen spinner until all four requests had finished (Dan, Dec 22).
  const applyProfile = useCallback((p: ProfileInfo) => {
    setProfile(p);
    // The iPad sidebar shows the same name and @handle.
    setSidebarCounts({ name: p.display_name, username: p.username, avatarUrl: p.avatar_url });
  }, []);
  const applyVisits = useCallback((vs: any[]) => {
    setRawVisits(vs);
    setVisitsLoaded(true);
    setSidebarCounts({ journal: journalCount(vs) });
  }, []);
  const applyBadges = useCallback((all: (BadgeSummary & BadgeCellData)[], scopes: PassportParkScopes | undefined, live: boolean) => {
    const earned = all.filter(b => b.earned).length;
    setBadgesEarned(earned);
    setTotalBadges(all.length);
    setSidebarCounts({ badgesEarned: earned, badgesTotal: all.length });
    if (scopes) setServerScopes({ scopes, live });
    setAllBadges(all);
    setBadgesLoaded(true);
  }, []);
  const applyFriendCount = useCallback((n: number) => {
    setFriendCount(n);
    setFriendsLoaded(true);
  }, []);

  useEffect(() => {
    let fresh = false;
    loadOfflineParks().then(cache => {
      if (fresh || !cache?.parks?.length) return;
      setAllParks(cache.parks);
      setParksListLoaded(true);
    });
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) { setParksListLoaded(true); return; }
      try {
        const parks = await getParks(tok);
        fresh = true;
        setAllParks(parks);
      } catch (e) {
        console.error('Passport parks load:', e);
      } finally {
        setParksListLoaded(true);
      }
    })();
  }, []);

  // Which parts the network has already filled in this session, so a slow
  // read of the saved copy never paints over newer data.
  const liveRef = useRef({ profile: false, visits: false, badges: false, friends: false, favorites: false });
  useEffect(() => {
    const uid = user?.id;
    if (!uid) return;
    let cancelled = false;
    loadPassportCache(uid).then(c => {
      if (cancelled || !c) return;
      const live = liveRef.current;
      if (c.profile && !live.profile) applyProfile(c.profile);
      if (Array.isArray(c.visits) && !live.visits) applyVisits(c.visits);
      if (Array.isArray(c.badges) && !live.badges) applyBadges(c.badges, c.parkScopes, false);
      if (typeof c.friendCount === 'number' && !live.friends) applyFriendCount(c.friendCount);
      if (Array.isArray(c.favorites) && !live.favorites) setFavorites(c.favorites);
    });
    return () => { cancelled = true; };
  }, [user?.id, applyProfile, applyVisits, applyBadges, applyFriendCount]);

  // Pull-to-refresh spins its own native indicator; a plain load shows the
  // sections' skeletons (or the saved copy) instead.
  const [refreshing, setRefreshing] = useState(false);
  const loadData = useCallback(async (isRefresh = false) => {
    const tok = await getTokenRef.current();
    if (!tok) { setRefreshing(false); return; }
    if (isRefresh) setRefreshing(true);
    setError(false);
    const uid = user?.id;
    const live = liveRef.current;
    const fresh: PassportCache = {};
    try {
      const results = await Promise.allSettled([
        apiFetch<ProfileInfo>('/api/profile', tok).then(p => {
          live.profile = true; applyProfile(p); fresh.profile = p;
        }),
        apiFetch<any[]>('/api/visits', tok).then(vs => {
          live.visits = true; applyVisits(vs); fresh.visits = vs;
        }),
        apiFetch<{ badges: (BadgeSummary & BadgeCellData)[]; stats?: { parkScopes?: PassportParkScopes } }>('/api/badges', tok).then(r => {
          const all = r.badges ?? [];
          const scopes = r.stats?.parkScopes;
          live.badges = true; applyBadges(all, scopes, true);
          fresh.badges = all;
          if (scopes) fresh.parkScopes = scopes;
        }),
        apiFetch<any[]>(`/api/friends?userId=${uid}&type=friends`, tok).then(fs => {
          const n = Array.isArray(fs) ? fs.length : 0;
          live.friends = true; applyFriendCount(n); fresh.friendCount = n;
        }),
        getFavorites(tok).then(list => {
          live.favorites = true; setFavorites(list); fresh.favorites = list;
        }),
      ]);
      if (results.every(r => r.status === 'rejected')) setError(true);
      if (uid && Object.keys(fresh).length) savePassportCache(uid, fresh);
    } finally {
      setRefreshing(false);
    }
  }, [user?.id, applyProfile, applyVisits, applyBadges, applyFriendCount]);

  // Your top five, over the tabs. Only once there's a park to rank.
  const youStamps = useMemo(() => stampsFromVisits(rawVisits), [rawVisits]);
  const favoritesTop = favorites && youStamps.length > 0 ? (
    <View style={styles.favorites}>
      <FavoritesTop
        own
        title="Your favorite parks"
        favorites={favorites}
        onOpenPark={p => { const s = youStamps.find(x => x.park_code === p.park_code); if (s) setLightboxStamp(s); }}
        onOpenAll={() => router.push('/favorites' as never)}
      />
    </View>
  ) : null;

  const handleRefresh = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    loadData(true);
  }, [loadData]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));
  // Back on You (from Journal, say): the tab bar comes back full size.
  useFocusEffect(useCallback(() => { DeviceEventEmitter.emit(EXPAND_TAB_BAR); }, []));

  // null = identity not loaded yet (offline/slow) — show a skeleton, not "Explorer"
  const realName    = profile?.display_name || user?.fullName || user?.username || null;
  const displayName = realName ?? 'Explorer';
  const username    = profile?.username || user?.username || '';
  const avatarUrl   = profile?.avatar_url || user?.imageUrl || null;
  // Closed-card floating target's own viewer instance — a SEPARATE trigger
  // from the real avatar's (inside PassportFace, reachable once the
  // passport is open) but both grow the same fullscreen circle. Nothing to
  // forward for hiding the real avatar (visible through the hole right
  // now): PassportFace hides it itself, keyed off this same uri — which
  // also keeps this whole screen from re-rendering as the viewer opens.
  const closedAvatarViewer = useAvatarExpandViewer({ uri: avatarUrl });
  const joinDate    = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : null;
  // Passport card's share button → the pre-share/export screen (image
  // preview + destinations), same flow the full passport screen opens.
  const handleShare = () => router.push('/passport-share' as never);

  // Invite flow — /download is a short marketing redirect to the App Store
  // listing (see apps/web next.config.ts), not a profile deep link, since
  // the recipient doesn't have the app installed yet.
  const handleInviteFriend = async () => {
    try {
      await Share.share({
        message: `I've been using ParkQuest to log and share my national park trips — you should check it out! https://parkquest.me/download`,
      });
    } catch {
      // user dismissed the share sheet
    }
  };

  // The same sign-out as Settings (asks about visits waiting for signal).
  const handleSignOut = useSignOut();

  // MRZ-style bottom strip — encodes real user data in passport MRZ format
  const mrzLine1 = (() => {
    const parts = mrzNameParts(displayName);
    const surname = (parts[0] ?? 'UNKNOWN').slice(0, 12);
    // One-word names leave the given-name field as filler (see lib/passport.ts).
    const given = parts.slice(1).join('<').slice(0, 10);
    const raw = `P<USA<<${surname}<<${given}`;
    return raw.padEnd(44, '<').slice(0, 44);
  })();

  const mrzLine2 = (() => {
    const uid = user?.id?.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(-7).padStart(7, '0') ?? '0000000';
    const joined = user?.createdAt
      ? new Date(user.createdAt).toISOString().slice(2, 10).replace(/-/g, '')
      : '000000';
    const parks3 = String(parksVisited).padStart(3, '0');
    const uname = mrzHandle(username).slice(0, 9).padEnd(9, '<');
    const raw = `${uid}<USA${joined}${parks3}${uname}`;
    return raw.padEnd(44, '<').slice(0, 44);
  })();

  // Tapping the passport card (or any of its "see more" affordances) no
  // longer navigates anywhere or mounts a new component — the full passport
  // (<PassportBackdrop>, cover + Your stats) is ALREADY rendered,
  // permanently, behind this screen's own foreground (see the render below)
  // — it never resizes, fades, or remounts itself. "Opening" is this
  // screen's own foreground (the top bar + the page, i.e. the frame around
  // the hole the cover shows through) scaling up past the edges of the
  // screen, so the hole widens and uncovers the backdrop that was sitting
  // there unchanged the whole time. Closing just reverses that.
  const [passportOpen, setPassportOpen] = useState(false);
  const passportForeground = useRef(new Animated.Value(0)).current;
  // The stats page's swing from behind the cover (PassportBackdrop): 0 folded, 1 flat.
  const passportPage = useRef(new Animated.Value(0)).current;
  // The opening or closing that's running. Stopped before the other starts:
  // a composite left running would stop the new one's values as it ends.
  const passportAnim = useRef<Animated.CompositeAnimation | null>(null);
  const landTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { sub.remove(); if (landTimer.current) clearTimeout(landTimer.current); };
  }, []);

  const openPassport = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // The zoom's pivot (pageZoomStyle, below) is a FIXED content-local Y —
    // where the hole sits at scroll 0 — not a screen position, so it only
    // lines up with the actual on-screen hole when this page is scrolled to
    // the top. "Passport" under My Collection sits well below the fold, so
    // opening it (this was the broken link) zoomed from a pivot that was
    // off-screen above the viewport: the transition looked like a jump-cut
    // instead of the card growing open. Scroll home first, same fix
    // PassportBackdrop's own requestClose uses for the reverse case.
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setPassportOpen(true);
    passportAnim.current?.stop();
    if (landTimer.current) clearTimeout(landTimer.current);
    if (reduceMotion) {
      // A plain fade to the open passport, its page already down.
      passportPage.setValue(1);
      passportAnim.current = Animated.timing(passportForeground, { toValue: 1, duration: 250, useNativeDriver: true });
    } else {
      // The cover grows to the edges; the page falls from behind it, and
      // bounces once as it lands.
      const page = (toValue: number, duration: number, easing: (t: number) => number) =>
        Animated.timing(passportPage, { toValue, duration, easing, useNativeDriver: true });
      passportAnim.current = Animated.parallel([
        Animated.timing(passportForeground, {
          toValue: 1, duration: 380, easing: Easing.in(Easing.cubic), useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(PASSPORT_PAGE.delay),
          page(1, PASSPORT_PAGE.fall, Easing.in(Easing.quad)),
          page(0.94, PASSPORT_PAGE.bounce, Easing.out(Easing.quad)),
          page(1, PASSPORT_PAGE.bounce, Easing.in(Easing.quad)),
        ]),
      ]);
      landTimer.current = setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
      }, PASSPORT_PAGE.delay + PASSPORT_PAGE.fall);
    }
    passportAnim.current.start();
  }, [passportForeground, passportPage, reduceMotion]);

  // Explore's avatar menu can open the passport: /profile with passport=1
  // and a fresh `at`, once the card has been measured (it zooms from there).
  const { passport: askedPassport, at: askedAt } = useLocalSearchParams<{ passport?: string; at?: string }>();
  const passportAskedAt = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (askedPassport !== '1' || !askedAt || passportAskedAt.current === askedAt) return;
    if (!cardMeasured || passportOpen) return;
    passportAskedAt.current = askedAt;
    openPassport();
  }, [askedPassport, askedAt, cardMeasured, passportOpen, openPassport]);

  const closePassport = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    passportAnim.current?.stop();
    if (landTimer.current) clearTimeout(landTimer.current);
    // The page folds back up behind the cover as it shrinks to the card.
    passportAnim.current = reduceMotion
      ? Animated.timing(passportForeground, { toValue: 0, duration: 250, useNativeDriver: true })
      : Animated.parallel([
        Animated.timing(passportPage, {
          toValue: 0, duration: PASSPORT_PAGE.foldUp, easing: Easing.in(Easing.quad), useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(100),
          Animated.timing(passportForeground, {
            toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true,
          }),
        ]),
      ]);
    // Not when another opening or closing took over.
    passportAnim.current.start(({ finished }) => { if (finished) setPassportOpen(false); });
  }, [passportForeground, passportPage, reduceMotion]);

  const openSettings = () => router.push('/settings' as never);

  // "Your passport" and the gear. Part of the page: it scrolls (and zooms
  // away with the frame when the passport opens). No eyebrow: "Your
  // passport" over "You" said the same thing twice (Dan, Dec 11).
  const pageHeader = (
    <View style={[styles.pageHeader, { top: HEADER_TOP, left: headerInset, right: headerInset }]} pointerEvents="box-none">
      {/* The header is a fixed 56pt tall, so at larger text sizes the title
          shrinks to fit beside the bell and gear instead of running under them. */}
      <Text accessibilityRole="header" style={[styles.pageTitle, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>Your passport</Text>
      {/* The bell here too (Dan, Dec 5), as on Explore and Feed. */}
      <View style={styles.headerBtns}>
        <NotificationBell style={styles.gearBtn} />
        <GlassButton style={styles.gearBtn} onPress={openSettings} accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={21} color={C.inkSoft} />
        </GlassButton>
      </View>
    </View>
  );

  // The name row sits beside the avatar, so the avatar's rect marks it.
  // Until the card reports it, a plain distance stands in.
  const nameBottom = avatarRect ? avatarRect.y + avatarRect.height : 120;
  compactAtRef.current = HOLE_TOP + nameBottom - topInset - 7;
  const COMPACT_H = topInset + 56;
  // Tapping the journal's search box scrolls it up to just under the compact
  // header (which shows by then), so the keyboard doesn't cover the box and
  // its results (Dan, Dec 24). windowY is the box's top on screen.
  const revealSearch = (windowY: number) => {
    const by = windowY - (COMPACT_H + 10);
    if (Math.abs(by) > 4) scrollRef.current?.scrollTo({ y: Math.max(0, scrollAtRef.current + by), animated: true });
  };
  const compactHeader = (
    <Animated.View
      pointerEvents={compactShown && !passportOpen ? 'auto' : 'none'}
      // Slides in from above with no fade: any ancestor below full opacity
      // turns Liquid Glass off, which left the gear without its circle
      // (Dan, Dec 4). Clamped so the spring's overshoot never opens a gap.
      style={[styles.compactHeader, {
        height: COMPACT_H,
        paddingTop: topInset,
        transform: [{ translateY: compactAnim.interpolate({ inputRange: [0, 1], outputRange: [-COMPACT_H, 0], extrapolate: 'clamp' }) }],
      }]}
    >
      {/* Tapping your picture or name goes back to the top (Dan, Dec 5). */}
      <TouchableOpacity
        style={styles.compactWho}
        onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel="Scroll to top"
      >
        <View style={styles.compactAvatarRing}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.compactAvatar} />
          ) : (
            <View style={[styles.compactAvatar, { backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={styles.compactInitial} maxFontSizeMultiplier={1}>{displayName[0]?.toUpperCase()}</Text>
            </View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.compactName} numberOfLines={1} maxFontSizeMultiplier={1.2}>{displayName}</Text>
          <Text style={styles.compactSub} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {username ? `@${username} · ` : ''}{parksVisited} of {parksTotal || NATIONAL_PARK_COUNT}
            {friendCount > 0 ? ` · ${friendCount} ${friendCount === 1 ? 'friend' : 'friends'}` : ''}
          </Text>
        </View>
      </TouchableOpacity>
      <NotificationBell style={styles.compactGear} />
      <GlassButton style={styles.compactGear} onPress={openSettings} accessibilityLabel="Settings">
        <Ionicons name="settings-outline" size={19} color={C.inkSoft} />
      </GlassButton>
    </Animated.View>
  );

  // The error state sits in the same full-width layer as the page, so on
  // iPad the sides around the column match it (they showed the tab's
  // default light background in dark mode). Only when nothing loaded and
  // nothing was saved: the page itself shows skeletons while loading.
  if (error && !profile) {
    return (
      <View style={styles.outer}>
      <View style={styles.screen}>
        {pageHeader}
        <View style={{ flex: 1, marginTop: HOLE_TOP, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} />
          <Text style={{ color: C.inkMute, fontSize: 15, fontWeight: '600' }}>Failed to load</Text>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => loadData()}
            style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: C.primary, borderRadius: 12 }}
          >
            <Text style={{ color: '#FFFBF1', fontWeight: '700', fontSize: 14 }}>Retry</Text>
          </TouchableOpacity>
        </View>
        <TopFade />
      </View>
      </View>
    );
  }

  // Pure scale, no fade — the page's frame (the hole's surround and
  // everything below it) grows past the screen edges, so the hole simply
  // widens, uncovering more of the backdrop that was always there; nothing
  // dissolves. Pivoted at the hole's center (transformOrigin, relative to
  // each wrapper's own box — both the scroll content and the top bar
  // wrapper start at screen y=0, so they share this one pivot) so the page
  // expands outward FROM the passport specifically.
  // 4x, not 3x: with the v2.1 redesign's glass tab bar, what sits right under
  // the card ("See your stats") still showed through it at 3x (Dan, Dec 11).
  // The pivot's X is the card's center, which on a wide iPad is the left
  // column's, not the screen's.
  // And more on an iPad, whose screen runs further past the card: enough for
  // the hole's bottom and right edges to pass the screen's (at 4x, "See your
  // stats" stayed over the open passport's page there).
  const zoomTo = holeH > 0 ? Math.max(
    4,
    1.08 * (winH - HOLE_TOP - holeH / 2) / (holeH / 2),
    1.08 * (winW - holeX - card.w / 2) / (card.w / 2),
  ) : 4;
  const zoomScale = passportForeground.interpolate({ inputRange: [0, 1], outputRange: [1, zoomTo] });
  // With Reduce Motion the page fades instead.
  const pageZoomStyle = reduceMotion ? {
    opacity: passportForeground.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
  } : {
    transform: [{ scale: zoomScale }],
    transformOrigin: [holeX + card.w / 2, HOLE_TOP + holeH / 2, 0] as [number, number, number],
  };
  // -scrollY while closed (backdrop rides with the hole as this page
  // scrolls), easing to 0 as the passport opens so the cover settles into
  // its own resting place on the open page.
  const backdropShift = Animated.multiply(scrollY, Animated.subtract(passportForeground, 1));

  // The frame extends HOLE_TOP_PAD past the hole's bottom (rather than the
  // section below carrying that gap as paddingTop) so the hole's bottom
  // edge never sits on a view boundary — with a fractional holeH, that
  // seam let a hairline of the dark backdrop show under the card.
  // Ceiled: holeH is a measured (fractional) height, and a fractional
  // FRAME_H put the frame's bottom edge on a sub-pixel boundary — the SVG
  // rect anti-aliased its last row to partial alpha while the cream section
  // below snapped to the pixel grid, leaving a 1px dark seam of backdrop
  // showing through as a full-width black line under the card.
  const FRAME_H = Math.ceil(HOLE_TOP + holeH + HOLE_TOP_PAD);
  const framePaths = frameHolePath(FRAME_H, HOLE_TOP, holeH, winW, card);

  return (
    <View style={styles.outer}>
    <View style={styles.screen}>
      {/* Permanently mounted, never resized/remounted, and the ONLY place
          the passport cover is drawn — this screen's own "card" is a hole
          cut in the page below that shows this through. See
          PassportBackdrop's own comment. */}
      <PassportBackdrop
        active={passportOpen}
        onRequestClose={closePassport}
        holeTop={HOLE_TOP}
        shiftY={backdropShift}
        onCardHeight={handleCardHeight}
        openProgress={passportForeground}
        onOpenStamp={setLightboxStamp}
        pageProgress={passportPage}
        reduceMotion={reduceMotion}
        onStatsLayout={handleStatsLayout}
        onAvatarLayout={handleAvatarLayout}
        getToken={getToken}
        rawVisits={rawVisits}
        profile={{ avatarUrl, name: realName, username, joinDate, bio: profile?.bio ?? null }}
        stats={{ parksVisited, parksTotal, areasVisited, badgesEarned, friendCount }}
        parksLoaded={parkCounts != null}
        allParks={allParks}
        parksListLoaded={parksListLoaded}
        badgesLoaded={badgesLoaded}
        friendsLoaded={friendsLoaded}
        mrzLine1={mrzLine1}
        mrzLine2={mrzLine2}
      />

      {/* The same at the bottom: iOS 26 fades the page out under the tab bar
          too, which showed the open passport's stamp grid through the bar
          (Dan, Dec 5). Cream there while the passport is closed. */}
      {!passportOpen && (
        <View pointerEvents="none" style={[styles.bottomBacking, { height: tabBarSpace + 60 }]} />
      )}

      {/* This screen's own foreground. Everything here scales up
          (pageZoomStyle) and clears off past the screen edges on open,
          uncovering the backdrop above instead of the backdrop animating
          itself into view. pointerEvents 'none' once open so touches fall
          through to the (by then fully visible) backdrop. No background of
          its own anywhere above the hole — that's what lets the backdrop
          show through it. */}
      <Animated.View
        style={{ flex: 1 }}
        pointerEvents={passportOpen ? 'none' : 'auto'}
        accessibilityElementsHidden={passportOpen}
        importantForAccessibility={passportOpen ? 'no-hide-descendants' : 'auto'}
      >
      <Animated.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onScroll={onProfileScroll}
        scrollEventThrottle={16}
        // Room to scroll above the keyboard, and a tap on a visit while it's
        // up opens the visit instead of only closing the keyboard.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        // Grows to the screen's height so a short page (common on iPad) is
        // cream to the bottom rather than showing the passport backdrop.
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={C.primary}
            // Below the status bar and the top fade.
            progressViewOffset={topInset}
          />
        }
      >
        <Animated.View style={[{ flexGrow: 1 }, pageZoomStyle]}>

        {/* ── The passport "card": a rounded hole in the page's cream frame,
            through which the backdrop's cover shows. The frame runs from
            the very top of the content (under the floating top bar — so
            behind the bar's blur there's cream, not the backdrop) down to
            the hole's bottom edge; the section below continues the cream. */}
        <View style={{ height: FRAME_H }} pointerEvents="box-none">
          {/* Drawn 1pt taller than its box so the frame overlaps under the
              opaque section below (a later sibling, so it paints on top) —
              no exposed edge row between the two for the backdrop to bleed
              through, whatever the pixel rounding does. */}
          <Svg width={winW} height={FRAME_H + 1} style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
            <Path d={framePaths.frame} fill={colorStr(C.bg)} fillRule="evenodd" />
            {framePaths.hole && (
              <Path d={framePaths.hole} fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth={0.5} />
            )}
          </Svg>
          {/* After the frame, which would otherwise paint over it. */}
          {pageHeader}
          {/* Painted over the (possibly still blank) hole until the real
              cover reports its own height — see PassportSkeleton above. */}
          {!cardMeasured && (
            <View
              style={{ position: 'absolute', left: holeX, top: HOLE_TOP }}
              pointerEvents="none"
            >
              <PassportSkeleton width={card.w} onLayout={handleSkeletonHeight} />
            </View>
          )}
          {/* Tap anywhere on the card to open the passport: the page zooms
              away and the whole passport, with your stats under the cover,
              is there behind it (Dan, Dec 11, as before the v2.1 redesign).
              Transparent — the content it sits over is the backdrop's. */}
          <TouchableOpacity
            style={{ position: 'absolute', left: holeX, top: HOLE_TOP, width: card.w, height: holeH }}
            onPress={openPassport}
            activeOpacity={1}
            // VoiceOver: the card itself is behind this page (hidden while
            // closed), so this target says what's on it.
            accessibilityRole="button"
            accessibilityLabel={`ParkQuest passport, ${realName || username || ''}${username && realName ? `, @${username}` : ''}`}
            accessibilityHint="Opens your passport and stats"
          />
          {/* Avatar target — a later sibling of the hole catch-all above, so
              it wins there specifically: tapping the avatar opens the
              fullscreen photo viewer (growing from this exact spot) instead
              of the passport. avatarRect comes from PassportFace's own
              onAvatarLayout, same coordinate space as statsRect below — it
              has to sit exactly on the photo, since this view (not the real
              avatar, whose backdrop is native-shifted with scroll) is what
              the viewer measures and grows from. Not rendered for a
              placeholder avatar: that tap just opens the passport. */}
          {avatarRect && closedAvatarViewer.canExpand && (
            <View
              ref={closedAvatarViewer.ref}
              collapsable={false}
              style={{
                position: 'absolute',
                left: holeX + avatarRect.x,
                top: HOLE_TOP + avatarRect.y,
                width: avatarRect.width,
                height: avatarRect.height,
              }}
            >
              <TouchableOpacity
                style={{ width: avatarRect.width, height: avatarRect.height, borderRadius: avatarRect.width / 2 }}
                onPress={closedAvatarViewer.onPress}
                activeOpacity={1}
                accessibilityRole="imagebutton"
                accessibilityLabel="Profile photo"
              />
            </View>
          )}
          {/* Stat links on the closed card (see statsRect) — later siblings
              of the hole target above, so they win the touch. Stats with no
              link of their own get no target: the tap falls through to the
              hole and opens the passport, same as tapping anywhere else. */}
          {statsRect && passportStatHitRects(statsRect, 4).map((r, i) => {
            const href = PASSPORT_STAT_LINKS[i];
            if (!href) return null;
            return (
              <TouchableOpacity
                // Index, not href — VISITED and NPS AREAS intentionally
                // both link to /profile/journal (two views of the same
                // visit log), so href alone isn't a unique key here.
                key={i}
                style={{ position: 'absolute', left: holeX + r.left, top: HOLE_TOP + r.top, width: r.width, height: r.height }}
                onPress={() => router.push(href as never)}
                activeOpacity={1}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={[
                  statLabel('National Parks', parkCounts != null ? parksVisited : null, parksTotal || NATIONAL_PARK_COUNT),
                  statLabel('Park Areas', parkCounts != null ? areasVisited : null),
                  statLabel('Badges', badgesLoaded ? badgesEarned : null),
                  statLabel(friendCount === 1 ? 'Friend' : 'Friends', friendsLoaded ? friendCount : null),
                ][i]}
              />
            );
          })}
          {/* Share passport: a target over the face's own share button,
              which can't take touches through the hole. */}
          <TouchableOpacity accessibilityRole="button"
            style={{
              position: 'absolute',
              top: HOLE_TOP + PASSPORT_SHARE_TARGET.top,
              left: holeX + card.w - PASSPORT_SHARE_TARGET.right - PASSPORT_SHARE_TARGET.size,
              width: PASSPORT_SHARE_TARGET.size,
              height: PASSPORT_SHARE_TARGET.size,
              borderRadius: PASSPORT_SHARE_TARGET.size / 2,
            }}
            activeOpacity={1}
            onPress={handleShare}
            hitSlop={8}
            accessibilityLabel="Share passport"
          />
        </View>

        {/* Everything below the card — plain opaque cream, continuing the
            frame (which already carries the gap under the hole); zooms with it. */}
        {split ? (
          // iPad, wide: two columns. The row starts level with the card, so
          // the left column opens with a see-through spacer over the hole
          // (taps fall through to the card's targets above); the cream
          // starts under it. The right column is cream all the way.
          <View style={[styles.splitRow, { marginTop: HOLE_TOP - FRAME_H }]} pointerEvents="box-none">
            <View style={{ width: SPLIT_LEFT }} pointerEvents="box-none">
              <View style={{ height: FRAME_H - HOLE_TOP }} pointerEvents="none" />
              <View style={[styles.splitLeft, { paddingBottom: tabBarSpace + 16 }]}>
                <View style={{ marginLeft: YOU_SPLIT_PAD - 16, width: YOU_LEFT_W + 32 }}>
                {/* "Tap to expand" — a labeled rule the width of the card, sitting
                    in the frame's gap just under it (negative marginTop pulls it up
                    into that gap; the frame is cream too, so there's no seam). Taps
                    open the passport like the card does. */}
                <TouchableOpacity accessibilityRole="button" style={[styles.expandHint, { width: card.w }]} onPress={openPassport} activeOpacity={0.6} hitSlop={8}>
                  <View style={styles.expandHintRule} />
                  <Text style={styles.expandHintText}>See your stats</Text>
                  <View style={styles.expandHintRule} />
                </TouchableOpacity>

                {favoritesTop}

                {/* ── Support ───────────────────────────────────────────────────────── */}
                <View style={[styles.section, styles.supportSection]}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="heart-outline" size={13} color={C.inkMute} />
                    <Text style={styles.sectionKicker}>SUPPORT PARKQUEST</Text>
                  </View>
                  <View style={styles.card}>
                    <NavRow
                      icon="share-social-outline"
                      label="Invite a friend"
                      subtitle="Share the ParkQuest download link"
                      onPress={handleInviteFriend}
                    />
                    <View style={styles.rowDivider} />
                    <NavRow
                      icon="chatbox-ellipses-outline"
                      label="Send feedback"
                      onPress={() => router.push('/feedback' as never)}
                    />
                  </View>
                </View>

                {/* ── Account settings ─────────────────────────────────────────────── */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="person-outline" size={13} color={C.inkMute} />
                    <Text style={styles.sectionKicker}>ACCOUNT</Text>
                  </View>
                  <View style={styles.card}>
                    <NavRow
                      icon="settings-outline"
                      label="Settings"
                      onPress={openSettings}
                    />
                    <View style={styles.rowDivider} />
                    <NavRow
                      icon="log-out-outline"
                      label="Sign Out"
                      danger
                      onPress={handleSignOut}
                    />
                  </View>
                </View>

                {user?.publicMetadata?.role === 'admin' && (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <Ionicons name="shield-outline" size={13} color={C.inkMute} />
                      <Text style={styles.sectionKicker}>ADMIN</Text>
                    </View>
                    <View style={styles.card}>
                      <NavRow
                        icon="analytics-outline"
                        label="Admin Dashboard"
                        subtitle=""
                        onPress={() => router.push('/admin' as never)}
                      />
                    </View>
                  </View>
                )}

                {/* Attribution */}
                <Text style={styles.attribution}>
                  © {new Date().getFullYear()}{' '}
                  <Text
                    style={{ fontWeight: '600', textDecorationLine: 'underline' }}
                    onPress={() => Linking.openURL('https://parkquest.me')}
                    suppressHighlighting
                  >
                    ParkQuest
                  </Text>
                  {' '}· Track your national park adventures
                </Text>
                </View>
              </View>
            </View>
            <View style={[styles.splitRight, { paddingBottom: tabBarSpace + 16 }]}>
              <ColumnWidthContext.Provider value={splitTabsW}>
              {/* Stamps · Journal · Badges */}
              <YouTabs
                visits={rawVisits}
                visitsLoaded={visitsLoaded}
                badges={allBadges}
                badgesLoaded={badgesLoaded}
                getToken={() => getTokenRef.current()}
                onChanged={() => loadData(true)}
                onOpenStamp={setLightboxStamp}
                onOpenBadge={setSelectedBadge}
                onSearchFocus={revealSearch}
                wide
              />

              </ColumnWidthContext.Provider>
            </View>
          </View>
        ) : (
        <View style={{ backgroundColor: C.bg, flexGrow: 1, paddingBottom: tabBarSpace + 16 }}>
        <View style={styles.column}>

        {/* "Tap to expand" — a labeled rule the width of the card, sitting
            in the frame's gap just under it (negative marginTop pulls it up
            into that gap; the frame is cream too, so there's no seam). Taps
            open the passport like the card does. */}
        <TouchableOpacity accessibilityRole="button" style={[styles.expandHint, { width: card.w }]} onPress={openPassport} activeOpacity={0.6} hitSlop={8}>
          <View style={styles.expandHintRule} />
          <Text style={styles.expandHintText}>See your stats</Text>
          <View style={styles.expandHintRule} />
        </TouchableOpacity>

        {favoritesTop}

        {/* Stamps · Journal · Badges */}
        <YouTabs
          visits={rawVisits}
          visitsLoaded={visitsLoaded}
          badges={allBadges}
          badgesLoaded={badgesLoaded}
          getToken={() => getTokenRef.current()}
          onChanged={() => loadData(true)}
          onOpenStamp={setLightboxStamp}
          onOpenBadge={setSelectedBadge}
          onSearchFocus={revealSearch}
        />

        {/* ── Support ───────────────────────────────────────────────────────── */}
        <View style={[styles.section, styles.supportSection]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="heart-outline" size={13} color={C.inkMute} />
            <Text style={styles.sectionKicker}>SUPPORT PARKQUEST</Text>
          </View>
          <View style={styles.card}>
            <NavRow
              icon="share-social-outline"
              label="Invite a friend"
              subtitle="Share the ParkQuest download link"
              onPress={handleInviteFriend}
            />
            <View style={styles.rowDivider} />
            <NavRow
              icon="chatbox-ellipses-outline"
              label="Send feedback"
              onPress={() => router.push('/feedback' as never)}
            />
          </View>
        </View>

        {/* ── Account settings ─────────────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="person-outline" size={13} color={C.inkMute} />
            <Text style={styles.sectionKicker}>ACCOUNT</Text>
          </View>
          <View style={styles.card}>
            <NavRow
              icon="settings-outline"
              label="Settings"
              onPress={openSettings}
            />
            <View style={styles.rowDivider} />
            <NavRow
              icon="log-out-outline"
              label="Sign Out"
              danger
              onPress={handleSignOut}
            />
          </View>
        </View>

        {user?.publicMetadata?.role === 'admin' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-outline" size={13} color={C.inkMute} />
              <Text style={styles.sectionKicker}>ADMIN</Text>
            </View>
            <View style={styles.card}>
              <NavRow
                icon="analytics-outline"
                label="Admin Dashboard"
                subtitle=""
                onPress={() => router.push('/admin' as never)}
              />
            </View>
          </View>
        )}

        {/* Attribution */}
        <Text style={styles.attribution}>
          © {new Date().getFullYear()}{' '}
          <Text
            style={{ fontWeight: '600', textDecorationLine: 'underline' }}
            onPress={() => Linking.openURL('https://parkquest.me')}
            suppressHighlighting
          >
            ParkQuest
          </Text>
          {' '}· Track your national park adventures
        </Text>
        </View>
        </View>
        )}
        </Animated.View>
      </Animated.ScrollView>

      {/* The compact header replaces the fade while it's showing. Neither
          zooms with the page; both go when the passport opens. */}
      {!passportOpen && !compactShown && <TopFade />}
      {compactHeader}

      {selectedBadge ? (
        <BadgeLightbox
          badge={selectedBadge}
          onClose={() => setSelectedBadge(null)}
          onShare={() => { setSharingBadge(selectedBadge); setSelectedBadge(null); }}
        />
      ) : null}

      {sharingBadge ? (
        <BadgeShareSheet badge={sharingBadge} onClose={() => setSharingBadge(null)} />
      ) : null}

      {lightboxStamp ? (
        <StampLightbox
          stamp={lightboxStamp}
          visits={rawVisits.filter((v: any) =>
            v.park_code === lightboxStamp.park_code && !v.is_bucket_list && v.visited_date)}
          onClose={() => setLightboxStamp(null)}
          onViewPark={() => {
            setLightboxStamp(null);
            router.push(`/park/${lightboxStamp.park_code}` as never);
          }}
          onLogVisit={() => {
            setLightboxStamp(null);
            router.push({
              pathname: '/(modals)/log-visit',
              params: { parkCode: lightboxStamp.park_code, parkName: lightboxStamp.name, parkStates: lightboxStamp.states },
            } as never);
          }}
          onOpenVisit={id => {
            setLightboxStamp(null);
            router.push(`/profile/journal/${id}` as never);
          }}
        />
      ) : null}

      </Animated.View>
    </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: C.bg },
  bottomBacking: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.bg },
  screen: { flex: 1, backgroundColor: C.bg },
  // The content under the card: the You column on iPad, the width on phones.
  column: { width: '100%', maxWidth: YOU_COLUMN, alignSelf: 'center' },
  // iPad, wide: the two columns (see the render).
  splitRow: { flexDirection: 'row', flexGrow: 1 },
  splitLeft: { flexGrow: 1, backgroundColor: C.bg },
  splitRight: { flex: 1, backgroundColor: C.bg, paddingRight: YOU_SPLIT_PAD - 16 },

  // Passport card — everything visual about it (pattern, avatar, name,
  // stats, MRZ, watermark) lives in PassportBackdrop; this screen only cuts
  // the hole (see frameHolePath) and floats this one button over it.
  // As wide as the card (set inline).
  expandHint: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    alignSelf: 'center',
    // HOLE_TOP_PAD (20) of cream frame sits between the hole and this
    // section — pull up into it so the hint reads as the card's caption,
    // not the next section's header.
    marginTop: -HOLE_TOP_PAD + 8,
    // The tabs' own 16pt top padding is the gap below (Dan, Dec 5: 34 was too much).
    marginBottom: 0,
  },
  favorites: { paddingHorizontal: 16, paddingTop: 16 },
  expandHintRule: { flex: 1, height: 0.5, backgroundColor: C.hairline },
  expandHintText: { fontSize: 14, fontWeight: '700', color: C.inkMute },

  // Sections
  section: {
    marginHorizontal: 16, marginBottom: 20,
  },
  sectionHeader: {
    marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  // Room between the tab content's last divider and Support (Dan, Dec 4).
  supportSection: { marginTop: 28 },
  sectionKicker: {
    fontSize: 13, fontWeight: '700', color: C.inkMute, letterSpacing: 1.4, textTransform: 'uppercase',
  },
  card: {
    backgroundColor: C.surface, borderRadius: 14,
    borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },

  // Nav row
  navRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 16, paddingVertical: 14,
  },
  navIcon: {
    width: 36, height: 36, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  navLabel: {
    fontSize: 14, fontWeight: '700', color: C.ink, marginBottom: 1,
  },
  navSub: {
    fontSize: 13, color: C.inkMute,
  },
  navCount: {
    backgroundColor: C.surfaceAlt, borderRadius: 100,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  navCountText: {
    fontSize: 13, fontWeight: '700', color: C.inkSoft,
  },
  rowDivider: {
    height: 0.5, backgroundColor: C.hairline, marginLeft: 66,
  },

  // Passport card skeleton — see PassportSkeleton above.
  // As wide as the card (set inline).
  skelCard: {
    borderRadius: PASSPORT_CARD_RADIUS,
    overflow: 'hidden',
  },
  skelBand: { height: 31 },
  skelBody: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 20, gap: 22 },
  skelHolder: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skelMrz: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16 },
  skelAvatar: {
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: 'rgba(240,197,80,0.16)',
  },
  skelBar: {
    borderRadius: 5,
    backgroundColor: 'rgba(240,197,80,0.16)',
  },
  skelStatsRow: { flexDirection: 'row', gap: 6 },

  // Attribution
  attribution: {
    textAlign: 'center', fontSize: 13, color: C.inkMute,
    marginTop: 24, marginHorizontal: 16,
  },

  // Page header: "Your passport" and the gear.
  pageHeader: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: HEADER_H,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  pageTitle: { fontSize: 31, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: C.ink },
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gearBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Compact header that slides down once the passport's name scrolls away.
  compactWho: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    backgroundColor: C.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.hairline,
  },
  // A gold ring with a thin gap of page color between it and the photo.
  compactAvatarRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: GOLD,
    padding: 1.5,
    backgroundColor: C.bg,
  },
  compactAvatar: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden' },
  compactInitial: { fontSize: 15, fontWeight: '800', color: GOLD },
  compactName: { fontSize: 16, fontWeight: '800', color: C.ink },
  compactSub: { fontSize: 12, color: C.inkMute, marginTop: 1 },
  compactGear: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
