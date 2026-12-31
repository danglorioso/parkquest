import { NATIONAL_PARK_COUNT, shortParkName } from '@parkquest/types';
import {
  ActivityIndicator, Alert, RefreshControl, ScrollView, Share,
  StyleSheet, TextInput, TouchableOpacity, View,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { Avatar } from '@/components/Avatar';
import { rowActions } from '@/lib/a11y';
import { TeamStar } from '@/components/AdminStar';
import { GlassButton } from '@/components/GlassButton';
import { LoadFailed } from '@/components/LoadFailed';
import { TopFade } from '@/components/TopFade';
import { STATIC as C, useColors } from '@/lib/palette';
import { relTime } from '@/lib/dates';
import { showToast } from '@/lib/toast';
import { useCardScale, useLargeText } from '@/lib/responsive';
import { setPendingRequestCount } from '@/lib/friendRequests';

// Friends (v2.1 redesign): back and Invite, "Your people / Friends" with the
// counts, a search field (filters your friends and finds anyone by name or
// @handle), then Requests, People you may know, and Your friends sorted by
// latest activity. Pull to refresh. Swipe a friend left, or long-press, to
// unfriend.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const RED = '#E5484D';
const MAX_SUGGESTIONS = 8;
const SUGGEST_W = 156;
const INVITE_URL = 'https://parkquest.me/download';

// ── Types ─────────────────────────────────────────────────────────────────────

interface FriendUser {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  friends_since: string | null;
  parks_visited?: number;
  parks_total?: number;
  latest?: { park_name: string; logged_at: string | null; visited_date: string | null; end_date: string | null } | null;
}

interface PendingUser {
  friendship_id: number;
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  requested_at: string | null;
  shared_parks?: number;
  mutual_friends?: number;
  mutual_friend?: { username: string; display_name: string | null } | null;
}

interface SuggestedUser {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  mutual_friends: number;
  shared_parks: number;
  visit_count: number;
}

interface SearchUser {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const nameOf = (u: { display_name: string | null; username: string | null }) =>
  u.display_name || (u.username ? `@${u.username}` : 'Explorer');

/** "Maya Rivera" → "Maya R." */
function shortName(u: { display_name: string | null; username: string | null }) {
  const parts = (u.display_name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return u.username ? `@${u.username}` : 'a friend';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

const shortPark = shortParkName;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const DAY = 86400000;

/** "In Grand Teton now" while a visit is happening, else "Logged Olympic · 2d". */
function activityLine(f: FriendUser): { text: string; live: boolean } {
  const l = f.latest;
  if (!l) {
    return {
      text: f.friends_since
        ? `Friends since ${new Date(f.friends_since).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
        : 'No visits shared yet',
      live: false,
    };
  }
  const now = Date.now();
  const start = l.visited_date ? new Date(l.visited_date).getTime() : NaN;
  const end = l.end_date ? new Date(l.end_date).getTime() + DAY : start + DAY;
  if (start <= now && now < end) return { text: `In ${shortPark(l.park_name)} now`, live: true };
  return { text: `Logged ${shortPark(l.park_name)}${l.logged_at ? ` · ${relTime(l.logged_at)}` : ''}`, live: false };
}

function requestReason(r: PendingUser) {
  const bits: string[] = [];
  if (r.shared_parks) bits.push(`${plural(r.shared_parks, 'park')} in common`);
  if (r.mutual_friend) {
    const more = (r.mutual_friends ?? 1) - 1;
    bits.push(`Friends with ${shortName(r.mutual_friend)}${more > 0 ? ` and ${plural(more, 'other')}` : ''}`);
  }
  return bits.join(' · ') || 'Wants to be friends';
}

function suggestionReason(u: SuggestedUser) {
  const bits: string[] = [];
  if (u.mutual_friends) bits.push(`${plural(u.mutual_friends, 'friend')} in common`);
  if (u.shared_parks) bits.push(`${plural(u.shared_parks, 'park')} in common`);
  if (bits.length === 0 && u.visit_count) bits.push(`${plural(u.visit_count, 'park')} visited`);
  return bits.join(' · ') || 'New to ParkQuest';
}

// ── Friend row: swipe left or long-press to unfriend ─────────────────────────

function FriendRow({ friend, onOpen, onUnfriend }: {
  friend: FriendUser;
  onOpen: () => void;
  onUnfriend: (close: () => void) => void;
}) {
  const ref = useRef<SwipeableMethods>(null);
  const close = () => ref.current?.close();
  const act = activityLine(friend);
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <TouchableOpacity accessibilityRole="button" style={styles.unfriendAction} onPress={() => onUnfriend(close)} activeOpacity={0.8}>
          <Ionicons name="person-remove-outline" size={18} color="#FFFFFF" />
          <Text style={styles.unfriendText}>Unfriend</Text>
        </TouchableOpacity>
      )}
    >
      {/* Long-press goes straight to the Unfriend confirm. It used to open a
          native long-press menu (MenuView) wrapped around the row, and with it
          a tap on the row didn't open the profile (tester, Dec 18). */}
      <TouchableOpacity
        style={styles.friendRow}
        onPress={onOpen}
        onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); onUnfriend(close); }}
        delayLongPress={450}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityHint="Opens their profile"
        {...rowActions([{ name: 'unfriend', label: 'Unfriend', run: () => onUnfriend(close) }])}
      >
        <Avatar url={friend.avatar_url} name={nameOf(friend)} size={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.friendTop}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
              <Text style={[styles.friendName, { flexShrink: 1 }]} numberOfLines={1}>{nameOf(friend)}</Text>
              <TeamStar id={friend.clerk_user_id} username={friend.username} size={14} />
            </View>
            {friend.parks_visited != null && (
              <Text style={styles.friendCount}>{friend.parks_visited} of {friend.parks_total || NATIONAL_PARK_COUNT}</Text>
            )}
          </View>
          <Text style={[styles.friendAct, act.live && { color: C.visited, fontWeight: '600' }]} numberOfLines={1}>
            {act.text}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
      </TouchableOpacity>
    </ReanimatedSwipeable>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function FriendsScreen() {
  const { getToken } = useAuth();
  const router = useRouter();
  const T = useColors();
  // People-you-may-know cards widen at the larger text sizes, and names
  // get a second line at the accessibility ones.
  const suggestW = SUGGEST_W * useCardScale();
  const nameLines = useLargeText() ? 2 : 1;
  // Under the status bar.
  const topInset = useTopInset();
  const tabBarSpace = useTabBarSpace();

  const [friends,   setFriends]   = useState<FriendUser[] | null>(null);
  const [incoming,  setIncoming]  = useState<PendingUser[]>([]);
  const [outgoing,  setOutgoing]  = useState<PendingUser[]>([]);
  const [suggested, setSuggested] = useState<SuggestedUser[]>([]);
  const [hidden,    setHidden]    = useState<Set<string>>(new Set());
  const [sent,      setSent]      = useState<Set<string>>(new Set());
  const [busy,      setBusy]      = useState<Set<string>>(new Set());
  const [handled,   setHandled]   = useState<Set<number>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  // Set when the friends list couldn't be loaded, for example with no signal.
  const [failed,    setFailed]    = useState(false);

  const [query,     setQuery]     = useState('');
  const [results,   setResults]   = useState<SearchUser[]>([]);
  const [searching, setSearching] = useState(false);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Null is a request that failed: whatever was loaded before stays, rather
  // than turning into an empty list. True when the friends list loaded.
  const loadAll = useCallback(async (): Promise<boolean> => {
    const tok = await getTokenRef.current().catch(() => null);
    if (!tok) { setFailed(true); return false; }
    const h = { Authorization: `Bearer ${tok}` };
    const get = (path: string) => fetch(`${BASE}${path}`, { headers: h }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const [fr, inc, out, sug] = await Promise.all([
      get('/api/friends?type=friends'),
      get('/api/friends?type=pending_incoming'),
      get('/api/friends?type=pending_outgoing'),
      get(`/api/users/suggestions?limit=${MAX_SUGGESTIONS}`),
    ]);
    if (Array.isArray(fr)) setFriends(fr);
    if (Array.isArray(inc)) setIncoming(inc);
    if (Array.isArray(out)) setOutgoing(out);
    if (Array.isArray(sug)) setSuggested(sug);
    setFailed(!Array.isArray(fr));
    return Array.isArray(fr);
  }, []);

  useFocusEffect(useCallback(() => { loadAll(); }, [loadAll]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const ok = await loadAll();
    setRefreshing(false);
    if (ok) showToast('Up to date');
    else showToast('Couldn’t refresh your friends', 'error');
  }, [loadAll]);

  // Anyone by name or @handle, while typing.
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    const q = query.trim();
    if (!q) { setResults([]); setSearching(false); return; }
    setSearching(true);
    debounce.current = setTimeout(async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const r = await fetch(`${BASE}/api/users?search=${encodeURIComponent(q)}&limit=12`, {
          headers: { Authorization: `Bearer ${tok}` },
        });
        setResults(r.ok ? await r.json() : []);
      } catch { /* keep the last results */ }
      finally { setSearching(false); }
    }, 280);
    return () => { if (debounce.current) clearTimeout(debounce.current); };
  }, [query]);

  const withBusy = async (key: string, fn: () => Promise<void>) => {
    if (busy.has(key)) return;
    setBusy(s => new Set(s).add(key));
    try { await fn(); } finally { setBusy(s => { const n = new Set(s); n.delete(key); return n; }); }
  };

  const authed = async (path: string, init: RequestInit) => {
    const tok = await getTokenRef.current();
    if (!tok) return null;
    return fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    }).catch(() => null);
  };

  const addFriend = (userId: string) => withBusy(userId, async () => {
    const res = await authed('/api/friends', { method: 'POST', body: JSON.stringify({ userId }) });
    if (res?.ok) setSent(s => new Set(s).add(userId));
    else Alert.alert('Error', 'Could not send the request. Try again.');
  });

  const respond = (r: PendingUser, action: 'accept' | 'reject') => withBusy(`req-${r.friendship_id}`, async () => {
    const res = await authed('/api/friends', {
      method: 'PATCH', body: JSON.stringify({ friendshipId: r.friendship_id, action }),
    });
    if (!res?.ok) { Alert.alert('Error', 'Something went wrong. Try again.'); return; }
    setHandled(s => new Set(s).add(r.friendship_id));
    if (action === 'accept') {
      showToast(`You and ${nameOf(r).split(' ')[0]} are now friends`);
      loadAll();
    }
  });

  const unfriend = (f: FriendUser, close: () => void) => {
    Alert.alert(
      `Unfriend ${nameOf(f)}?`,
      "You'll stop seeing each other's friends-only posts. They won't be notified.",
      [
        { text: 'Cancel', style: 'cancel', onPress: close },
        {
          text: 'Unfriend', style: 'destructive',
          onPress: () => withBusy(f.clerk_user_id, async () => {
            const res = await authed(`/api/friends?userId=${f.clerk_user_id}`, { method: 'DELETE' });
            if (res?.ok) setFriends(list => (list ?? []).filter(x => x.clerk_user_id !== f.clerk_user_id));
            else { close(); Alert.alert('Error', 'Could not unfriend. Try again.'); }
          }),
        },
      ],
    );
  };

  const invite = async () => {
    try {
      await Share.share({ message: `I've been using ParkQuest to log my national park trips. Come join me: ${INVITE_URL}` });
    } catch { /* dismissed */ }
  };

  const openProfile = (id: string) => router.push(`/user/${id}` as never);

  // ── Derived ────────────────────────────────────────────────────────────────

  const q = query.trim().toLowerCase();
  const friendIds = useMemo(() => new Set((friends ?? []).map(f => f.clerk_user_id)), [friends]);
  const outgoingIds = useMemo(() => new Set(outgoing.map(o => o.clerk_user_id)), [outgoing]);
  const requests = incoming.filter(r => !handled.has(r.friendship_id));
  // Keeps the Feed tab's dot and the People count in step with this list.
  useEffect(() => {
    if (friends !== null) setPendingRequestCount(requests.length);
  }, [friends, requests.length]);

  // Most recent activity first; friends with none, by name.
  const sortedFriends = useMemo(() => [...(friends ?? [])].sort((a, b) => {
    const at = a.latest?.logged_at ?? '', bt = b.latest?.logged_at ?? '';
    if (at !== bt) return bt.localeCompare(at);
    return nameOf(a).localeCompare(nameOf(b));
  }), [friends]);
  const shownFriends = q
    ? sortedFriends.filter(f => `${f.display_name ?? ''} ${f.username}`.toLowerCase().includes(q))
    : sortedFriends;
  const people = results.filter(u => !friendIds.has(u.clerk_user_id));
  const suggestions = suggested.filter(u => !hidden.has(u.clerk_user_id) && !friendIds.has(u.clerk_user_id));
  const waiting = new Set([...outgoingIds, ...sent]).size;

  const countLine = friends == null ? ' ' : [
    plural(friends.length, 'friend'),
    requests.length ? plural(requests.length, 'request') : null,
  ].filter(Boolean).join(' · ');

  // VoiceOver: a person's row or card opens their profile; Add friend (and
  // Hide, on a suggestion) are actions on it.
  const personA11y = (u: { clerk_user_id: string }, label: string, hide?: () => void) => {
    const requested = sent.has(u.clerk_user_id) || outgoingIds.has(u.clerk_user_id);
    return {
      accessibilityRole: 'button' as const,
      accessibilityLabel: requested ? `${label}, friend request sent` : label,
      ...rowActions([
        !requested && !busy.has(u.clerk_user_id) && { name: 'add', label: 'Add friend', run: () => addFriend(u.clerk_user_id) },
        hide && { name: 'hide', label: 'Hide', run: hide },
      ]),
    };
  };

  const pill = (userId: string) => {
    const requested = sent.has(userId) || outgoingIds.has(userId);
    return (
      <TouchableOpacity accessibilityRole="button"
        style={[styles.addPill, requested ? styles.addPillDone : { backgroundColor: T.primary }]}
        onPress={() => !requested && addFriend(userId)}
        disabled={requested || busy.has(userId)}
        activeOpacity={0.8}
      >
        {busy.has(userId)
          ? <ActivityIndicator size="small" color={requested ? C.inkMute : '#FFFFFF'} />
          : <Text style={[styles.addPillText, requested && { color: C.inkSoft }]}>{requested ? 'Requested' : 'Add friend'}</Text>}
      </TouchableOpacity>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.screen}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: topInset + 6, paddingBottom: tabBarSpace + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={T.primary}
              title="Checking for new friends…"
              titleColor={T.primary}
              progressViewOffset={topInset}
            />
          }
        >
          <View style={styles.column}>
            <View style={styles.topBar}>
              <GlassButton style={styles.glassBtn} onPress={() => router.back()} accessibilityLabel="Back">
                <Ionicons name="chevron-back" size={22} color={C.ink} />
              </GlassButton>
              <GlassButton style={styles.invite} onPress={invite}>
                <Ionicons name="share-outline" size={16} color={C.ink} />
                <Text style={styles.inviteText}>Invite</Text>
              </GlassButton>
            </View>

            <View>
              <Text style={styles.eyebrow}>Your people</Text>
              <Text style={styles.title} accessibilityRole="header">Friends</Text>
              <Text style={styles.countLine}>{countLine}</Text>
            </View>

            <View style={styles.search}>
              <Ionicons name="search" size={17} color={C.inkMute} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search friends or find people"
                placeholderTextColor={C.inkMute}
                style={styles.searchInput}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="search"
              />
            </View>

            {!q && requests.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">Requests</Text>
                  <View style={styles.redCount}><Text style={styles.redCountText}>{requests.length}</Text></View>
                </View>
                {requests.map(r => (
                  <View key={r.friendship_id} style={styles.requestCard}>
                    <TouchableOpacity accessibilityRole="button" style={styles.requestWho} onPress={() => openProfile(r.clerk_user_id)} activeOpacity={0.7}>
                      <Avatar url={r.avatar_url} name={nameOf(r)} size={48} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Text style={[styles.requestName, { flexShrink: 1 }]} numberOfLines={1}>{nameOf(r)}</Text>
                          <TeamStar id={r.clerk_user_id} username={r.username} size={14} />
                        </View>
                        <Text style={styles.handle} numberOfLines={1}>@{r.username}</Text>
                        <Text style={styles.reason} numberOfLines={2}>{requestReason(r)}</Text>
                      </View>
                    </TouchableOpacity>
                    <View style={styles.requestBtns}>
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.requestBtn, styles.neutralBtn]}
                        onPress={() => respond(r, 'reject')}
                        disabled={busy.has(`req-${r.friendship_id}`)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.requestBtnText}>Decline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity accessibilityRole="button"
                        style={[styles.requestBtn, { backgroundColor: T.primary }]}
                        onPress={() => respond(r, 'accept')}
                        disabled={busy.has(`req-${r.friendship_id}`)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.requestBtnText, { color: '#FFFFFF' }]}>Accept</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {!q && suggestions.length > 0 && (
              <View style={styles.section}>
                <View style={[styles.sectionHead, { justifyContent: 'space-between', alignItems: 'baseline' }]}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">People you may know</Text>
                  {waiting > 0 && <Text style={styles.sentLine}>Sent · {waiting} waiting</Text>}
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.suggestScroll}
                  contentContainerStyle={styles.suggestRow}
                >
                  {suggestions.map(u => (
                    <TouchableOpacity
                      key={u.clerk_user_id}
                      style={[styles.suggestCard, { width: suggestW }]}
                      onPress={() => openProfile(u.clerk_user_id)}
                      activeOpacity={0.8}
                      {...personA11y(u, `${nameOf(u)}, ${suggestionReason(u)}`, () => setHidden(s => new Set(s).add(u.clerk_user_id)))}
                    >
                      <TouchableOpacity accessibilityRole="button"
                        style={styles.suggestHide}
                        onPress={() => setHidden(s => new Set(s).add(u.clerk_user_id))}
                        hitSlop={8}
                        accessibilityLabel={`Hide ${nameOf(u)}`}
                      >
                        <Ionicons name="close" size={16} color={C.inkMute} />
                      </TouchableOpacity>
                      <Avatar url={u.avatar_url} name={nameOf(u)} size={60} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center', alignSelf: 'stretch' }}>
                        <Text style={[styles.suggestName, { flexShrink: 1 }]} numberOfLines={nameLines}>{nameOf(u)}</Text>
                        <TeamStar id={u.clerk_user_id} username={u.username} size={13} />
                      </View>
                      <Text style={styles.suggestReason} numberOfLines={2}>{suggestionReason(u)}</Text>
                      {pill(u.clerk_user_id)}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {q.length > 0 && (people.length > 0 || searching) && (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle} accessibilityRole="header">People</Text>
                  {searching && <ActivityIndicator size="small" color={C.inkMute} />}
                </View>
                {people.map(u => (
                  <TouchableOpacity
                    key={u.clerk_user_id}
                    style={styles.personRow}
                    onPress={() => openProfile(u.clerk_user_id)}
                    activeOpacity={0.7}
                    {...personA11y(u, `${nameOf(u)}, @${u.username}`)}
                  >
                    <Avatar url={u.avatar_url} name={nameOf(u)} size={42} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.friendName} numberOfLines={1}>{nameOf(u)}</Text>
                      <Text style={styles.handle} numberOfLines={1}>@{u.username}</Text>
                    </View>
                    <View style={{ width: 110 }}>{pill(u.clerk_user_id)}</View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View>
              <Text style={[styles.sectionTitle, { marginBottom: 4 }]} accessibilityRole="header">Your friends</Text>
              {friends == null && failed ? (
                <LoadFailed what="your friends" onRetry={() => { setFailed(false); loadAll(); }} />
              ) : friends == null ? (
                <ActivityIndicator color={T.primary} style={{ marginTop: 20 }} />
              ) : shownFriends.length === 0 ? (
                <Text style={styles.none}>
                  {q ? `No friends match “${query.trim()}”` : 'No friends yet. Search above or add someone you may know.'}
                </Text>
              ) : (
                shownFriends.map(f => (
                  <FriendRow
                    key={f.clerk_user_id}
                    friend={f}
                    onOpen={() => openProfile(f.clerk_user_id)}
                    onUnfriend={close => unfriend(f, close)}
                  />
                ))
              )}
            </View>
          </View>
        </ScrollView>
        <TopFade />
      </View>
    </>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  // iPad: one centered 720pt column.
  // Full width on iPad like the other pages (Dan, Dec 4).
  column: { paddingHorizontal: 16, gap: 16 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassBtn: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  invite: {
    height: 44, paddingHorizontal: 14, borderRadius: 22, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  inviteText: { fontSize: 13.5, fontWeight: '700', color: C.ink },

  eyebrow: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  title: { fontSize: 31, fontWeight: '800', letterSpacing: -0.9, lineHeight: 35, color: C.ink },
  countLine: { fontSize: 14, color: C.inkMute, marginTop: 4 },

  search: {
    height: 44, borderRadius: 14, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', gap: 9,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, padding: 0 },

  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  redCount: {
    minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10,
    backgroundColor: RED, alignItems: 'center', justifyContent: 'center',
  },
  redCountText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  requestCard: {
    borderRadius: 20, padding: 14, gap: 12,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  requestWho: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  requestName: { fontSize: 16, fontWeight: '700', color: C.ink },
  handle: { fontSize: 13, color: C.inkMute },
  reason: { fontSize: 12.5, color: C.inkSoft, marginTop: 2 },
  requestBtns: { flexDirection: 'row', gap: 8 },
  requestBtn: { flex: 1, minHeight: 40, paddingVertical: 4, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  neutralBtn: { backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  requestBtnText: { fontSize: 15, fontWeight: '700', color: C.ink },

  sentLine: { fontSize: 12.5, color: C.inkMute },
  suggestScroll: { marginHorizontal: -16 },
  suggestRow: { paddingHorizontal: 16, gap: 10 },
  suggestCard: {
    borderRadius: 20, paddingTop: 16, paddingHorizontal: 12, paddingBottom: 12,
    alignItems: 'center', gap: 4,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  suggestHide: {
    position: 'absolute', top: 8, right: 8, zIndex: 1,
    width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  suggestName: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 4, maxWidth: '100%' },
  // Two lines' room, and it grows with the text size; the Add pill stays at the bottom.
  suggestReason: { fontSize: 12, lineHeight: 16, minHeight: 32, flexGrow: 1, color: C.inkMute, textAlign: 'center' },
  addPill: {
    alignSelf: 'stretch', minHeight: 34, paddingVertical: 4, borderRadius: 17, marginTop: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  addPillDone: { backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  addPillText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },

  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },

  friendRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
    backgroundColor: C.bg, borderBottomWidth: 0.5, borderBottomColor: C.hairline,
  },
  friendTop: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  friendName: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: C.ink },
  friendCount: { fontSize: 12.5, color: C.inkMute },
  friendAct: { fontSize: 13, color: C.inkMute },
  unfriendAction: {
    width: 96, backgroundColor: RED,
    alignItems: 'center', justifyContent: 'center', gap: 3,
  },
  unfriendText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  none: { paddingVertical: 24, textAlign: 'center', fontSize: 14, color: C.inkMute },
});
