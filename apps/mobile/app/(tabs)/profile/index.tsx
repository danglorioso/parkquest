import {
  ActivityIndicator, Animated, Dimensions, Easing, Image, Linking, RefreshControl, ScrollView, Share, StyleSheet,
  Text, TouchableOpacity, View, Alert, useColorScheme,
} from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useScrollToTop } from '@react-navigation/native';
import { useAuth, useUser, useClerk } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { PASSPORT_SHARE_TARGET, passportStatHitRects, type PassportStatsRect } from '@/components/PassportFace';
import type { BadgeColors } from '@/lib/badges';
import { BadgeDetailModal, BadgePatch } from '@/components/BadgeDetailModal';
import { BadgeShareSheet } from '@/components/BadgeShareSheet';
import { StampDetailModal } from '@/components/StampDetailModal';
import { GlassIconBg } from '@/components/GlassIconBg';
import { ParkStamp } from '@/components/ParkStamp';
import type { CustomStampGlyph } from '@parkquest/types';
import { EmptyState } from '@/components/EmptyState';
import {
  PassportBackdrop, PASSPORT_CARD_INSET, PASSPORT_CARD_RADIUS, PASSPORT_CARD_W, PASSPORT_STAT_LINKS,
} from '@/components/PassportBackdrop';
import { useAvatarExpandViewer } from '@/lib/avatarViewer';
import { FeedbackSheet } from '@/components/FeedbackSheet';
import { STATIC as C, colorStr, dyn, useColors } from '@/lib/palette';
import { useTabBarSpace } from '@/lib/tabBar';
import { TopFade } from '@/components/TopFade';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';

// Passport gold foil — fixed across palettes, matches the passport screen
const GOLD = '#F0C550';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const SCREEN_W = Dimensions.get('window').width;
// Cream frame below the hole, between the card and the section under it.
const HOLE_TOP_PAD = 20;
// The page header ("Your passport / You" and the gear) is part of the page:
// it starts 72pt down on Dynamic Island iPhones, and the card sits 14pt
// under it.
const HEADER_H = 56;
const HEADER_GAP = 14;

