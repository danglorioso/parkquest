import {
  ActivityIndicator, Alert, ScrollView, Share, StyleSheet, TouchableOpacity, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { MenuView } from '@react-native-menu/menu';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  filterStamps, hiddenStampsLine, hiddenStampsMoreLine, profileUrl, shortParkName, stampFilterOptions,
  type BadgeDesign, type FavoritePark, type HiddenStamps, type StampFilter,
  friendsInCommon,
} from '@parkquest/types';
import { PostCard, ReportSheet, type FeedPost } from '@/components/PostCard';
import { Avatar } from '@/components/Avatar';
import { PassportCard } from '@/components/PassportCard';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { StampFilterPills } from '@/components/StampFilterPills';
import { BadgePatch } from '@/components/BadgePatch';
import { StampLightbox } from '@/components/StampLightbox';
import { BadgeLightbox, type LightboxBadge } from '@/components/BadgeLightbox';
import type { BadgeCellData } from '@/components/BadgeCell';
import { FriendsVisitedSheet } from '@/components/FriendsVisitedSheet';
import { ParksSheet } from '@/components/ParksSheet';
import { FavoritesTop } from '@/components/FavoritesTop';
import { EmptyState } from '@/components/EmptyState';
import { LoadFailed } from '@/components/LoadFailed';
import { GlassButton } from '@/components/GlassButton';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { TopFade } from '@/components/TopFade';
import { rowActions } from '@/lib/a11y';
import { YOU_COLUMN, YOU_LEFT_W, YOU_SPLIT_GAP } from '@/lib/responsive';
import { ColumnWidthContext } from '@/lib/tabBar';
import { STATIC as C, useColors } from '@/lib/palette';
import { emitUserBlocked } from '@/lib/blocking';
import { showToast } from '@/lib/toast';
import { statesLabel } from '@/lib/stateNames';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';

// Someone else's profile (v2.1 redesign): back, "Joined Mar 2026" and the ···
// menu, their passport card, the friend button and friends in common, then
// "You and {name}" and their Stamps · Journal · Badges. A private profile
// you're not friends with shows the passport card and a lock card instead.
// Blocked people can't open it (the API answers 404).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const MENU_DESTRUCTIVE = '#FF3B30';
const H_PAD = 16;
// iPad, wide (parkquest-design-details.md): two columns in a centered column
// this wide, the back / Joined / ··· bar across the top. The passport,
// friend button and You and {name} are on the left (as wide as You's), the
// tabs on the right. PassportCard insets itself 16pt from the width it's given.
const PROFILE_SPLIT_W = 1020;
const CARD_INSET = 16;
// How many of the parks in common, and of the ones only they've been to, show
// before See all (ParksSheet).
const SHARED_SHOWN = 4;
// The counts in You and {name} are short, so taps just above or below count too.
const COUNT_SLOP = { top: 12, bottom: 6 };
const IDEAS_SHOWN = 10;

type FriendshipStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';
type Tab = 'stamps' | 'journal' | 'badges';

interface ProfileBadge extends BadgeDesign {
  badge_id: string;
  earned_at: string | null;
  name: string;
  description?: string | null;
  emoji: string;
  tier: string;
}

interface VisitedPark {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean;
  image_url?: string | null;
  visited_date: string | null;
}

interface Person {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string | null;
  parks_visited: number;
  parks_total: number;
  areas_visited?: number;
  friendship_status: FriendshipStatus;
  is_locked?: boolean;
  mutual_friends?: number;
  mutual_preview?: { clerk_user_id: string; username: string; display_name: string | null; avatar_url: string | null }[];
  badges: ProfileBadge[];
  visited_parks: VisitedPark[];
  hidden_stamps?: HiddenStamps;
  /** Their ranked list, only the parks you can see a visit to. Missing from an older API. */
  favorites?: FavoritePark[];
}

interface MyVisit {
  park_code: string;
  park_name?: string | null;
  states?: string | null;
  park_image_url?: string | null;
  is_bucket_list: boolean;
  visited_date: string | null;
  is_national_park?: boolean;
}

interface Stamp {
  park_code: string;
  name: string;
  states: string;
  image_url: string | null;
  visited_date: string;
  is_national_park: boolean;
}

