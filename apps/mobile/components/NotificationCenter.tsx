import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, AppState, Dimensions, FlatList, Linking, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View, ViewStyle,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Avatar';
import { GlassButton } from '@/components/GlassButton';
import {
  getNotifications, getUnreadNotificationCount, markNotificationsRead,
  respondFriendRequest, dismissNotification, setNotificationRead,
  type NotificationItem, type NotificationType,
} from '@/lib/api';
import { STATIC as C, dyn, useColors, useThemedStyles, type Colors } from '@/lib/palette';
import { showToast } from '@/lib/toast';
import { refreshPendingRequests } from '@/lib/friendRequests';

// Each type's badge on the avatar, as in the design: a solid color with a
// white icon (green visit, red like, blue comment, gold badge, purple
// friend request).
const TYPE_CONFIG: Record<NotificationType, { icon: keyof typeof Ionicons.glyphMap; bg: string }> = {
  friend_request:  { icon: 'person-add',          bg: '#7A5BA8' },
  friend_accepted: { icon: 'checkmark',           bg: '#3F7D58' },
  like:            { icon: 'heart',               bg: '#D9534F' },
  comment:         { icon: 'chatbubble-outline',  bg: '#40698A' },
  post:            { icon: 'location-outline',    bg: '#3F7D58' },
  visit_logged:    { icon: 'location-outline',    bg: '#3F7D58' },
  badge_earned:    { icon: 'star',                bg: '#D2A43A' },
  system:          { icon: 'sparkles',            bg: '#D2A43A' },
  recommendation:  { icon: 'sparkles',            bg: '#D2A43A' },
};
const AVATAR = 48;

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

function buildText(n: NotificationItem): { actorName: string | null; rest: string } {
  const actorName = n.actor_display_name || n.actor_username || null;
  const d = actorName ?? 'Someone';
  switch (n.type) {
    case 'friend_request':  return { actorName: d, rest: ' sent you a friend request' };
    case 'friend_accepted': return { actorName: d, rest: ' accepted your friend request' };
    case 'like':            return { actorName: d, rest: ' liked your post' };
    case 'comment':         return { actorName: d, rest: ' commented on your post' };
    case 'post':            return { actorName: d, rest: n.park_name ? ` posted at ${n.park_name}` : ' shared a new post' };
    case 'visit_logged':    return { actorName: d, rest: n.park_name ? ` visited ${n.park_name}` : ' logged a visit' };
    case 'badge_earned':    return {
      actorName: null,
      rest: n.metadata?.badge_emoji
        ? `${n.metadata.badge_emoji} You earned the ${n.metadata.badge_name ?? 'badge'} badge!`
        : `You earned a new badge: ${n.metadata?.badge_name ?? 'Unknown'}`,
    };
    default: return { actorName: null, rest: n.metadata?.message ?? 'New notification' };
  }
}

// "Joshua Tree National Park" → "Joshua Tree", for "your post about …".
function shortPark(name: string) {
  return name.replace(/ National Park$/i, '').replace(/^National Park of /i, '');
}

const DISMISS_THRESHOLD = -80;
// Width of the exposed "Unread" action when the row is swiped open to the right.
const UNREAD_ACTION_WIDTH = 96;

