import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DeviceEventEmitter, View, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, StyleSheet,
} from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useScrollToTop } from '@react-navigation/native';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { PostCard, type FeedPost } from '@/components/PostCard';
import { GlassButton } from '@/components/GlassButton';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { TopFade } from '@/components/TopFade';
import { CountBadge, NotificationBell } from '@/components/NotificationCenter';
import { usePendingRequestCount } from '@/lib/friendRequests';
import { markFeedSeen } from '@/lib/feedSeen';
import { OfflineBanner } from '@/components/OfflineBanner';
import { STATIC as C, useColors } from '@/lib/palette';
import { useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { useIsOnline } from '@/lib/network';
import { useFeedColumns } from '@/lib/responsive';
import { loadOfflineFeed, saveOfflineFeed } from '@/lib/offlineFeed';
import { onUserBlocked } from '@/lib/blocking';
import { WaitingVisits } from '@/components/WaitingVisits';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// ── Filters ───────────────────────────────────────────────────────────────────
// Everyone or Friends, then the kind of post (v2.1 redesign).

type Scope = 'everyone' | 'friends';
type Kind = 'all' | 'visits' | 'firsts' | 'badges';
const KINDS: { key: Kind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'visits', label: 'Visits' },
  { key: 'firsts', label: 'Firsts' },
  { key: 'badges', label: 'Badges' },
];

/** A first visit to one of the National Parks: the posts with the "First visit" band. */
function isFirstVisitPost(p: FeedPost) {
  return !p.badge_id && !!p.visit_id && Number(p.visit_ordinal) === 1 && !!p.is_national_park;
}