/** "Maya Rivera" → "Maya R."; falls back to @handle. */
function shortName(p: { display_name: string | null; username: string }) {
  const parts = (p.display_name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return `@${p.username}`;
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

const shortPark = shortParkName;

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getToken } = useAuth();
  const { user: me } = useUser();
  const router = useRouter();
  const T = useColors();
  const isDark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  // The page fills the screen, so it scrolls and takes touches anywhere,
  // but its content is a centered column on iPad, as on You (Dan, Dec 5).
  const winW = useWindowDimensions().width;
  const width = Math.min(winW, YOU_COLUMN);
  const split = winW >= PROFILE_SPLIT_W + H_PAD * 2;
  // The stamp and badge grids: three across in the column, five in the
  // right column of the two.
  const gridW = split ? PROFILE_SPLIT_W - YOU_LEFT_W - YOU_SPLIT_GAP : width - H_PAD * 2;
  const cols = split ? 5 : 3;

  // Opened from a push or a parkquest.me/u link, this can be the first screen
  // on the stack, so back falls back to the Feed.
  const goBack = useCallback(
    () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/feed' as never)),
    [router],
  );

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [person, setPerson] = useState<Person | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [myVisits, setMyVisits] = useState<MyVisit[]>([]);
  const [myBadges, setMyBadges] = useState<Map<string, BadgeCellData>>(new Map());
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('stamps');
  const [stampOpen, setStampOpen] = useState<Stamp | null>(null);
  const [badgeOpen, setBadgeOpen] = useState<ProfileBadge | null>(null);
  const [mutualsOpen, setMutualsOpen] = useState(false);
  const [parksOpen, setParksOpen] = useState<'mine' | 'shared' | 'theirs' | 'theirsAll' | null>(null);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportAfterBlock, setReportAfterBlock] = useState(false);
  // Parks you've added to or taken off your bucket list here, before a reload.
  const [bucketOverrides, setBucketOverrides] = useState<Record<string, boolean>>({});

  const isOwnProfile = me?.id === id;

  const load = useCallback(async () => {
    if (!id) { setNotFound(true); setLoading(false); return; }
    // Only a 404 means there's no such person. Anything else, like having no
    // signal, leaves `person` empty, and the page offers to try again.
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const headers = { Authorization: `Bearer ${tok}` };
      const [res, postsRes, visitsRes, badgesRes] = await Promise.all([
        fetch(`${BASE}/api/profile/${id}`, { headers }),
        fetch(`${BASE}/api/feed?author=${encodeURIComponent(id)}&limit=20`, { headers }),
        fetch(`${BASE}/api/visits`, { headers }),
        fetch(`${BASE}/api/badges`, { headers }),
      ]);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPerson(await res.json());
      if (postsRes.ok) setPosts(await postsRes.json());
      if (visitsRes.ok) setMyVisits(await visitsRes.json());
      if (badgesRes.ok) {
        const { badges } = await badgesRes.json();
        setMyBadges(new Map((badges ?? []).map((b: BadgeCellData) => [b.id, b])));
      }
    } catch {
      // See above.
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const name = person?.display_name ?? person?.username ?? 'Explorer';
  const first = name.split(/\s+/)[0] || name;

  // Their stamps we can see, one per park from its first visit, newest first.
  const stamps = useMemo((): Stamp[] => {
    const byPark = new Map<string, VisitedPark>();
    for (const v of person?.visited_parks ?? []) {
      if (!v.visited_date) continue;
      const cur = byPark.get(v.park_code);
      if (!cur || v.visited_date.localeCompare(cur.visited_date ?? '') < 0) byPark.set(v.park_code, v);
    }
    return [...byPark.values()]
      .map(v => ({
        park_code: v.park_code, name: v.name, states: v.states,
        image_url: v.image_url ?? null, visited_date: v.visited_date!,
        is_national_park: v.is_national_park !== false,
      }))
      .sort((a, b) => b.visited_date.localeCompare(a.visited_date));
  }, [person]);

  const [pickedStamps, setPickedStamps] = useState<StampFilter>('all');
  const stampFilter = stampFilterOptions(stamps) ? pickedStamps : 'all';
  const shownStamps = filterStamps(stamps, stampFilter);
  // Both kinds showing: the other areas' names go quiet, so the National Parks stand out.
  const mixedStamps = stampFilter === 'all' && stampFilterOptions(stamps) !== null;

  // Every park you've been to, and for You and {name}, only the National Parks.
  const mineAll = useMemo(() => new Set(
    myVisits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code),
  ), [myVisits]);
  const mineVisited = useMemo(() => new Set(
    myVisits.filter(v => !v.is_bucket_list && v.visited_date && v.is_national_park !== false).map(v => v.park_code),
  ), [myVisits]);
  const isBucketed = useCallback((code: string) =>
    bucketOverrides[code] ?? myVisits.some(v => v.park_code === code && v.is_bucket_list),
  [bucketOverrides, myVisits]);

  const npStamps = stamps.filter(s => s.is_national_park);
  const shared = npStamps.filter(s => mineVisited.has(s.park_code));
  const theirsOnly = npStamps.filter(s => !mineVisited.has(s.park_code));
  // Your National Parks, one row each from the first visit, newest first, like their stamps.
  const mineParks = useMemo((): Stamp[] => {
    const byPark = new Map<string, Stamp>();
    for (const v of myVisits) {
      if (!v.visited_date || !mineVisited.has(v.park_code) || v.is_bucket_list) continue;
      const cur = byPark.get(v.park_code);
      if (cur && cur.visited_date <= v.visited_date) continue;
      byPark.set(v.park_code, {
        park_code: v.park_code, name: v.park_name ?? v.park_code, states: v.states ?? '',
        image_url: v.park_image_url ?? null, visited_date: v.visited_date, is_national_park: true,
      });
    }
    return [...byPark.values()].sort((a, b) => b.visited_date.localeCompare(a.visited_date));
  }, [myVisits, mineVisited]);
  const firstStamp = stamps.length ? stamps[stamps.length - 1] : null;

  const toggleBucket = useCallback(async (s: Stamp) => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    const next = !isBucketed(s.park_code);
    setBucketOverrides(o => ({ ...o, [s.park_code]: next }));
    try {
      const res = next
        ? await fetch(`${BASE}/api/visits`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ park_code: s.park_code, is_bucket_list: true }),
          })
        // Only parks you haven't visited get here, so this removes just the bucket-list row.
        : await fetch(`${BASE}/api/visits?park_code=${encodeURIComponent(s.park_code)}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${tok}` },
          });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast(next ? `${shortPark(s.name)} added to your bucket list` : 'Removed from your bucket list');
    } catch {
      setBucketOverrides(o => ({ ...o, [s.park_code]: !next }));
      showToast('Could not update your bucket list', 'error');
    }
  }, [isBucketed]);

  // ── Friend button ──────────────────────────────────────────────────────────

  const friendRequest = async (method: 'POST' | 'DELETE') => {
    const tok = await getTokenRef.current();
    if (!tok || !person) return false;
    const res = method === 'POST'
      ? await fetch(`${BASE}/api/friends`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: person.clerk_user_id }),
        })
      : await fetch(`${BASE}/api/friends?userId=${person.clerk_user_id}`, {
          method: 'DELETE', headers: { Authorization: `Bearer ${tok}` },
        });
    return res.ok;
  };

  const setStatus = (status: FriendshipStatus) => setPerson(p => (p ? { ...p, friendship_status: status } : p));

  const runFriend = async (method: 'POST' | 'DELETE', next: FriendshipStatus, toast?: string) => {
    if (friendBusy) return;
    setFriendBusy(true);
    try {
      if (await friendRequest(method)) {
        setStatus(next);
        if (toast) showToast(toast);
        // Becoming friends can open a private passport.
        if (next === 'accepted' && person?.is_locked) load();
      } else {
        Alert.alert('Error', 'Something went wrong. Please try again.');
      }
    } catch {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setFriendBusy(false);
    }
  };

  const onFriendButton = () => {
    if (!person) return;
    switch (person.friendship_status) {
      case 'none':
        runFriend('POST', 'pending_sent', `Friend request sent to ${first}`);
        break;
      case 'pending_sent':
        Alert.alert('Cancel request', `Cancel your friend request to ${name}?`, [
          { text: 'Keep', style: 'cancel' },
          { text: 'Cancel request', style: 'destructive', onPress: () => runFriend('DELETE', 'none') },
        ]);
        break;
      case 'accepted':
        Alert.alert(`Unfriend ${name}?`, "You'll stop seeing each other's friends-only posts. They won't be notified.", [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Unfriend', style: 'destructive', onPress: () => runFriend('DELETE', 'none') },
        ]);
        break;
    }
  };

  // ── Menu ───────────────────────────────────────────────────────────────────

  const sharePassport = async () => {
    if (!person) return;
    try {
      await Share.share({ message: `${name}'s ParkQuest passport: ${profileUrl(person.username)}` });
    } catch { /* dismissed */ }
  };

  const block = () => {
    if (!person || blockBusy) return;
    Alert.alert(
      'Block user',
      `${name} won't be able to see your posts or contact you, and you won't see theirs.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block', style: 'destructive', onPress: async () => {
            setBlockBusy(true);
            const tok = await getTokenRef.current();
            if (!tok) { setBlockBusy(false); return; }
            const res = await fetch(`${BASE}/api/blocks`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: person.clerk_user_id }),
            }).catch(() => null);
            setBlockBusy(false);
            if (res?.ok) {
              emitUserBlocked(person.clerk_user_id);
              Alert.alert('User blocked', `Would you like to also report ${name}?`, [
                { text: 'Not now', style: 'cancel', onPress: goBack },
                { text: 'Report', onPress: () => { setReportAfterBlock(true); setReportOpen(true); } },
              ]);
            } else {
              Alert.alert('Error', 'Could not block this user. Please try again.');
            }
          },
        },
      ],
    );
  };

  const menuInk = isDark ? '#FFFBF1' : '#26231C';

  // ── Render ─────────────────────────────────────────────────────────────────

  const joined = person?.created_at
    ? `Joined ${new Date(person.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
    : '';

  const topBar = (
    <View style={styles.topBar}>
      <GlassButton style={styles.glassBtn} onPress={goBack} accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={22} color={C.ink} />
      </GlassButton>
      <Text style={styles.joined}>{joined}</Text>
      {person && !isOwnProfile ? (
        <MenuView
          onPressAction={({ nativeEvent }) => {
            if (nativeEvent.event === 'share') sharePassport();
            if (nativeEvent.event === 'report') { setReportAfterBlock(false); setReportOpen(true); }
            if (nativeEvent.event === 'block') block();
          }}
          actions={[
            { id: 'share', title: 'Share passport', image: 'square.and.arrow.up', imageColor: menuInk },
            { id: 'report', title: reported ? 'Reported' : 'Report user', image: 'flag', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true, disabled: reported } },
            { id: 'block', title: 'Block user', image: 'person.crop.circle.badge.xmark', imageColor: MENU_DESTRUCTIVE, attributes: { destructive: true, disabled: blockBusy } },
          ]}
        >
          <GlassButton style={styles.glassBtn} accessibilityLabel="More">
            <Ionicons name="ellipsis-horizontal" size={20} color={C.ink} />
          </GlassButton>
        </MenuView>
      ) : (
        <View style={styles.glassBtnSpacer} />
      )}
    </View>
  );

  let body: React.ReactNode;
  if (loading) {
    body = <ActivityIndicator color={T.primary} style={{ marginTop: 80 }} />;
  } else if (notFound) {
    body = <EmptyState icon="person-outline" title="User not found" subtitle="This profile doesn't exist." />;
  } else if (!person) {
    body = <LoadFailed what="this profile" onRetry={() => { setLoading(true); load(); }} />;
  } else {
    const status = person.friendship_status;
    const mutual = person.mutual_preview ?? [];
    const inCommon = friendsInCommon(mutual.map(shortName));
    const locked = !!person.is_locked;
    const cellW = (gridW - 6 * (cols - 1)) / cols;

    // Left: the passport and how you two compare. Right: the tabs, or the
    // private note. One after the other on phones and narrower iPads.
    const left = (
      <>
        <PassportCard
          person={{
            userId: person.clerk_user_id,
            name: person.display_name,
            username: person.username,
            avatarUrl: person.avatar_url,
            joinedAt: person.created_at,
            parksVisited: person.parks_visited,
            parksTotal: person.parks_total,
            areasVisited: person.areas_visited ?? 0,
            badgeCount: person.badges.length,
            firstStamp: firstStamp ? { parkName: shortPark(firstStamp.name), date: firstStamp.visited_date } : null,
          }}
          onShare={sharePassport}
        />

        {!isOwnProfile && (
          status === 'pending_received' ? (
            <View style={styles.friendRow}>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.friendBtn, { flex: 1, backgroundColor: T.primary }]}
                onPress={() => runFriend('POST', 'accepted', `You and ${first} are now friends`)}
                disabled={friendBusy}
                activeOpacity={0.8}
              >
                <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                <Text style={[styles.friendText, { color: '#FFFFFF' }]}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.friendBtn, styles.friendNeutral, { flex: 1 }]}
                onPress={() => runFriend('DELETE', 'none')}
                disabled={friendBusy}
                activeOpacity={0.8}
              >
                <Text style={styles.friendText}>Decline</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity accessibilityRole="button"
              style={[styles.friendBtn, status === 'none' ? { backgroundColor: T.primary } : styles.friendNeutral]}
              onPress={onFriendButton}
              disabled={friendBusy}
              activeOpacity={0.8}
            >
              {friendBusy ? (
                <ActivityIndicator color={status === 'none' ? '#FFFFFF' : T.primary} />
              ) : (
                <>
                  <Ionicons
                    name={status === 'none' ? 'person-add-outline' : 'checkmark'}
                    size={18}
                    color={status === 'none' ? '#FFFFFF' : C.ink}
                  />
                  <Text style={[styles.friendText, status === 'none' && { color: '#FFFFFF' }]}>
                    {status === 'accepted' ? 'Friends' : status === 'pending_sent' ? 'Requested' : 'Add friend'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )
        )}

        {/* Friends in common. Left out entirely when there are none. */}
        {!isOwnProfile && mutual.length > 0 && (
          <TouchableOpacity accessibilityRole="button" accessibilityHint="Shows the friends you have in common" activeOpacity={0.7} style={styles.mutual} onPress={() => setMutualsOpen(true)}>
            <View style={{ flexDirection: 'row' }}>
              {mutual.slice(0, 3).map((m, i) => (
                <View key={m.clerk_user_id} style={[styles.mutualFace, i > 0 && { marginLeft: -8 }]}>
                  <Avatar url={m.avatar_url} name={m.display_name ?? m.username} size={26} />
                </View>
              ))}
            </View>
            <Text style={styles.mutualText} numberOfLines={2}>
              Friends with {inCommon.names}{inCommon.rest}
            </Text>
          </TouchableOpacity>
        )}

        {!locked && (
          <>
            <FavoritesTop
              title={isOwnProfile ? 'Your favorite parks' : `${first}'s favorite parks`}
              favorites={person.favorites ?? []}
              onOpenPark={p => { const s = stamps.find(x => x.park_code === p.park_code); if (s) setStampOpen(s); }}
              onOpenAll={() => setFavoritesOpen(true)}
            />
            {!isOwnProfile && (
              <View style={styles.compare}>
                <Text style={styles.compareTitle}>You and {first}</Text>
                <View style={styles.compareRow}>
                  <TouchableOpacity
                    style={styles.compareCol}
                    disabled={mineParks.length === 0}
                    onPress={() => setParksOpen('mine')}
                    activeOpacity={0.6}
                    hitSlop={COUNT_SLOP}
                    accessibilityRole={mineParks.length ? 'button' : undefined}
                    accessibilityLabel={`Your parks, ${mineVisited.size}`}
                  >
                    <Text style={styles.compareNum}>{mineVisited.size}</Text>
                    <Text style={styles.compareLabel}>Your parks</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.compareCol, styles.compareMid]}
                    disabled={shared.length === 0}
                    onPress={() => setParksOpen('shared')}
                    activeOpacity={0.6}
                    hitSlop={COUNT_SLOP}
                    accessibilityRole={shared.length ? 'button' : undefined}
                    accessibilityLabel={`${shared.length} in common`}
                  >
                    <Text style={[styles.compareNum, { color: C.visited }]}>{shared.length}</Text>
                    <Text style={styles.compareLabel}>In common</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.compareCol}
                    disabled={!person.parks_visited}
                    onPress={() => setParksOpen('theirsAll')}
                    activeOpacity={0.6}
                    hitSlop={COUNT_SLOP}
                    accessibilityRole={person.parks_visited ? 'button' : undefined}
                    accessibilityLabel={`${first}'s parks, ${person.parks_visited}`}
                  >
                    <Text style={styles.compareNum}>{person.parks_visited}</Text>
                    <Text style={styles.compareLabel} numberOfLines={1}>{first}'s parks</Text>
                  </TouchableOpacity>
                </View>
                {shared.length > 0 && (
                  <View style={styles.sharedStamps}>
                    {shared.slice(0, SHARED_SHOWN).map(s => (
                      <TouchableOpacity key={s.park_code} onPress={() => setStampOpen(s)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`${s.name} stamp`}>
                        <ParkStamp
                          parkCode={s.park_code} name={s.name} states={s.states}
                          colorIdx={stampSeed(s.park_code)} size={64} idSuffix="-shared"
                          dark={isDark}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {shared.length > SHARED_SHOWN && (
                  <TouchableOpacity style={styles.seeAll} onPress={() => setParksOpen('shared')} activeOpacity={0.6} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.seeAllText}>See all {shared.length} in common</Text>
                  </TouchableOpacity>
                )}
                {theirsOnly.length > 0 && (
                  <View style={styles.ideas}>
                    <Text style={styles.ideasTitle}>
                      {theirsOnly.length} {theirsOnly.length === 1 ? 'park' : 'parks'} {first}'s been to that you haven't
                    </Text>
                    <Text style={styles.ideasHint}>Tap + to add one to your bucket list</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={styles.ideasScroll}
                      contentContainerStyle={styles.ideasRow}
                    >
                      {theirsOnly.slice(0, IDEAS_SHOWN).map(s => {
                        const added = isBucketed(s.park_code);
                        const img = npsImage(s.image_url);
                        return (
                          <TouchableOpacity
                            key={s.park_code}
                            style={[styles.idea, { backgroundColor: parkColor(s.park_code) }]}
                            activeOpacity={0.85}
                            accessibilityRole="button"
                            accessibilityLabel={`${shortPark(s.name)}, ${statesLabel(s.states)}${added ? ', on your bucket list' : ''}`}
                            {...rowActions([{
                              name: 'bucket',
                              label: added ? 'Remove from your bucket list' : 'Add to your bucket list',
                              run: () => toggleBucket(s),
                            }])}
                            onPress={() => router.push({
                              pathname: '/park/[id]',
                              params: { id: s.park_code, name: s.name, states: s.states, imageUrl: s.image_url ?? '' },
                            } as never)}
                          >
                            {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                            <LinearGradient
                              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']}
                              locations={[0, 0.45, 1]}
                              style={StyleSheet.absoluteFill}
                            />
                            <TouchableOpacity accessibilityRole="button"
                              style={[styles.ideaBtn, { backgroundColor: added ? '#2F7A4A' : 'rgba(18,17,14,0.55)' }]}
                              onPress={() => toggleBucket(s)}
                              hitSlop={6}
                              accessibilityLabel={added ? `Remove ${s.name} from your bucket list` : `Add ${s.name} to your bucket list`}
                            >
                              <Ionicons name={added ? 'checkmark' : 'add'} size={17} color="#FFFFFF" />
                            </TouchableOpacity>
                            <View style={styles.ideaText}>
                              <Text style={styles.ideaName} numberOfLines={2}>{shortPark(s.name)}</Text>
                              <Text style={styles.ideaState} numberOfLines={1}>
                                {statesLabel(s.states, 16)}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                      {theirsOnly.length > 2 && (
                        <TouchableOpacity style={[styles.idea, styles.ideaAll]} onPress={() => setParksOpen('theirs')} activeOpacity={0.7} accessibilityRole="button">
                          <Text style={styles.ideaAllText}>See all {theirsOnly.length}</Text>
                          <Ionicons name="arrow-forward" size={18} color={C.visited} />
                        </TouchableOpacity>
                      )}
                    </ScrollView>
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </>
    );
    const right = locked ? (
      <View style={styles.lockCard}>
        <View style={styles.lockIcon}>
          <Ionicons name="lock-closed-outline" size={22} color={C.inkSoft} />
        </View>
        <Text style={styles.lockTitle}>{first}'s passport is private</Text>
        <Text style={styles.lockBody}>
          Their totals show above. Once you're friends you'll see their stamps, journal and badges.
        </Text>
      </View>
    ) : (
      <>
        <GlassScrubTabs
          segments={[
            { key: 'stamps', label: 'Stamps' },
            { key: 'journal', label: 'Journal' },
            { key: 'badges', label: 'Badges' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'stamps' && (
          stamps.length === 0 ? (
            // Stamps you can't see aren't no stamps (hiddenStamps.ts).
            <Text style={styles.empty}>
              {hiddenStampsLine(first, person.hidden_stamps, person.parks_visited)
                ?? `${first} hasn't stamped any National Parks yet.`}
            </Text>
          ) : (
            <>
              <StampFilterPills stamps={stamps} value={stampFilter} onChange={setPickedStamps} />
              <View style={styles.grid}>
              {shownStamps.map(s => {
                const been = mineAll.has(s.park_code);
                return (
                  <TouchableOpacity accessibilityRole="button" key={s.park_code} style={[styles.cell, { width: cellW }]} onPress={() => setStampOpen(s)} activeOpacity={0.7}>
                    <ParkStamp
                      parkCode={s.park_code} name={s.name} states={s.states}
                      colorIdx={stampSeed(s.park_code)} size={Math.min(92, cellW - 8)} idSuffix="-person"
                      dark={isDark}
                    />
                    <Text style={[styles.cellName, mixedStamps && !s.is_national_park && styles.cellNameQuiet]} numberOfLines={2}>{shortPark(s.name)}</Text>
                    <Text style={[styles.cellSub, been && { color: C.visited }]}>
                      {been ? "You've been" : statesLabel(s.states, 12)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              </View>
              {/* The passport total counts these too, so say why the grid is
                  shorter. Only National Parks are counted. */}
              {stampFilter !== 'other' && (() => {
                const more = hiddenStampsMoreLine(person.hidden_stamps, npStamps.length, person.parks_visited);
                return more ? <Text style={styles.moreHidden}>{more}</Text> : null;
              })()}
            </>
          )
        )}

        {tab === 'journal' && (
          posts.length === 0 ? (
            <Text style={styles.empty}>{first} hasn't shared any posts yet.</Text>
          ) : (
            <View>
              {posts.map(p => (
                <PostCard
                  key={p.id}
                  post={p}
                  myUserId={me?.id ?? ''}
                  myAvatarUrl={me?.imageUrl}
                  myName={me?.fullName ?? me?.username}
                  onDelete={pid => setPosts(list => list.filter(x => x.id !== pid))}
                />
              ))}
            </View>
          )
        )}

        {tab === 'badges' && (
          person.badges.length === 0 ? (
            <Text style={styles.empty}>{first} hasn't earned any badges yet.</Text>
          ) : (
            <View style={styles.grid}>
              {person.badges.map(b => {
                const mine = myBadges.get(b.badge_id);
                return (
                  <TouchableOpacity accessibilityRole="button" key={b.badge_id} style={[styles.cell, { width: cellW }]} onPress={() => setBadgeOpen(b)} activeOpacity={0.7}>
                    <BadgePatch emoji={b.emoji} tier={b.tier} design={b} size={Math.min(86, cellW - 8)} earned />
                    <Text style={[styles.cellName, { fontSize: 13 }]} numberOfLines={2}>{b.name}</Text>
                    {!isOwnProfile && mine && (
                      <Text style={[styles.cellSub, mine.earned && { color: C.visited }]}>{mine.earned ? 'You have it too' : "You don't have this yet"}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )
        )}
      </>
    );
    body = split ? (
      <View style={styles.splitRow}>
        <View style={[styles.splitCol, { width: YOU_LEFT_W }]}>
          <ColumnWidthContext.Provider value={YOU_LEFT_W + CARD_INSET * 2}>{left}</ColumnWidthContext.Provider>
        </View>
        <View style={[styles.splitCol, { flex: 1 }]}>{right}</View>
      </View>
    ) : (
      <>
        {left}
        {right}
      </>
    );
  }

  const openBadgeMine = badgeOpen ? myBadges.get(badgeOpen.badge_id) : undefined;
  const openBadgeData: LightboxBadge | null = badgeOpen ? {
    id: badgeOpen.badge_id,
    name: badgeOpen.name,
    description: badgeOpen.description ?? openBadgeMine?.description ?? null,
    emoji: badgeOpen.emoji,
    tier: badgeOpen.tier,
    level: badgeOpen.level,
    color_family: badgeOpen.color_family,
    icon: badgeOpen.icon,
    earned: true,
    earned_at: badgeOpen.earned_at,
    what_counts: openBadgeMine?.what_counts,
    earned_pct: openBadgeMine?.earned_pct,
  } : null;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.screen}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 40 }]}
        >
          <View style={[styles.column, split && { maxWidth: PROFILE_SPLIT_W }]}>
            {topBar}
            {body}
          </View>
        </ScrollView>
        <TopFade tabBar={false} />
      </View>

      {stampOpen && person && (
        <StampLightbox
          stamp={stampOpen}
          owner={isOwnProfile ? undefined : {
            name: first,
            stampedOn: stampOpen.visited_date,
            youveBeen: mineAll.has(stampOpen.park_code),
            bucketListed: isBucketed(stampOpen.park_code),
            onToggleBucket: () => toggleBucket(stampOpen),
          }}
          onClose={() => setStampOpen(null)}
          onViewPark={() => {
            const s = stampOpen;
            setStampOpen(null);
            router.push({
              pathname: '/park/[id]',
              params: { id: s.park_code, name: s.name, states: s.states, imageUrl: s.image_url ?? '' },
            } as never);
          }}
        />
      )}

      {openBadgeData && (
        <BadgeLightbox
          badge={openBadgeData}
          owner={isOwnProfile ? undefined : {
            name: first,
            youHaveIt: !!openBadgeMine?.earned,
            yours: openBadgeMine && openBadgeMine.progress_target
              ? { have: openBadgeMine.progress_current ?? 0, goal: openBadgeMine.progress_target }
              : null,
          }}
          onClose={() => setBadgeOpen(null)}
        />
      )}

      {mutualsOpen && person?.mutual_preview && (
        <FriendsVisitedSheet friends={person.mutual_preview} title="Friends in common" inCommon onClose={() => setMutualsOpen(false)} />
      )}

      {parksOpen && (
        <ParksSheet
          title={{
            mine: 'Your parks',
            shared: 'Parks in common',
            theirs: `${first}'s been, you haven't`,
            theirsAll: `${first}'s parks`,
          }[parksOpen]}
          parks={{ mine: mineParks, shared, theirs: theirsOnly, theirsAll: npStamps }[parksOpen]}
          bucket={parksOpen === 'theirs' || parksOpen === 'theirsAll' ? { has: isBucketed, toggle: toggleBucket } : undefined}
          visited={parksOpen === 'theirsAll' ? mineVisited : undefined}
          note={parksOpen === 'theirsAll' && person
            // None of theirs to list: say why, as their Stamps tab does.
            ? npStamps.length
              ? hiddenStampsMoreLine(person.hidden_stamps, npStamps.length, person.parks_visited)
              : hiddenStampsLine(first, person.hidden_stamps, person.parks_visited)
            : null}
          onClose={() => setParksOpen(null)}
        />
      )}

      {favoritesOpen && person?.favorites && (
        <ParksSheet
          title={isOwnProfile ? 'Your favorite parks' : `${first}'s favorite parks`}
          parks={person.favorites}
          ranked
          visited={isOwnProfile ? undefined : mineAll}
          onClose={() => setFavoritesOpen(false)}
        />
      )}

      {reportOpen && person ? (
        <ReportSheet
          targetType="user"
          targetId={person.clerk_user_id}
          onClose={() => { setReportOpen(false); if (reportAfterBlock) goBack(); }}
          onSubmitted={() => { setReported(true); Alert.alert('Report submitted', "Thanks — we'll review this."); }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: H_PAD },
  // The You column on iPad; the width on phones.
  column: { width: '100%', maxWidth: YOU_COLUMN, alignSelf: 'center', gap: 14 },
  // iPad, wide: the two columns, each spaced like the single one.
  splitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: YOU_SPLIT_GAP },
  splitCol: { gap: 14 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassBtn: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  glassBtnSpacer: { width: 42, height: 42 },
  joined: { fontSize: 13, fontWeight: '600', color: C.inkMute },

  friendRow: { flexDirection: 'row', gap: 10 },
  friendBtn: {
    minHeight: 46, paddingVertical: 6, borderRadius: 23,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  friendNeutral: { backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  friendText: { fontSize: 16, fontWeight: '700', color: C.ink },

  mutual: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  mutualFace: { borderRadius: 15, borderWidth: 2, borderColor: C.bg },
  mutualText: { flex: 1, fontSize: 13.5, color: C.inkSoft },

  compare: {
    borderRadius: 20, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 16, gap: 14,
  },
  compareTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  compareRow: { flexDirection: 'row' },
  compareCol: { flex: 1, alignItems: 'center' },
  compareMid: { borderLeftWidth: 0.5, borderRightWidth: 0.5, borderColor: C.hairline },
  compareNum: { fontSize: 26, fontWeight: '800', color: C.ink },
  compareLabel: { fontSize: 12.5, color: C.inkMute },
  sharedStamps: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  seeAll: { alignSelf: 'center' },
  seeAllText: { fontSize: 14, fontWeight: '700', color: C.visited },
  ideas: { borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 12 },
  ideasTitle: { fontSize: 14, fontWeight: '700', color: C.ink },
  ideasHint: { fontSize: 12.5, color: C.inkMute, marginTop: 2 },
  ideasScroll: { marginTop: 12, marginHorizontal: -16 },
  ideasRow: { paddingHorizontal: 16, gap: 10 },
  idea: { width: 132, height: 150, borderRadius: 16, overflow: 'hidden' },
  ideaBtn: {
    position: 'absolute', top: 8, right: 8,
    width: 30, height: 30, borderRadius: 15,
    alignItems: 'center', justifyContent: 'center',
  },
  ideaAll: { alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.surfaceAlt },
  ideaAllText: { fontSize: 15, fontWeight: '700', color: C.visited },
  ideaText: { position: 'absolute', left: 10, right: 10, bottom: 9 },
  ideaName: { fontSize: 14, fontWeight: '800', lineHeight: 17, color: '#FFFBF1' },
  ideaState: { fontSize: 11.5, color: 'rgba(255,251,241,0.8)' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 14 },
  cell: { alignItems: 'center', gap: 4 },
  cellName: { fontSize: 12.5, fontWeight: '700', lineHeight: 15, textAlign: 'center', color: C.ink },
  cellNameQuiet: { fontWeight: '500', color: C.inkMute },
  cellSub: { fontSize: 11, fontWeight: '600', color: C.inkMute },
  empty: { paddingVertical: 26, textAlign: 'center', fontSize: 14, color: C.inkMute },
  moreHidden: { paddingTop: 18, textAlign: 'center', fontSize: 13.5, color: C.inkMute },

  lockCard: {
    borderRadius: 20, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center', gap: 8,
  },
  lockIcon: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: C.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  lockTitle: { fontSize: 17, fontWeight: '800', color: C.ink, textAlign: 'center' },
  lockBody: { fontSize: 14, lineHeight: 20, color: C.inkMute, textAlign: 'center', maxWidth: 270 },
});