// SVG path for the page's cream "frame": a full-width rect with the card's
// rounded rect cut out of it (evenodd), so the passport backdrop shows
// through the cutout. This is how the profile screen shows a passport card
// without drawing one — see PassportBackdrop's own comment.
function frameHolePath(frameH: number, holeTop: number, holeH: number) {
  const x = PASSPORT_CARD_INSET, y = holeTop, w = PASSPORT_CARD_W, h = holeH, r = PASSPORT_CARD_RADIUS;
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

interface BadgeSummary {
  id: string;
  name: string;
  emoji: string;
  tier: string;
  colors?: BadgeColors | null;
  earned: boolean;
  earned_at: string | null;
}

interface Park {
  park_code: string;
  name: string;
  states: string;
}

interface StampPreview {
  park_code: string;
  name: string;
  states: string;
  colorIdx: number;
  stamp_glyph: CustomStampGlyph | null;
  visited_date: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────


async function apiFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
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

// Horizontal strip placeholder — matches the stamp/badge preview rows
function PreviewSkeleton() {
  const pulse = usePulse();
  return (
    <Animated.View style={{ flexDirection: 'row', gap: 6, paddingBottom: 4, opacity: pulse }}>
      {[0, 1, 2, 3].map(i => (
        <View key={i} style={styles.badgePreviewItem}>
          <View style={styles.skeletonCircle} />
          <View style={styles.skeletonLine} />
        </View>
      ))}
    </Animated.View>
  );
}

// Passport card placeholder, painted over the hole before the real cover
// (PassportBackdrop) has reported its card block's height. Mirrors that
// card's own padding/spacing (not its styles) so its natural height lands
// close to the real one — the hole sizes itself off WHICHEVER height has
// been measured so far (this or the real card's), so it never has to sit at
// 0 and pop open once the real height finally lands.
function PassportSkeleton({ onLayout }: { onLayout: (h: number) => void }) {
  const T = useColors();
  const pulse = usePulse();
  const Bar = ({ w, h, mt = 0 }: { w: number | `${number}%`; h: number; mt?: number }) => (
    <Animated.View style={[styles.skelBar, { width: w, height: h, marginTop: mt, opacity: pulse }]} />
  );
  return (
    <View
      style={[styles.skelCard, { backgroundColor: T.primaryDeep }]}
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
          {[1.25, 1, 0.7].map((flex, i) => (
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
    <TouchableOpacity onPress={onPress} style={styles.navRow} activeOpacity={0.7}>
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
  const { signOut }  = useClerk();
  const insets = useSafeAreaInsets();
  const HEADER_TOP = insets.top + 13;
  const isDark = useColorScheme() === 'dark';

  const [profile,      setProfile]      = useState<ProfileInfo | null>(null);
  // National Parks only (the curated 64), deduped by park_code — sourced
  // from /api/badges' stats.parkScopes.national_park, not computed from raw
  // visits here, so this can't drift from the passport screen's own count.
  const [parksVisited, setParksVisited] = useState(0);
  const [parksTotal,   setParksTotal]   = useState(0);
  // Every park area regardless of designation — mirrors the passport
  // screen's own AREAS stat (stats.parkScopes.all), not just the curated 64.
  const [areasVisited, setAreasVisited] = useState(0);
  const [badgesEarned, setBadgesEarned] = useState(0);
  const [totalBadges,  setTotalBadges]  = useState(0);
  const [friendCount,  setFriendCount]  = useState(0);
  const [earnedBadges, setEarnedBadges] = useState<BadgeSummary[]>([]);
  // Full earned list (not the 5-item preview slice) — handed to the passport
  // expand overlay's badges section so it needs no fetch of its own.
  const [allEarnedBadges, setAllEarnedBadges] = useState<BadgeSummary[]>([]);
  const [selectedBadge, setSelectedBadge] = useState<BadgeSummary | null>(null);
  const [sharingBadge, setSharingBadge] = useState<BadgeSummary | null>(null);
  const [selectedStamp, setSelectedStamp] = useState<StampPreview | null>(null);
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
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [rawVisits, setRawVisits] = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(false);
  // Per-fetch success flags — sections show skeletons until their data has
  // actually arrived, so an offline/slow start never looks like an empty account
  const [visitsLoaded,  setVisitsLoaded]  = useState(false);
  const [badgesLoaded,  setBadgesLoaded]  = useState(false);
  const [friendsLoaded, setFriendsLoaded] = useState(false);

  // getToken from @clerk/clerk-expo is a new function every render — keeping it
  // in dep arrays re-triggers effects on each render and loops fetches forever.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // Re-pressing the Profile tab while already on it scrolls back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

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
  const onProfileScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
      useNativeDriver: true,
      listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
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

  // Pull-to-refresh spins its OWN native indicator — must not also swap the
  // whole page to the full-screen loading state (the `loading && !profile`
  // branch below), which is why this takes an isRefresh flag rather than
  // just reusing `loading` for both.
  const [refreshing, setRefreshing] = useState(false);
  const loadData = useCallback(async (isRefresh = false) => {
    const tok = await getTokenRef.current();
    if (!tok) { setLoading(false); setRefreshing(false); return; }
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(false);
    try {
      const [profRes, visitsRes, badgesRes, friendsRes] = await Promise.allSettled([
        apiFetch<ProfileInfo>('/api/profile', tok),
        apiFetch<any[]>('/api/visits', tok),
        apiFetch<{ badges: BadgeSummary[]; stats?: { parkScopes?: {
          national_park?: { visited: number; total: number };
          all?: { visited: number; total: number };
        } } }>('/api/badges', tok),
        apiFetch<any[]>(`/api/friends?userId=${user?.id}&type=friends`, tok),
      ]);

      if ([profRes, visitsRes, badgesRes, friendsRes].every(r => r.status === 'rejected')) {
        setError(true);
      }

      if (profRes.status === 'fulfilled')   setProfile(profRes.value);
      if (visitsRes.status === 'fulfilled') {
        const vs = visitsRes.value;
        setRawVisits(vs);
        setVisitsLoaded(true);
      }
      if (badgesRes.status === 'fulfilled') {
        const all = badgesRes.value.badges ?? [];
        const earned = all
          .filter((b: any) => b.earned)
          // Most recently earned first; badges with no timestamp sink to the end.
          .sort((a: any, b: any) => (b.earned_at ?? '').localeCompare(a.earned_at ?? ''));
        setBadgesEarned(earned.length);
        setTotalBadges(all.length);
        const npScope = badgesRes.value.stats?.parkScopes?.national_park;
        if (npScope) { setParksVisited(npScope.visited); setParksTotal(npScope.total); }
        const allScope = badgesRes.value.stats?.parkScopes?.all;
        if (allScope) setAreasVisited(allScope.visited);
        setEarnedBadges(earned.slice(0, 5));
        setAllEarnedBadges(earned);
        setBadgesLoaded(true);
      }
      if (friendsRes.status === 'fulfilled') {
        setFriendCount(Array.isArray(friendsRes.value) ? friendsRes.value.length : 0);
        setFriendsLoaded(true);
      }
    } catch (e) {
      console.error('Profile load error:', e);
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  const handleRefresh = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    loadData(true);
  }, [loadData]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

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
  const mapParks = useMemo(() => {
    const seen = new Set<string>();
    return rawVisits
      .filter((v: any) => {
        if (!v.latitude || !v.longitude || v.is_bucket_list || !v.visited_date) return false;
        if (seen.has(v.park_code)) return false;
        seen.add(v.park_code);
        return true;
      })
      .map((v: any) => ({
        park_code: v.park_code,
        name: v.park_name,
        lat: parseFloat(v.latitude),
        lng: parseFloat(v.longitude),
      }))
      .filter((p: any) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  }, [rawVisits]);

  const mapRegion = useMemo(() => {
    if (mapParks.length === 0) return undefined;
    const lats = mapParks.map(p => p.lat);
    const lngs = mapParks.map(p => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta: Math.max((maxLat - minLat) * 1.5, 4),
      longitudeDelta: Math.max((maxLng - minLng) * 1.5, 6),
    };
  }, [mapParks]);

  // Most recently earned stamps first. A stamp is earned by the FIRST visit
  // to a park, so dedupe keeps the earliest visit per park — the old
  // last-write-wins dedupe kept whichever visit the API happened to return
  // last, which scrambled the order for re-visited parks. colorIdx =
  // chronological index so colors match the passport screen.
  const recentStamps = useMemo((): StampPreview[] => {
    const byPark = new Map<string, any>();
    rawVisits.forEach((v: any) => {
      if (v.is_bucket_list || !v.visited_date) return;
      const cur = byPark.get(v.park_code);
      if (!cur || v.visited_date.localeCompare(cur.visited_date) < 0) byPark.set(v.park_code, v);
    });
    return [...byPark.values()]
      .sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''))
      .map((v, idx) => ({
        park_code: v.park_code,
        name: v.park_name ?? v.park_code,
        states: v.states ?? '',
        colorIdx: idx,
        stamp_glyph: v.stamp_glyph ?? null,
        visited_date: v.visited_date ?? null,
      }))
      .slice(-5)
      .reverse();
  }, [rawVisits]);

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

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out', style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/sign-in' as never);
        },
      },
    ]);
  };

  // MRZ-style bottom strip — encodes real user data in passport MRZ format
  const mrzLine1 = (() => {
    const parts = displayName.toUpperCase().replace(/[^A-Z ]/g, '').split(' ');
    const surname = (parts[0] ?? 'UNKNOWN').slice(0, 12);
    const given = (parts.slice(1).join('<') || 'EXPLORER').slice(0, 10);
    const raw = `P<USA<<${surname}<<${given}`;
    return raw.padEnd(44, '<').slice(0, 44);
  })();

  const mrzLine2 = (() => {
    const uid = user?.id?.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(-7).padStart(7, '0') ?? '0000000';
    const joined = user?.createdAt
      ? new Date(user.createdAt).toISOString().slice(2, 10).replace(/-/g, '')
      : '000000';
    const parks3 = String(parksVisited).padStart(3, '0');
    const uname = username.toUpperCase().slice(0, 9).padEnd(9, '<');
    const raw = `${uid}<USA${joined}${parks3}${uname}`;
    return raw.padEnd(44, '<').slice(0, 44);
  })();

  // Tapping the passport card (or any of its "see more" affordances) no
  // longer navigates anywhere or mounts a new component — the full passport
  // (<PassportBackdrop>, cover + stamp grid + badges) is ALREADY rendered,
  // permanently, behind this screen's own foreground (see the render below)
  // — it never resizes, fades, or remounts itself. "Opening" is this
  // screen's own foreground (the top bar + the page, i.e. the frame around
  // the hole the cover shows through) scaling up past the edges of the
  // screen, so the hole widens and uncovers the backdrop that was sitting
  // there unchanged the whole time. Closing just reverses that.
  const [passportOpen, setPassportOpen] = useState(false);
  const passportForeground = useRef(new Animated.Value(0)).current;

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
    Animated.timing(passportForeground, {
      toValue: 1, duration: 380, easing: Easing.in(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [passportForeground]);

  const closePassport = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.timing(passportForeground, {
      toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start(() => setPassportOpen(false));
  }, [passportForeground]);

  const openSettings = () => router.push('/profile/edit' as never);

  // "Your passport / You" and the gear. Part of the page: it scrolls (and
  // zooms away with the frame when the passport opens).
  const pageHeader = (
    <View style={[styles.pageHeader, { top: HEADER_TOP }]} pointerEvents="box-none">
      <View>
        <Text style={styles.pageEyebrow}>Your passport</Text>
        <Text style={styles.pageTitle}>You</Text>
      </View>
      <TouchableOpacity style={styles.gearBtn} activeOpacity={0.8} onPress={openSettings} accessibilityLabel="Settings">
        <GlassIconBg />
        <Ionicons name="settings-outline" size={21} color={C.inkSoft} />
      </TouchableOpacity>
    </View>
  );

  // The name row sits beside the avatar, so the avatar's rect marks it.
  // Until the card reports it, a plain distance stands in.
  const nameBottom = avatarRect ? avatarRect.y + avatarRect.height : 120;
  compactAtRef.current = HOLE_TOP + nameBottom - insets.top - 7;
  const COMPACT_H = insets.top + 56;
  const compactHeader = (
    <Animated.View
      pointerEvents={compactShown && !passportOpen ? 'auto' : 'none'}
      style={[styles.compactHeader, {
        height: COMPACT_H,
        paddingTop: insets.top,
        opacity: compactAnim,
        transform: [{ translateY: compactAnim.interpolate({ inputRange: [0, 1], outputRange: [-COMPACT_H, 0] }) }],
      }]}
    >
      <View style={styles.compactAvatarRing}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.compactAvatar} />
        ) : (
          <View style={[styles.compactAvatar, { backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={styles.compactInitial}>{displayName[0]?.toUpperCase()}</Text>
          </View>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.compactName} numberOfLines={1}>{displayName}</Text>
        <Text style={styles.compactSub} numberOfLines={1}>
          {username ? `@${username} · ` : ''}{parksVisited} of {parksTotal || 64}
          {friendCount > 0 ? ` · ${friendCount} ${friendCount === 1 ? 'friend' : 'friends'}` : ''}
        </Text>
      </View>
      <TouchableOpacity style={styles.compactGear} activeOpacity={0.8} onPress={openSettings} accessibilityLabel="Settings">
        <GlassIconBg />
        <Ionicons name="settings-outline" size={19} color={C.inkSoft} />
      </TouchableOpacity>
    </Animated.View>
  );

  if (loading && !profile) {
    return (
      <View style={styles.screen}>
        {pageHeader}
        <View style={{ flex: 1, marginTop: HOLE_TOP, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
        <TopFade />
      </View>
    );
  }

  if (error && !profile) {
    return (
      <View style={styles.screen}>
        {pageHeader}
        <View style={{ flex: 1, marginTop: HOLE_TOP, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} />
          <Text style={{ color: C.inkMute, fontSize: 15, fontWeight: '600' }}>Failed to load</Text>
          <TouchableOpacity
            onPress={() => loadData()}
            style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: C.primary, borderRadius: 12 }}
          >
            <Text style={{ color: '#FFFBF1', fontWeight: '700', fontSize: 14 }}>Retry</Text>
          </TouchableOpacity>
        </View>
        <TopFade />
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
  const zoomScale = passportForeground.interpolate({ inputRange: [0, 1], outputRange: [1, 3] });
  const pageZoomStyle = {
    transform: [{ scale: zoomScale }],
    transformOrigin: ['50%', HOLE_TOP + holeH / 2, 0] as [string, number, number],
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
  const framePaths = frameHolePath(FRAME_H, HOLE_TOP, holeH);

  return (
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
        onStatsLayout={handleStatsLayout}
        onAvatarLayout={handleAvatarLayout}
        getToken={getToken}
        rawVisits={rawVisits}
        earnedBadges={allEarnedBadges}
        profile={{ avatarUrl, name: realName, username, joinDate, bio: profile?.bio ?? null }}
        stats={{ parksVisited, parksTotal, areasVisited, badgesEarned, friendCount }}
        badgesLoaded={badgesLoaded}
        friendsLoaded={friendsLoaded}
        mrzLine1={mrzLine1}
        mrzLine2={mrzLine2}
        isDark={isDark}
      />

      {/* This screen's own foreground. Everything here scales up
          (pageZoomStyle) and clears off past the screen edges on open,
          uncovering the backdrop above instead of the backdrop animating
          itself into view. pointerEvents 'none' once open so touches fall
          through to the (by then fully visible) backdrop. No background of
          its own anywhere above the hole — that's what lets the backdrop
          show through it. */}
      <Animated.View style={{ flex: 1 }} pointerEvents={passportOpen ? 'none' : 'auto'}>
      <Animated.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onScroll={onProfileScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: tabBarSpace + 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={C.primary}
            // Below the status bar and the top fade.
            progressViewOffset={insets.top}
          />
        }
      >
        <Animated.View style={pageZoomStyle}>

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
          <Svg width={SCREEN_W} height={FRAME_H + 1} style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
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
              style={{ position: 'absolute', left: PASSPORT_CARD_INSET, top: HOLE_TOP }}
              pointerEvents="none"
            >
              <PassportSkeleton onLayout={handleSkeletonHeight} />
            </View>
          )}
          {/* Tap anywhere on the card to open it (the backdrop's own
              stat/avatar taps take over once it's open). Transparent — the
              content it sits over is the backdrop's, not its own. */}
          <TouchableOpacity
            style={{ position: 'absolute', left: PASSPORT_CARD_INSET, top: HOLE_TOP, width: PASSPORT_CARD_W, height: holeH }}
            onPress={openPassport}
            activeOpacity={1}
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
                left: PASSPORT_CARD_INSET + avatarRect.x,
                top: HOLE_TOP + avatarRect.y,
                width: avatarRect.width,
                height: avatarRect.height,
              }}
            >
              <TouchableOpacity
                style={{ width: avatarRect.width, height: avatarRect.height, borderRadius: avatarRect.width / 2 }}
                onPress={closedAvatarViewer.onPress}
                activeOpacity={1}
              />
            </View>
          )}
          {/* Stat links on the closed card (see statsRect) — later siblings
              of the hole target above, so they win the touch. Stats with no
              link of their own get no target: the tap falls through to the
              hole and opens the passport, same as tapping anywhere else. */}
          {statsRect && passportStatHitRects(statsRect).map((r, i) => {
            const href = PASSPORT_STAT_LINKS[i];
            if (!href) return null;
            return (
              <TouchableOpacity
                // Index, not href — VISITED and NPS AREAS intentionally
                // both link to /profile/journal (two views of the same
                // visit log), so href alone isn't a unique key here.
                key={i}
                style={{ position: 'absolute', left: PASSPORT_CARD_INSET + r.left, top: HOLE_TOP + r.top, width: r.width, height: r.height }}
                onPress={() => router.push(href as never)}
                activeOpacity={1}
                hitSlop={4}
              />
            );
          })}
          {/* Share passport: a target over the face's own share button,
              which can't take touches through the hole. */}
          <TouchableOpacity
            style={{
              position: 'absolute',
              top: HOLE_TOP + PASSPORT_SHARE_TARGET.top,
              left: PASSPORT_CARD_INSET + PASSPORT_CARD_W - PASSPORT_SHARE_TARGET.right - PASSPORT_SHARE_TARGET.size,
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
        <View style={{ backgroundColor: C.bg }}>

        {/* "Tap to expand" — a labeled rule the width of the card, sitting
            in the frame's gap just under it (negative marginTop pulls it up
            into that gap; the frame is cream too, so there's no seam). Taps
            open the passport like the card does. */}
        <TouchableOpacity style={styles.expandHint} onPress={openPassport} activeOpacity={0.6} hitSlop={8}>
          <View style={styles.expandHintRule} />
          <Text style={styles.expandHintText}>TAP TO EXPAND</Text>
          <View style={styles.expandHintRule} />
        </TouchableOpacity>

        {/* ── Recent stamps preview — skeleton until visits load, hidden only when truly empty ── */}
        {(!visitsLoaded || recentStamps.length > 0) && (
          <View style={styles.badgesPreview}>
            <TouchableOpacity
              onPress={openPassport}
              hitSlop={10}
              style={styles.sectionHeader}
              activeOpacity={0.6}
            >
              <Ionicons name="book-outline" size={13} color={C.primary} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Text style={[styles.sectionKicker, { color: C.primary }]}>RECENT STAMPS</Text>
                <Ionicons name="chevron-forward" size={16} color={C.primary} />
              </View>
            </TouchableOpacity>
            {!visitsLoaded ? <PreviewSkeleton /> : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
              {recentStamps.map(s => (
                <TouchableOpacity
                  key={s.park_code}
                  onPress={() => setSelectedStamp(s)}
                  activeOpacity={0.7}
                  style={styles.badgePreviewItem}
                >
                  <View style={{ marginBottom: 6 }}>
                    <ParkStamp
                      parkCode={s.park_code}
                      name={s.name}
                      states={s.states}
                      colorIdx={s.colorIdx}
                      size={52}
                      idSuffix="-profile"
                      customGlyph={s.stamp_glyph}
                      dark={isDark}
                    />
                  </View>
                  <Text style={styles.badgePreviewName} numberOfLines={2}>{s.name}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={openPassport}
                style={styles.badgePreviewItem}
                activeOpacity={0.7}
              >
                <Svg width={52} height={52} viewBox="0 0 52 52" style={{ marginBottom: 6 }}>
                  <Circle
                    cx={26} cy={26} r={25.5}
                    fill="none"
                    stroke={C.primary}
                    strokeWidth={1}
                    strokeDasharray="3 2.5"
                  />
                  <SvgText
                    x={26} y={19.5}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    fill={C.primary}
                    fontSize={9.5}
                    fontWeight="800"
                    letterSpacing={0.6}
                  >SEE</SvgText>
                  <SvgText
                    x={26} y={32.5}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    fill={C.primary}
                    fontSize={9.5}
                    fontWeight="800"
                    letterSpacing={0.6}
                  >ALL</SvgText>
                </Svg>
                <Text style={[styles.badgePreviewName, { color: C.primary }]} numberOfLines={2}>All Stamps</Text>
              </TouchableOpacity>
            </ScrollView>
            )}
          </View>
        )}

        {/* ── Earned badges preview — skeleton until badges load, hidden only when truly empty ── */}
        {(!badgesLoaded || earnedBadges.length > 0) && (
          <View style={styles.badgesPreview}>
            <TouchableOpacity
              onPress={() => router.push('/profile/badges' as never)}
              hitSlop={10}
              style={styles.sectionHeader}
              activeOpacity={0.6}
            >
              <Ionicons name="ribbon-outline" size={13} color={C.primary} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Text style={[styles.sectionKicker, { color: C.primary }]}>RECENT BADGES</Text>
                <Ionicons name="chevron-forward" size={16} color={C.primary} />
              </View>
            </TouchableOpacity>
            {!badgesLoaded ? <PreviewSkeleton /> : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 4 }}>
              {earnedBadges.map(b => (
                <TouchableOpacity
                  key={b.id}
                  onPress={() => setSelectedBadge(b)}
                  activeOpacity={0.7}
                  style={styles.badgePreviewItem}
                >
                  <View style={{ marginBottom: 6 }}>
                    <BadgePatch emoji={b.emoji} tier={b.tier} colors={b.colors} size={52} earned />
                  </View>
                  <Text style={styles.badgePreviewName} numberOfLines={2}>{b.name}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => router.push('/profile/badges' as never)}
                style={styles.badgePreviewItem}
                activeOpacity={0.7}
              >
                <Svg width={52} height={52} viewBox="0 0 52 52" style={{ marginBottom: 6 }}>
                  <Circle
                    cx={26} cy={26} r={25.5}
                    fill="none"
                    stroke={C.primary}
                    strokeWidth={1}
                    strokeDasharray="3 2.5"
                  />
                  <SvgText
                    x={26} y={19.5}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    fill={C.primary}
                    fontSize={9.5}
                    fontWeight="800"
                    letterSpacing={0.6}
                  >SEE</SvgText>
                  <SvgText
                    x={26} y={32.5}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    fill={C.primary}
                    fontSize={9.5}
                    fontWeight="800"
                    letterSpacing={0.6}
                  >ALL</SvgText>
                </Svg>
                <Text style={[styles.badgePreviewName, { color: C.primary }]} numberOfLines={2}>All Badges</Text>
              </TouchableOpacity>
            </ScrollView>
            )}
          </View>
        )}

        {/* ── Visited parks map ────────────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="map-outline" size={13} color={C.inkMute} />
            <Text style={styles.sectionKicker}>VISITED PARKS</Text>
          </View>
          <TouchableOpacity
            style={styles.mapCard}
            activeOpacity={0.85}
            onPress={() => router.push('/(tabs)/map' as never)}
          >
            {mapParks.length > 0 ? (
              <MapView
                style={{ width: '100%', height: 200, borderRadius: 14 }}
                provider={PROVIDER_DEFAULT}
                initialRegion={mapRegion}
                rotateEnabled={false}
                pitchEnabled={false}
                scrollEnabled={false}
                zoomEnabled={false}
                toolbarEnabled={false}
                pointerEvents="none"
              >
                {mapParks.map(p => (
                  <Marker
                    key={p.park_code}
                    coordinate={{ latitude: p.lat, longitude: p.lng }}
                    tracksViewChanges={false}
                  >
                    <View style={styles.markerDot} />
                  </Marker>
                ))}
              </MapView>
            ) : visitsLoaded ? (
              <View style={styles.mapEmpty}>
                <EmptyState
                  icon="map-outline"
                  title="No park visits yet"
                  action={{
                    label: 'Add a visit',
                    // Nested TouchableOpacity — claims the touch itself, so this
                    // doesn't also trigger the card's own onPress (which pushes
                    // to the full map view).
                    onPress: () => router.push('/(modals)/log-visit' as never),
                  }}
                />
              </View>
            ) : (
              <View style={styles.mapEmpty}>
                <ActivityIndicator size="small" color={C.inkMute} />
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* ── My collection nav rows ───────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="grid-outline" size={13} color={C.inkMute} />
            <Text style={styles.sectionKicker}>MY COLLECTION</Text>
          </View>
          <View style={styles.card}>
            <NavRow
              icon="ribbon-outline"
              label="Badges"
              subtitle="Achievements and milestones"
              count={badgesEarned > 0 ? badgesEarned : undefined}
              onPress={() => router.push('/profile/badges' as never)}
            />
            <View style={styles.rowDivider} />
            <NavRow
              icon="journal-outline"
              label="Visits"
              subtitle="Every park you've logged"
              count={parksVisited > 0 ? parksVisited : undefined}
              onPress={() => router.push('/profile/journal' as never)}
            />
            <View style={styles.rowDivider} />
            <NavRow
              icon="book-outline"
              label="Passport"
              subtitle="Stamps from every visit"
              count={parksVisited > 0 ? parksVisited : undefined}
              onPress={openPassport}
            />
            <View style={styles.rowDivider} />
            <NavRow
              icon="people-outline"
              label="Friends"
              subtitle="People exploring with you"
              count={friendCount > 0 ? friendCount : undefined}
              onPress={() => router.push('/profile/friends' as never)}
            />
          </View>
        </View>

        {/* ── Support ───────────────────────────────────────────────────────── */}
        <View style={styles.section}>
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
              onPress={() => setFeedbackOpen(true)}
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
              onPress={() => router.push('/profile/edit' as never)}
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
        </Animated.View>
      </Animated.ScrollView>

      {/* The compact header replaces the fade while it's showing. Neither
          zooms with the page; both go when the passport opens. */}
      {!passportOpen && !compactShown && <TopFade />}
      {compactHeader}

      {selectedBadge ? (
        <BadgeDetailModal
          badge={selectedBadge}
          onClose={() => setSelectedBadge(null)}
          onShare={() => { setSharingBadge(selectedBadge); setSelectedBadge(null); }}
        />
      ) : null}

      {sharingBadge ? (
        <BadgeShareSheet badge={sharingBadge} onClose={() => setSharingBadge(null)} />
      ) : null}

      {selectedStamp ? (
        <StampDetailModal
          stamp={selectedStamp}
          onClose={() => setSelectedStamp(null)}
          onViewVisits={s => {
            setSelectedStamp(null);
            router.push({ pathname: '/profile/journal', params: { parkCode: s.park_code, parkName: s.name } } as never);
          }}
          onParkInfo={s => {
            setSelectedStamp(null);
            router.push(`/park/${s.park_code}` as never);
          }}
        />
      ) : null}


      {feedbackOpen ? (
        <FeedbackSheet onClose={() => setFeedbackOpen(false)} />
      ) : null}
      </Animated.View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  // Passport card — everything visual about it (pattern, avatar, name,
  // stats, MRZ, watermark) lives in PassportBackdrop; this screen only cuts
  // the hole (see frameHolePath) and floats this one button over it.
  expandHint: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: PASSPORT_CARD_INSET,
    // HOLE_TOP_PAD (20) of cream frame sits between the hole and this
    // section — pull up into it so the hint reads as the card's caption,
    // not the next section's header.
    marginTop: -HOLE_TOP_PAD + 8,
    marginBottom: 18,
  },
  expandHintRule: { flex: 1, height: 0.5, backgroundColor: C.hairline },
  expandHintText: { fontSize: 10, fontWeight: '700', letterSpacing: 1.4, color: C.inkMute },
  // Badges preview
  badgesPreview: {
    marginBottom: 20, paddingLeft: 16,
  },

  badgePreviewItem: {
    alignItems: 'center', width: 70,
  },
  badgePreviewName: {
    fontSize: 13, fontWeight: '600', color: C.ink, textAlign: 'center', lineHeight: 13,
  },

  // Sections
  section: {
    marginHorizontal: 16, marginBottom: 20,
  },
  sectionHeader: {
    marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  sectionKicker: {
    fontSize: 13, fontWeight: '700', color: C.inkMute, letterSpacing: 1.4, textTransform: 'uppercase',
  },
  sectionTitle: {
    fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2, marginTop: 2,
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

  // Map
  mapCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    backgroundColor: '#CECDBC',
  },
  mapEmpty: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.surface,
    borderRadius: 14,
  },
  mapEmptyText: {
    fontSize: 13,
    color: C.inkMute,
  },
  markerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: C.visited,
    borderWidth: 2,
    borderColor: C.onPrimary,
  },

  // Loading skeletons
  skeletonCircle: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: dyn('rgba(27,26,22,0.08)', 'rgba(240,234,217,0.10)'), marginBottom: 6,
  },
  skeletonLine: {
    width: 48, height: 9, borderRadius: 5,
    backgroundColor: dyn('rgba(27,26,22,0.06)', 'rgba(240,234,217,0.07)'),
  },

  // Passport card skeleton — see PassportSkeleton above.
  skelCard: {
    width: PASSPORT_CARD_W,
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

  // Page header: "Your passport / You" and the gear.
  pageHeader: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: HEADER_H,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  pageEyebrow: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  pageTitle: { fontSize: 31, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: C.ink },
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