function SwipeableRow({ children, onDismiss, onMarkUnread }: {
  children: React.ReactNode;
  onDismiss: () => void;
  onMarkUnread: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const translateX = useRef(new Animated.Value(0)).current;
  // Settled resting offset: 0 (closed) or UNREAD_ACTION_WIDTH (Unread button revealed).
  // PanResponder gives dx relative to gesture start, so drags from an open row
  // need this base to compute the absolute position.
  const settled = useRef(0);
  const [actionOpen, setActionOpen] = useState(false);

  const close = useCallback(() => {
    settled.current = 0;
    setActionOpen(false);
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
  }, [translateX]);

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dx) > Math.abs(dy) + 4,
    // Once we own a horizontal drag, don't let the list scroll steal it mid-gesture.
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, { dx }) => {
      const pos = settled.current + dx;
      // Rubber-band past the unread button so the row can't fly off to the right.
      translateX.setValue(pos > UNREAD_ACTION_WIDTH
        ? UNREAD_ACTION_WIDTH + (pos - UNREAD_ACTION_WIDTH) / 4
        : pos);
    },
    onPanResponderRelease: (_, { dx, vx }) => {
      const pos = settled.current + dx;
      if (pos < DISMISS_THRESHOLD || vx < -0.8) {
        Animated.timing(translateX, { toValue: -500, duration: 200, useNativeDriver: true })
          .start(onDismiss);
      } else if (pos > UNREAD_ACTION_WIDTH / 2 || (pos > 0 && vx > 0.8)) {
        settled.current = UNREAD_ACTION_WIDTH;
        setActionOpen(true);
        Animated.spring(translateX, { toValue: UNREAD_ACTION_WIDTH, useNativeDriver: true, bounciness: 4 }).start();
      } else {
        close();
      }
    },
    // If something does take the responder away, snap shut so the row is never
    // left stranded at a partial offset.
    onPanResponderTerminate: () => close(),
  })).current;

  return (
    <View style={styles.swipeWrap}>
      {/* Underlay stays invisible until the row has actually moved — the row
          above it is a TouchableOpacity, so its press-in dim would otherwise
          flash the unread/delete buttons through on every plain tap. */}
      <Animated.View
        style={[
          styles.swipeUnderlay,
          { opacity: translateX.interpolate({ inputRange: [-8, 0, 8], outputRange: [1, 0, 1] }) },
        ]}
      >
        <TouchableOpacity
          style={styles.unreadAction}
          activeOpacity={0.85}
          onPress={() => { onMarkUnread(); close(); }}
        >
          <View style={styles.unreadActionInner}>
            <Ionicons name="mail-unread-outline" size={18} color="#fff" />
            <Text style={styles.unreadActionText}>Unread</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.dismissAction}>
          <View style={styles.dismissActionInner}>
            <Ionicons name="trash-outline" size={18} color="#fff" />
          </View>
        </View>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
        {children}
        {actionOpen && (
          // While the Unread button is exposed, a tap on the row closes it
          // instead of navigating — matches mail-app swipe behavior.
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={close} />
        )}
      </Animated.View>
    </View>
  );
}

// Outcome of *our own* response to a friend-request notification. Deliberately
// separate from `n.type` (the notification's type describes the event that created
// it — "X sent you a friend request" — and never changes); tracking the response
// in its own field is what lets the settled state keep rendering after Accept/Decline
// instead of the whole friend-request block vanishing.
type FriendReqStatus = 'pending' | 'accepted' | 'declined';