function FilterChip({
  label, active, primary, onPress,
}: { label: string; active: boolean; primary: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.chip, active && [styles.chipActive, { backgroundColor: primary, borderColor: primary }]]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── Skeleton card ─────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <View style={styles.skeleton}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <View style={styles.skeletonAvatar} />
        <View style={{ gap: 6, flex: 1 }}>
          <View style={[styles.skeletonLine, { width: '55%' }]} />
          <View style={[styles.skeletonLine, { width: '35%' }]} />
        </View>
      </View>
      <View style={[styles.skeletonLine, { width: '80%', marginBottom: 6 }]} />
      <View style={[styles.skeletonLine, { width: '60%', marginBottom: 14 }]} />
      <View style={styles.skeletonPhoto} />
    </View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function FeedScreen() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const palette = useColors();
  const insets = useSafeAreaInsets();
  // Under the status bar.
  const topInset = useTopInset();
  const tabBarSpace = useTabBarSpace();

  const [token, setToken]         = useState<string | null>(null);
  const [posts, setPosts]         = useState<FeedPost[]>([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const offsetRef = useRef(0);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 20;
  const [scope, setScope]         = useState<Scope>('everyone');
  const [kind, setKind]           = useState<Kind>('all');
  const [error, setError]         = useState(false);
  const [offlineFetchedAt, setOfflineFetchedAt] = useState<string | null>(null);
  const isOnline = useIsOnline();
  const hasLoadedRef = useRef(false);
  const lastFetchedAtRef = useRef<string | null>(null);

  const flatListRef = useRef<FlatList<FeedPost>>(null);
  useScrollToTop(flatListRef);
  // 2-up at iPad width — a single post's photo filling the whole iPad
  // screen made it impossible to see a full post without scrolling.
  const columns = useFeedColumns();
  const scrollOffsetRef = useRef(0);
  // Clerk tokens expire in ~60s — never stash getToken itself in a dep array
  // (unstable identity has caused runaway re-invocation before), always call
  // through this ref so every fetch gets a fresh token instead of a cached
  // Clerk instance whose identity happens to still match.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  // Guards onEndReached against hammering the same failed request — FlatList
  // can refire onEndReached immediately after a failed page (content height
  // unchanged, still within threshold), so only retry once the user has
  // actually scrolled further than where the last attempt started.
  const lastLoadMoreScrollYRef = useRef(-1);

  const scrollToTop = () => flatListRef.current?.scrollToOffset({ offset: 0, animated: true });

  const loadFeed = useCallback(async (isRefresh = false) => {
    // RefreshControl ends the native spinner unless `refreshing` flips true
    // synchronously inside onRefresh — set it before any await.
    if (isRefresh) {
      setRefreshing(true);
      refreshingRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const tok = await getToken();
    if (tok) setToken(tok);

    const isFirstLoad = !hasLoadedRef.current;

    // Paint whatever's cached instantly instead of blocking on the network —
    // the live fetch below still runs and replaces it once it lands.
    let cache = isFirstLoad ? await loadOfflineFeed() : null;
    if (cache) {
      setPosts(cache.posts);
      setOfflineFetchedAt(isOnline && tok ? null : cache.fetchedAt);
      setLoading(false);
      hasLoadedRef.current = true;
    }

    // No token also covers Clerk still bootstrapping (e.g. offline at
    // startup) — same fallback as being offline: show cache, don't hang
    // waiting on a fetch that needs an Authorization header we don't have.
    if (!isOnline || !tok) {
      if (!hasLoadedRef.current) {
        cache ??= await loadOfflineFeed();
        if (cache) {
          setPosts(cache.posts);
          setOfflineFetchedAt(cache.fetchedAt);
          hasLoadedRef.current = true;
        } else {
          setError(true);
        }
      }
      setLoading(false);
      setRefreshing(false);
      refreshingRef.current = false;
      return;
    }

    if (!isRefresh) setPosts(prev => { if (prev.length === 0) setLoading(true); return prev; });
    setError(false);
    try {
      const [res] = await Promise.all([
        fetch(`${BASE}/api/feed?limit=${PAGE_SIZE}&offset=0`, { headers: { Authorization: `Bearer ${tok}` } }),
        isRefresh ? new Promise<void>(r => setTimeout(r, 700)) : Promise.resolve(),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setPosts(data);
      offsetRef.current = data.length;
      setHasMore(data.length === PAGE_SIZE);
      setOfflineFetchedAt(null);
      hasLoadedRef.current = true;
      lastFetchedAtRef.current = new Date().toISOString();
      saveOfflineFeed(data); // silent background refresh of the offline cache
    } catch (e) {
      console.error('Feed load failed, falling back to offline cache:', e);
      cache ??= await loadOfflineFeed();
      if (cache) {
        setPosts(cache.posts);
        setOfflineFetchedAt(cache.fetchedAt);
        hasLoadedRef.current = true;
      } else if (!hasLoadedRef.current) {
        setError(true);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      refreshingRef.current = false;
    }
  }, [getToken, isOnline]);

  const loadFeedRef = useRef(loadFeed);
  loadFeedRef.current = loadFeed;

  // Infinite scroll — the initial load only ever pulls PAGE_SIZE posts across
  // ALL friends combined, so a single friend's older posts were getting
  // crowded out by everyone else's the moment they scrolled ("Friends" tab
  // just filters this same small batch client-side). Fetch further pages as
  // the list end approaches; the API already supports offset, it just wasn't
  // being used past the first page.
  const loadMoreFeed = useCallback(async () => {
    if (loadingMoreRef.current || refreshingRef.current || !hasMore || !isOnline) return;
    if (scrollOffsetRef.current <= lastLoadMoreScrollYRef.current) return;
    lastLoadMoreScrollYRef.current = scrollOffsetRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const res = await fetch(`${BASE}/api/feed?limit=${PAGE_SIZE}&offset=${offsetRef.current}`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: FeedPost[] = await res.json();
      setPosts(prev => [...prev, ...data]);
      offsetRef.current += data.length;
      setHasMore(data.length === PAGE_SIZE);
    } catch (e) {
      console.error('Feed load-more failed:', e);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, isOnline]);

  useFocusEffect(useCallback(() => { loadFeedRef.current(); }, []));
  // Friends' posts count as seen while the Feed is on screen, through the
  // moment you leave it (the Feed tab's badge; lib/feedSeen.ts).
  useFocusEffect(useCallback(() => {
    markFeedSeen();
    return () => markFeedSeen();
  }, []));

  // React to connectivity changes without waiting for the next focus/tab-press:
  // coming back online quietly refetches (dropping the banner once fresh data
  // lands); going offline mid-session surfaces the banner right away instead of
  // leaving stale posts on screen with no indication they're out of date.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!wasOnlineRef.current && isOnline) {
      loadFeedRef.current();
    } else if (wasOnlineRef.current && !isOnline && hasLoadedRef.current) {
      setOfflineFetchedAt(prev => prev ?? lastFetchedAtRef.current ?? new Date().toISOString());
    }
    wasOnlineRef.current = isOnline;
  }, [isOnline]);

  // Programmatic refresh (tab re-press / wordmark tap). Fabric's begin-refresh
  // jumps the content offset without animation, so animate the pull-down reveal
  // ourselves before flipping `refreshing`, then settle at the spinner's rest
  // position once the native side has applied its own offset.
  const triggerRefresh = useCallback(() => {
    if (refreshingRef.current) return;
    // Fire the haptic + actual refetch immediately — this used to be gated behind
    // the 260ms scroll-reveal animation below, so a second tap on the feed tab
    // looked like it did nothing for a beat before anything happened. The reveal
    // is purely cosmetic and can run in parallel with the real reload instead of
    // in front of it.
    loadFeedRef.current(true);
    const list = flatListRef.current;
    list?.scrollToOffset({ offset: 0, animated: false });
    list?.scrollToOffset({ offset: -70, animated: true });
    setTimeout(() => flatListRef.current?.scrollToOffset({ offset: -60, animated: true }), 380);
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('feedTabPress', triggerRefresh);
    return () => sub.remove();
  }, [triggerRefresh]);

  const handleDelete = useCallback((id: number) => {
    setPosts(prev => prev.filter(p => p.id !== id));
  }, []);

  const handleParkPress = useCallback((code: string, seed?: { name: string; states: string; imageUrl: string | null }) => {
    router.push(seed
      ? { pathname: '/park/[id]', params: { id: code, name: seed.name, states: seed.states, imageUrl: seed.imageUrl ?? '' } } as never
      : `/park/${code}` as never);
  }, [router]);

  // Stable identity — FlatList's CellRenderer shallow-compares renderItem
  // (among other props) to decide whether to re-render a cell. An inline
  // arrow here would get a new identity every FeedScreen render, forcing
  // every mounted cell to re-render regardless of whether its own post data
  // changed, which is exactly what defeats PostCard's memoization below.
  const renderPost = useCallback(({ item }: { item: FeedPost }) =>
    token ? (
      // Fixed '50%' (not flex:1) so a trailing lone post in an odd-count,
      // 2-column grid stays column-width instead of stretching full-row.
      // Each cell's own side padding makes the gap between the columns, and
      // gridRow pulls the row out by the same amount, so the middle gap
      // matches the list's outer padding.
      <View style={columns === 2 ? styles.gridCell : undefined}>
        <PostCard
          post={item}
          myUserId={user?.id ?? ''}
          myAvatarUrl={user?.imageUrl}
          myName={user?.fullName ?? user?.username}
          onDelete={handleDelete}
          onParkPress={handleParkPress}
        />
      </View>
    ) : null,
  [token, user, handleDelete, handleParkPress, columns]);

  // Blocking a user should hide their posts from the feed instantly, without
  // waiting on a refetch.
  useEffect(() => {
    const unsubscribe = onUserBlocked(blockedId => {
      setPosts(prev => prev.filter(p => p.clerk_user_id !== blockedId));
    });
    return unsubscribe;
  }, []);

  // Memoized — pagination now churns `posts` far more often than before
  // (a new page appended per scroll), and an unmemoized filter here handed
  // FlatList a new `data` array reference on every render, forcing it to
  // re-render every mounted cell regardless of whether that cell's post
  // actually changed.
  const myId = user?.id;
  const filtered = useMemo(() => posts.filter(p =>
    // Friends includes your own posts.
    (scope === 'everyone' || p.is_friend_post || p.clerk_user_id === myId) && (
      kind === 'visits' ? !!p.visit_id :
      kind === 'firsts' ? isFirstVisitPost(p) :
      kind === 'badges' ? !!p.badge_id :
      true
    )
  ), [posts, scope, kind, myId]);

  // Friends opens inside the Feed tab (Dan, Dec 4), so back comes here.
  const openPeople = useCallback(() => {
    router.push('/(tabs)/feed/friends' as never);
  }, [router]);
  const pendingRequests = usePendingRequestCount();

  // ── Header component ──────────────────────────────────────────────────────

  // "The feed / Out there" with People and the bell, in the page (it
  // scrolls away), then the filters. TopFade keeps the top clear of the
  // status bar.
  const ListHeader = (
    <View style={[styles.header, { paddingTop: topInset + 13 }]}>
      <View style={styles.headerTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>The feed</Text>
          <Text accessibilityRole="header" style={styles.title}>Out there</Text>
        </View>
        {/* The count of friend requests waiting sits on the button's corner,
            outside the glass (which clips). */}
        <View>
          <GlassButton
            style={styles.peopleBtn}
            onPress={openPeople}
            accessibilityLabel={pendingRequests ? `People, ${pendingRequests} friend ${pendingRequests === 1 ? 'request' : 'requests'}` : 'People'}
          >
            <Ionicons name="person-add-outline" size={16} color={C.ink} />
            <Text style={styles.peopleText}>People</Text>
          </GlassButton>
          {pendingRequests > 0 && (
            <CountBadge count={pendingRequests} style={{ top: -5.5, right: -5.5 }} />
          )}
        </View>
        <NotificationBell style={styles.iconBtn} />
      </View>

      {offlineFetchedAt && (
        // The list already insets its content 16px, so cancel the banner's
        // own side margin to keep it flush with the post cards.
        <OfflineBanner fetchedAt={offlineFetchedAt} noun="posts" style={{ marginHorizontal: 0, marginTop: 12 }} />
      )}

      {/* Your visits stamped with no signal, until they post (lib/outbox.ts). */}
      <WaitingVisits style={{ marginTop: 12 }} />

      {posts.length > 0 && (
        <View style={styles.filters}>
          <GlassScrubTabs
            segments={[{ key: 'everyone', label: 'Everyone' }, { key: 'friends', label: 'Friends' }]}
            active={scope}
            onChange={setScope}
          />
          <View style={styles.chips}>
            {KINDS.map(k => (
              <FilterChip
                key={k.key}
                label={k.label}
                active={kind === k.key}
                primary={palette.primary}
                onPress={() => setKind(k.key)}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );

  // ── Footer component ──────────────────────────────────────────────────────

  const ListFooter = filtered.length > 0 && !loading ? (
    loadingMore ? (
      <ActivityIndicator style={{ paddingVertical: 20 }} color={palette.primary} />
    ) : !hasMore ? (
      <Text style={styles.endOfFeed}>You're all caught up</Text>
    ) : null
  ) : null;

  // ── Empty / loading state ─────────────────────────────────────────────────

  // Laid out like the posts: two columns on iPad (useFeedColumns), in the
  // same half-width cells and 16pt row gap, so the cards don't stretch across.
  const ListEmpty = loading ? (
    columns === 2 ? (
      <View style={styles.loadingGrid}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={styles.gridCell}><SkeletonCard /></View>
        ))}
      </View>
    ) : (
      <View style={styles.loadingContainer}>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </View>
    )
  ) : error ? (
    <View style={styles.emptyContainer}>
      <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} />
      <Text style={[styles.emptyTitle, { marginTop: 8 }]}>Failed to load</Text>
      <TouchableOpacity accessibilityRole="button"
        onPress={() => loadFeed()}
        style={{ marginTop: 4, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: palette.primary, borderRadius: 12 }}
      >
        <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: 14 }}>Retry</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>{scope === 'friends' ? '⛰️' : '🌲'}</Text>
      <Text style={styles.emptyTitle}>
        {posts.length === 0
          ? 'No posts yet'
          : kind === 'all' ? 'No posts from friends yet' : `No ${KINDS.find(k => k.key === kind)?.label.toLowerCase()} here yet`}
      </Text>
      <Text style={styles.emptyBody}>
        {posts.length === 0
          ? 'Log a visit or add friends to see activity here.'
          : 'Try switching the filter above.'}
      </Text>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList<FeedPost>
        // FlatList throws if numColumns changes on an already-mounted
        // instance ("Changing numColumns on the fly is not supported") —
        // keying on it forces a clean remount instead, which matters here
        // since useFeedColumns is width-reactive (iPad Split View resize).
        key={`feed-cols-${columns}`}
        ref={flatListRef}
        data={loading ? [] : filtered}
        keyExtractor={item => String(item.id)}
        renderItem={renderPost}
        numColumns={columns}
        columnWrapperStyle={columns === 2 ? styles.gridRow : undefined}
        ListHeaderComponent={ListHeader}
        ListFooterComponent={ListFooter}
        ListEmptyComponent={ListEmpty}
        onEndReached={loadMoreFeed}
        onEndReachedThreshold={0.6}
        // The list itself runs the full screen height (no marginTop) and
        // carries the top bar's height as content padding instead, so posts
        // scroll up underneath the bar's blur the same way the profile page's
        // content does, rather than being clipped at its bottom edge.
        contentContainerStyle={[styles.listContent, { paddingBottom: tabBarSpace + 8 }]}
        showsVerticalScrollIndicator={false}
        onScroll={e => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadFeed(true)}
            tintColor={palette.primary}
            // Below the status bar and the top fade.
            progressViewOffset={topInset}
          />
        }
        // NOT removeClippedSubviews — this crashed in production:
        // -[AIRMap insertReactSubview:atIndex:]: object cannot be nil, inside
        // RCTLegacyViewManagerInteropComponentView's finalizeUpdates. Posts
        // with an attached GPX hike rendered a react-native-maps MapView
        // (HikeStatsCard; since Dec 18 a drawn route slide instead, but keep
        // this off); react-native-maps still runs through RN's legacy-
        // view-manager compatibility shim under Fabric, and that shim is a
        // documented source of exactly this crash when the native view it's
        // mid-mutation on gets torn down by clipping — removeClippedSubviews
        // yanking an off-screen cell's native views while a pending Fabric
        // mutation still targets that MapView. windowSize/maxToRenderPerBatch
        // below are a different, unrelated axis of virtualization (render
        // scheduling, not native view removal) and don't share this risk.
        windowSize={5}
        maxToRenderPerBatch={3}
      />

      <TopFade />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

// The list's side padding, and the gap between the two iPad columns.
const GRID_GAP = 16;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  listContent: {
    paddingHorizontal: GRID_GAP,
    paddingBottom: 32,
  },
  // iPad 2-column grid: half-width cells, each padded by half the gap, in a
  // row pulled out by that same half. Every gap (sidebar to the first column,
  // between the columns, the last column to the screen edge) then equals
  // listContent's 16pt side padding.
  gridRow: {
    marginHorizontal: -GRID_GAP / 2,
  },
  gridCell: {
    width: '50%',
    paddingHorizontal: GRID_GAP / 2,
  },

  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Header — same type as the You page's "Your passport / You".
  header: {
    paddingBottom: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 4,
  },
  eyebrow: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  title: {
    fontSize: 31, fontWeight: '800', color: C.ink,
    letterSpacing: -0.9, lineHeight: 35,
  },
  // As tall as the round buttons beside it (ROUND_SIZE).
  peopleBtn: {
    minHeight: 44, paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  peopleText: { fontSize: 13, fontWeight: '700', color: C.ink },
  filters: {
    gap: 10,
    marginTop: 14,
  },
  chips: {
    flexDirection: 'row', gap: 6,
  },
  chip: {
    paddingHorizontal: 13, paddingVertical: 6,
    borderRadius: 100, borderWidth: 0.5, borderColor: C.hairline,
    backgroundColor: C.surface,
  },
  chipActive: {},
  chipText: {
    fontSize: 13, fontWeight: '600', color: C.inkSoft,
  },
  chipTextActive: {
    color: C.onPrimary,
  },

  // Footer
  endOfFeed: {
    textAlign: 'center', paddingVertical: 20,
    fontSize: 13, color: C.inkMute,
  },

  // Empty state
  loadingContainer: { gap: 12 },
  loadingGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -GRID_GAP / 2, rowGap: 16 },
  emptyContainer: {
    alignItems: 'center', paddingTop: 60, paddingHorizontal: 32, gap: 8,
  },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: {
    fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'center',
  },
  emptyBody: {
    fontSize: 13, color: C.inkMute, textAlign: 'center', lineHeight: 19,
  },

  // Skeleton
  skeleton: {
    backgroundColor: C.surface, borderRadius: 16,
    borderWidth: 0.5, borderColor: C.hairline,
    padding: 18, overflow: 'hidden',
  },
  skeletonAvatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: C.surfaceAlt,
  },
  skeletonLine: {
    height: 12, borderRadius: 6, backgroundColor: C.surfaceAlt,
  },
  skeletonPhoto: {
    height: 200, borderRadius: 10, backgroundColor: C.surfaceAlt,
  },
});