function NotificationRow({
  n, status, onRespond, onNavigateToUser, onNavigateToBadge, onNavigateToPost, onNavigateToPark,
}: {
  n: NotificationItem;
  status: FriendReqStatus;
  onRespond: (notificationId: number, friendshipId: number, action: 'accept' | 'reject') => Promise<void>;
  onNavigateToUser: (userId: string) => void;
  onNavigateToBadge: (badgeId: string) => void;
  onNavigateToPost: (postId: number, openMode?: 'likes' | 'comments') => void;
  onNavigateToPark: (parkCode: string) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const cfg = TYPE_CONFIG[n.type] ?? TYPE_CONFIG.system;
  const [busy, setBusy] = useState(false);
  const { actorName, rest } = buildText(n);
  const badgeId = n.type === 'badge_earned' ? n.metadata?.badge_id : undefined;
  // Post-anchored types jump straight to the post (comments auto-open there);
  // visit_logged falls back to the park page when no post was attached.
  const postTypes = n.type === 'like' || n.type === 'comment' || n.type === 'post' || n.type === 'visit_logged';

  const handleRespond = async (action: 'accept' | 'reject') => {
    const fid = n.metadata?.friendship_id;
    if (!fid || busy) return;
    setBusy(true);
    try { await onRespond(n.id, fid, action); } finally { setBusy(false); }
  };

  const handlePress = badgeId
    ? () => onNavigateToBadge(badgeId)
    : postTypes && n.post_id != null
      ? () => onNavigateToPost(n.post_id!, n.type === 'like' ? 'likes' : n.type === 'comment' ? 'comments' : undefined)
      : n.type === 'visit_logged' && n.park_code
        ? () => onNavigateToPark(n.park_code!)
        : n.actor_id
          ? () => onNavigateToUser(String(n.actor_id))
          : undefined;

  const goToActor = n.actor_id ? () => onNavigateToUser(String(n.actor_id)) : undefined;

  return (
    <TouchableOpacity
      activeOpacity={handlePress ? 0.7 : 1}
      onPress={handlePress}
      style={[styles.row, !n.read && styles.rowUnread]}
    >

      {/* Avatar / type icon */}
      <View style={{ flexShrink: 0, alignSelf: 'flex-start', position: 'relative' }}>
        {n.actor_id ? (
          <TouchableOpacity onPress={goToActor} activeOpacity={0.7} hitSlop={4}>
            <Avatar url={n.actor_avatar_url} name={actorName ?? undefined} size={AVATAR} />
          </TouchableOpacity>
        ) : (
          <View style={[styles.typeCircle, { backgroundColor: cfg.bg }]}>
            <Ionicons name={cfg.icon} size={22} color="#FFFFFF" />
          </View>
        )}
        {n.actor_id && (
          <View style={[styles.typeDot, { backgroundColor: cfg.bg }]}>
            <Ionicons name={cfg.icon} size={11} color="#FFFFFF" />
          </View>
        )}
      </View>

      {/* Content */}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={styles.rowText} numberOfLines={3}>
          {n.type === 'friend_request' && status !== 'pending' ? (
            // Settled state replaces the request prompt entirely — the request
            // itself was already resolved, so "sent you a friend request" no
            // longer describes what's true.
            <Text>
              {status === 'accepted' ? 'You are now friends' : 'You declined the friend request'}
              {actorName ? (
                <>
                  {status === 'accepted' ? ' with ' : ' from '}
                  <Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>
                </>
              ) : null}
            </Text>
          ) : n.type === 'badge_earned' ? (
            <>
              <Text>You earned the badge </Text>
              <Text style={styles.rowTextBold}>{n.metadata?.badge_name ?? 'badge'}</Text>
            </>
          ) : (n.type === 'like' || n.type === 'comment') && n.park_name ? (
            // "liked your post about Joshua Tree", "commented on your
            // Yosemite visit", as in the design.
            <>
              {actorName ? (
                <Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>
              ) : null}
              {n.type === 'like' ? (
                <>
                  <Text> liked your post about </Text>
                  <Text style={styles.rowTextBold}>{shortPark(n.park_name)}</Text>
                </>
              ) : (
                <>
                  <Text> commented on </Text>
                  <Text style={styles.rowTextBold}>your {shortPark(n.park_name)} visit</Text>
                </>
              )}
            </>
          ) : (n.type === 'post' || n.type === 'visit_logged') && n.park_name ? (
            <>
              {actorName ? (
                <Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>
              ) : null}
              <Text>{n.type === 'post' ? ' posted at ' : ' visited '}</Text>
              <Text style={styles.rowTextBold}>{n.park_name}</Text>
            </>
          ) : (
            <>
              {actorName ? (
                <Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>
              ) : null}
              <Text>{rest}</Text>
            </>
          )}
        </Text>

        {n.type === 'comment' && n.metadata?.excerpt ? (
          <View style={styles.excerptWrap}>
            <Text style={styles.rowExcerpt} numberOfLines={1}>
              &ldquo;{n.metadata.excerpt}&rdquo;
            </Text>
          </View>
        ) : null}

        {n.type === 'friend_request' && n.metadata?.friendship_id ? (
          status === 'pending' ? (
            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={() => handleRespond('accept')}
                disabled={busy}
                style={[styles.acceptBtn, busy && { opacity: 0.6 }]}
                activeOpacity={0.8}
              >
                <Text style={styles.acceptText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleRespond('reject')}
                disabled={busy}
                style={[styles.declineBtn, busy && { opacity: 0.6 }]}
                activeOpacity={0.8}
              >
                <Text style={styles.declineText}>Decline</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // Settled indicator — green for accepted, red reserved for declined.
            // No buttons: the choice has already been made.
            <View style={styles.respondedRow}>
              <Ionicons
                name={status === 'accepted' ? 'checkmark-circle' : 'close-circle'}
                size={12}
                color={status === 'accepted' ? C.visited : C.liked}
              />
              <Text style={[styles.respondedText, { color: status === 'accepted' ? C.visited : C.liked }]}>
                {status === 'accepted' ? 'Friends now' : 'Declined'}
              </Text>
            </View>
          )
        ) : null}

        <Text style={styles.rowTime}>{timeAgo(n.created_at)}</Text>
      </View>
      {/* Unread until it's opened or Mark all read is tapped (v3 redesign). */}
      {!n.read && <View style={styles.unreadDot} accessibilityLabel="Unread" />}
    </TouchableOpacity>
  );
}

type PushStatus = 'granted' | 'denied' | 'undetermined';

// ── Singleton unread count ────────────────────────────────────────────────────
// Feed and profile tabs both mount NotificationBell simultaneously.
// This singleton ensures one fetch serves both instances.
const _countSetters = new Set<React.Dispatch<React.SetStateAction<number>>>();
let _cachedCount = 0;
let _getTokenFn: (() => Promise<string | null>) | null = null;
let _appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let _notifSub: ReturnType<typeof Notifications.addNotificationReceivedListener> | null = null;

function _broadcastCount(n: number) {
  _cachedCount = n;
  _countSetters.forEach(s => s(n));
}

async function _fetchCount(retriesLeft = 4) {
  if (!_getTokenFn) return;
  try {
    const tok = await _getTokenFn();
    if (!tok) {
      // Cold launch: Clerk may not have restored the session yet. Retry briefly
      // instead of leaving the badge stuck at 0 until the user opens the panel.
      if (retriesLeft > 0) setTimeout(() => _fetchCount(retriesLeft - 1), 750);
      return;
    }
    const d = await getUnreadNotificationCount(tok);
    _broadcastCount(d.unread_count ?? 0);
  } catch { /* silent */ }
}

/** Re-fetches the unread count (after marking things read or unread). */
export function refreshUnreadCount() { _fetchCount(); }

/**
 * The unread notification count, shared by every bell (Explore and Feed):
 * one fetch on mount, again when the app comes back and when a push arrives.
 */
export function useUnreadCount(): number {
  const { getToken } = useAuth();
  const [unreadCount, setUnreadCount] = useState(_cachedCount);
  useEffect(() => {
    _countSetters.add(setUnreadCount);
    setUnreadCount(_cachedCount);
    _getTokenFn = getToken;
    if (_countSetters.size === 1) {
      _fetchCount();
      _appStateSub = AppState.addEventListener('change', st => {
        if (st === 'active') _fetchCount();
      });
      _notifSub = Notifications.addNotificationReceivedListener(() => _fetchCount());
    }
    return () => {
      _countSetters.delete(setUnreadCount);
      if (_countSetters.size === 0) {
        _appStateSub?.remove(); _appStateSub = null;
        _notifSub?.remove();   _notifSub = null;
        _getTokenFn = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return unreadCount;
}

// The bell (v3 redesign): opens the Notifications sheet (app/notifications.tsx).
export function NotificationBell({ style }: { style?: ViewStyle }) {
  const router = useRouter();
  const styles = useThemedStyles(makeStyles);
  const unreadCount = useUnreadCount();
  return (
    // The unread badge is a sibling of the clipped glass circle, not a child:
    // `style` carries the button's overflow:hidden, which would slice it.
    <View style={{ position: 'relative' }}>
      <GlassButton
        style={style}
        onPress={() => router.push('/notifications' as never)}
        accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
        <Ionicons name="notifications-outline" size={22} color={C.inkSoft} />
      </GlassButton>
      {unreadCount > 0 && (
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
        </View>
      )}
    </View>
  );
}

// The sheet's height at its full detent, measured the first time it gets
// there and kept for the session (see NotificationsSheet's layout note).
let fullSheetH = 0;

type Filter = 'all' | 'friends' | 'social' | 'badges';
const FILTERS: { key: Filter; label: string; types: NotificationType[] | null }[] = [
  { key: 'all', label: 'All', types: null },
  { key: 'friends', label: 'Friends', types: ['friend_request', 'friend_accepted', 'visit_logged', 'post'] },
  { key: 'social', label: 'Likes & comments', types: ['like', 'comment'] },
  { key: 'badges', label: 'Badges', types: ['badge_earned'] },
];

// The Notifications sheet (v3 redesign), a native Liquid Glass sheet at
// medium and large (SHEET.mediumLargeGlass). The title and ✕, "Mark all read" on its own line, and
// one line of filter chips float over the list, with the push status at the
// bottom; react-native-screens sizes the sheet's first scroll view (the list)
// to the whole sheet. Opening it no longer marks everything read: unread rows
// keep their dot until they're opened or Mark all read is tapped.
export function NotificationsSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const T = useColors();
  const styles = useThemedStyles(makeStyles);
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [headerH, setHeaderH] = useState(0);
  const [footerH, setFooterH] = useState(0);
  // The header, footer and list mask are laid out once, at the sheet's full
  // height, instead of following the sheet as it resizes (Dan, Dec 5: the
  // footer jumped while the sheet grew). React Native lays out after each
  // native resize, so anything pinned to the sheet's live bottom trails it
  // a frame behind. Fixed to the full height, the footer rides up with the
  // sheet and sits at its very bottom once it's full; at half height it's
  // below the screen's edge. (react-native-screens has a native sheet footer,
  // but only on Android.) Until the full height is measured, an estimate.
  const [sheetH, setSheetH] = useState(() => fullSheetH || Dimensions.get('window').height - insets.top - 10);
  const onRootLayout = (h: number) => {
    // Only the full detent counts; half height is about half the window.
    if (h < Dimensions.get('window').height * 0.7 || Math.abs(h - fullSheetH) < 1) return;
    fullSheetH = h;
    setSheetH(h);
  };
  // Our own accept/decline outcome per friend request, keyed by friendship_id.
  const [friendReqStatus, setFriendReqStatus] = useState<Record<number, 'accepted' | 'declined'>>({});
  const [pushStatus, setPushStatus] = useState<PushStatus>('undetermined');

  useEffect(() => {
    Notifications.getPermissionsAsync().then(({ status }) => setPushStatus(status as PushStatus));
    let active = true;
    (async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const data = await getNotifications(tok);
        if (active) setItems(data);
      } catch { /* the empty state shows */ } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const unread = items.filter(n => !n.read).length;
  const types = FILTERS.find(f => f.key === filter)?.types;
  const shown = types ? items.filter(n => types.includes(n.type)) : items;

  const markAllRead = async () => {
    if (!unread) return;
    setItems(prev => prev.map(n => ({ ...n, read: true })));
    _broadcastCount(0);
    try {
      const tok = await getTokenRef.current();
      if (tok) await markNotificationsRead(tok);
    } catch { refreshUnreadCount(); }
  };

  const markRead = async (id: number) => {
    if (items.find(n => n.id === id)?.read) return;
    setItems(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    try {
      const tok = await getTokenRef.current();
      if (tok) { await setNotificationRead(tok, id, true); refreshUnreadCount(); }
    } catch { /* keep it read here */ }
  };

  // Close the sheet, then open the page behind it.
  const go = (id: number, path: string) => {
    markRead(id);
    router.back();
    setTimeout(() => router.push(path as never), 320);
  };

  const handleRespond = useCallback(async (notificationId: number, friendshipId: number, action: 'accept' | 'reject') => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    setFriendReqStatus(prev => ({ ...prev, [friendshipId]: action === 'accept' ? 'accepted' : 'declined' }));
    markRead(notificationId);
    try {
      await respondFriendRequest(tok, friendshipId, action);
      refreshPendingRequests();
      if (action === 'accept') {
        const actor = items.find(n => n.id === notificationId);
        const name = actor?.actor_display_name || actor?.actor_username || 'them';
        showToast(`You and ${name} are now friends`);
      }
    } catch {
      setFriendReqStatus(prev => {
        const next = { ...prev };
        delete next[friendshipId];
        return next;
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const handleDismiss = useCallback(async (id: number) => {
    setItems(prev => prev.filter(n => n.id !== id));
    try {
      const tok = await getTokenRef.current();
      if (tok) { await dismissNotification(tok, id); refreshUnreadCount(); }
    } catch { /* already removed from the list */ }
  }, []);

  const handleMarkUnread = useCallback(async (id: number) => {
    setItems(prev => prev.map(n => (n.id === id ? { ...n, read: false } : n)));
    try {
      const tok = await getTokenRef.current();
      if (tok) { await setNotificationRead(tok, id, false); refreshUnreadCount(); }
    } catch { /* keep the optimistic unread state */ }
  }, []);

  // The sheet is Liquid Glass (see SHEET.mediumLargeGlass), so the header
  // and footer have no fill of their own: the list fades out under them
  // instead of showing through.
  const listMask = (
    <View style={{ height: sheetH }}>
      <View style={{ height: Math.max(0, headerH - 8) }} />
      <LinearGradient colors={['transparent', '#000']} style={{ height: 12 }} />
      <View style={{ flex: 1, backgroundColor: '#000' }} />
      <LinearGradient colors={['#000', 'transparent']} style={{ height: 12 }} />
      <View style={{ height: Math.max(0, footerH - 8) }} />
    </View>
  );

  return (
    <>
      <MaskedView style={{ flex: 1 }} maskElement={listMask}>
      <FlatList
        data={loading ? [] : shown}
        keyExtractor={n => String(n.id)}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        contentContainerStyle={{ paddingTop: headerH + 2, paddingBottom: footerH + 12 }}
        ListEmptyComponent={loading ? (
          <View style={styles.centerBox}><ActivityIndicator color={C.inkMute} /></View>
        ) : (
          <View style={styles.centerBox}>
            <Text style={styles.emptyTitle}>{filter === 'all' ? 'All quiet here' : 'Nothing here yet'}</Text>
            <Text style={styles.centerMuted}>
              {filter === 'all' ? 'Add friends and log visits to get things going.' : 'Try another filter.'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <SwipeableRow onDismiss={() => handleDismiss(item.id)} onMarkUnread={() => handleMarkUnread(item.id)}>
            <NotificationRow
              n={item}
              status={item.metadata?.friendship_id != null
                ? (friendReqStatus[item.metadata.friendship_id] ?? item.metadata?.resolved ?? 'pending')
                : 'pending'}
              onRespond={handleRespond}
              onNavigateToUser={userId => go(item.id, `/user/${userId}`)}
              onNavigateToBadge={badgeId => go(item.id, `/profile/badges?badgeId=${badgeId}`)}
              onNavigateToPost={(postId, openMode) => go(item.id, `/(tabs)/feed/post/${postId}${openMode ? `?open=${openMode}` : ''}`)}
              onNavigateToPark={parkCode => go(item.id, `/park/${parkCode}`)}
            />
          </SwipeableRow>
        )}
      />
      </MaskedView>

      {/* Measures the sheet; nothing is laid out from it while it moves. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={e => onRootLayout(e.nativeEvent.layout.height)} />

      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: sheetH }} pointerEvents="box-none" collapsable={false}>
        <View style={styles.sheetTop} onLayout={e => setHeaderH(e.nativeEvent.layout.height)}>
          <View style={styles.sheetTitleRow}>
            <Text style={styles.sheetTitle}>Notifications</Text>
            <GlassButton onPress={() => router.back()} style={styles.closeBtn} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={C.inkSoft} />
            </GlassButton>
          </View>
          <TouchableOpacity onPress={markAllRead} disabled={!unread} style={styles.markAll} hitSlop={6}>
            <Ionicons name="checkmark" size={17} color={unread ? T.primary : C.inkMute} />
            <Text style={[styles.markAllText, { color: unread ? T.primary : C.inkMute }]}>Mark all read</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
            {FILTERS.map(f => {
              const on = filter === f.key;
              return (
                <TouchableOpacity key={f.key} onPress={() => setFilter(f.key)} style={[styles.chip, on && { backgroundColor: T.primary, borderColor: T.primary }]} activeOpacity={0.8}>
                  <Text style={[styles.chipText, on && { color: '#FFFBF1' }]} numberOfLines={1}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        <TouchableOpacity
          style={[styles.permFooter, { paddingBottom: 14 + insets.bottom }]}
          onPress={() => Linking.openURL('app-settings:')}
          activeOpacity={0.8}
          onLayout={e => setFooterH(e.nativeEvent.layout.height)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons
              name={pushStatus === 'granted' ? 'notifications-outline' : 'notifications-off-outline'}
              size={16}
              color={C.inkMute}
            />
            <Text style={styles.permFooterLabel}>
              Push notifications:{' '}
              <Text style={{ color: pushStatus === 'granted' ? T.primary : C.inkMute, fontWeight: '700' }}>
                {pushStatus === 'granted' ? 'On' : pushStatus === 'denied' ? 'Off' : 'Not set'}
              </Text>
            </Text>
          </View>
          <Text style={styles.permFooterAction}>Manage</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const makeStyles = (T: Colors) => StyleSheet.create({
  badge: {
    position: 'absolute', top: 0, right: 0,
    minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: '#DC2626',
    borderWidth: 1.5, borderColor: C.bg,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 13, fontWeight: '700', color: '#fff', lineHeight: 15,
  },

  // Rows are inset, rounded cards on the glass, as in the design.
  swipeWrap: { overflow: 'hidden', marginHorizontal: 12, marginBottom: 4, borderRadius: 18 },
  swipeUnderlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // Wider than the exposed area so rubber-band overshoot never reveals a gap;
  // the inner wrappers keep the icon/label centered within the exposed strip.
  unreadAction: {
    width: UNREAD_ACTION_WIDTH + 24,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  unreadActionInner: {
    width: UNREAD_ACTION_WIDTH,
    alignItems: 'center',
    gap: 2,
  },
  unreadActionText: {
    fontSize: 11, fontWeight: '700', color: '#fff',
  },
  dismissAction: {
    width: UNREAD_ACTION_WIDTH + 24,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  dismissActionInner: {
    width: UNREAD_ACTION_WIDTH,
    alignItems: 'center',
  },

  // Sheet header (v3 redesign): the title and ✕, then Mark all read on its
  // own line, then one line of filter chips. It floats over the list.
  sheetTop: {
    paddingTop: 22, paddingBottom: 12,
  },
  sheetTitleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  sheetTitle: {
    fontWeight: '800', fontSize: 28, color: C.ink, letterSpacing: -0.6,
  },
  // 44pt Liquid Glass circle; GlassIconBg is the fill.
  closeBtn: {
    width: 44, height: 44, borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  markAll: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    paddingHorizontal: 18, paddingTop: 2, paddingBottom: 14,
  },
  markAllText: { fontSize: 16, fontWeight: '700' },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: {
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: 100,
    backgroundColor: dyn('rgba(255,255,255,0.5)', 'rgba(255,255,255,0.08)'),
    borderWidth: 0.5, borderColor: C.hairline,
  },
  chipText: { fontSize: 15, fontWeight: '600', color: C.inkSoft },

  // Rows
  row: {
    flexDirection: 'row', gap: 14,
    paddingHorizontal: 14, paddingVertical: 14,
    position: 'relative',
  },
  // Unread: a faint card behind the row, and the green dot.
  rowUnread: { backgroundColor: dyn('rgba(60,72,58,0.07)', 'rgba(255,255,255,0.07)') },
  unreadDot: {
    width: 9, height: 9, borderRadius: 5, alignSelf: 'flex-start', marginTop: 7,
    backgroundColor: C.visited,
  },
  typeCircle: {
    width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2,
    alignItems: 'center', justifyContent: 'center',
  },
  typeDot: {
    position: 'absolute', bottom: -3, right: -3,
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: dyn('#FFFFFF', '#2A2721'),
    alignItems: 'center', justifyContent: 'center',
  },
  rowText: { fontSize: 16, color: C.ink, lineHeight: 21 },
  rowTextBold: { fontWeight: '700', fontSize: 16, color: C.ink },
  excerptWrap: {
    backgroundColor: C.surfaceAlt, borderRadius: 8,
    paddingHorizontal: 9, paddingVertical: 5,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  rowExcerpt: {
    fontSize: 13, color: C.inkSoft, fontStyle: 'italic',
  },
  rowTime: { fontSize: 14, color: C.inkMute, marginTop: 2 },

  // Friend request
  actionRow: { flexDirection: 'row', gap: 7, marginTop: 8 },
  acceptBtn: {
    backgroundColor: T.primary, borderRadius: 100,
    paddingHorizontal: 16, paddingVertical: 6,
  },
  acceptText: { color: C.onPrimary, fontSize: 13, fontWeight: '700' },
  declineBtn: {
    backgroundColor: C.surfaceAlt, borderRadius: 100,
    borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 16, paddingVertical: 6,
  },
  declineText: { color: C.inkSoft, fontSize: 13, fontWeight: '600' },
  respondedRow: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6,
  },
  respondedText: { fontSize: 13, color: C.inkMute },

  // Push permission
  permFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18, paddingTop: 14,
    borderTopWidth: 0.5, borderTopColor: C.hairline,
  },
  permFooterLabel: { fontSize: 15, color: C.inkSoft },
  permFooterAction: { fontSize: 15, color: C.ink, fontWeight: '700' },

  // Empty / loading — sized to content (not a fixed height) so an empty/loading
  // sheet doesn't reserve a huge block of blank space before the footer below it.
  centerBox: {
    paddingVertical: 56, paddingHorizontal: 32,
    alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  emptyTitle: {
    fontSize: 16, color: C.ink, fontWeight: '700', letterSpacing: -0.2,
  },
  centerMuted: {
    fontSize: 13, color: C.inkMute, textAlign: 'center', lineHeight: 19,
  },
});
