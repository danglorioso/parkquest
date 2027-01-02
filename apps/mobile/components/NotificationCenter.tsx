import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { shortParkName } from '@parkquest/types';
import {
  ActivityIndicator, Animated, AppState, FlatList, Linking, Platform, ScrollView, StyleSheet, TouchableOpacity, View, ViewStyle,
  type AccessibilityActionEvent,
} from 'react-native';
import { Text } from '@/components/Text';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from '@/components/Avatar';
import { AdminStar } from '@/components/AdminStar';
import { useIsTeam } from '@/lib/team';
import { GlassButton } from '@/components/GlassButton';
import { LoadFailed } from '@/components/LoadFailed';
import {
  getNotifications, getUnreadNotificationCount, markNotificationsRead,
  respondFriendRequest, dismissNotification, setNotificationRead,
  type NotificationItem, type NotificationType,
} from '@/lib/api';
import { STATIC as C, dyn, useColors, useThemedStyles, type Colors } from '@/lib/palette';
import { showToast } from '@/lib/toast';
import { refreshPendingRequests } from '@/lib/friendRequests';
import { openWhenReady, pageForPush } from '@/lib/incoming';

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
  visit_tag:       { icon: 'people',              bg: '#3F7D58' },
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
    case 'visit_tag':       return { actorName: d, rest: n.park_name ? ` tagged you at ${n.park_name}` : ' tagged you on a trip' };
    case 'badge_earned':    return {
      actorName: null,
      rest: n.metadata?.badge_emoji
        ? `${n.metadata.badge_emoji} You earned the ${n.metadata.badge_name ?? 'badge'} badge!`
        : `You earned a new badge: ${n.metadata?.badge_name ?? 'Unknown'}`,
    };
    default: return { actorName: null, rest: n.metadata?.message ?? 'New notification' };
  }
}

/** A broadcast's own title. "ParkQuest" is only what the push says when there isn't one. */
const broadcastTitle = (n: NotificationItem) =>
  n.type === 'system' && n.metadata?.title && n.metadata.title !== 'ParkQuest' ? n.metadata.title : null;

// "Joshua Tree National Park" → "Joshua Tree", for "your post about …".
const shortPark = shortParkName;

/** The row's sentence as plain text, for VoiceOver (matches what NotificationRow draws). */
function rowSentence(n: NotificationItem, status: FriendReqStatus, actorName: string | null, rest: string, canLogTrip: boolean) {
  const who = actorName ?? '';
  if (n.type === 'friend_request' && status !== 'pending') {
    return status === 'accepted'
      ? `You are now friends${actorName ? ` with ${actorName}` : ''}`
      : `You declined the friend request${actorName ? ` from ${actorName}` : ''}`;
  }
  if (n.type === 'badge_earned') return `You earned the badge ${n.metadata?.badge_name ?? 'badge'}`;
  if ((n.type === 'like' || n.type === 'comment') && n.park_name) {
    return n.type === 'like'
      ? `${who} liked your post about ${shortPark(n.park_name)}`
      : `${who} commented on your ${shortPark(n.park_name)} visit`;
  }
  if (n.type === 'visit_tag' && n.park_name) return `${who} tagged you at ${n.park_name}${canLogTrip ? '. Log it on your passport too?' : ''}`;
  if ((n.type === 'post' || n.type === 'visit_logged') && n.park_name) return `${who}${n.type === 'post' ? ' posted at ' : ' visited '}${n.park_name}`;
  return [broadcastTitle(n), `${who}${rest}`.trim()].filter(Boolean).join('. ');
}

// Log a visit, filled in from a friend's trip you were tagged on: the park,
// their dates and them as who came along (log-visit reads these params).
function logTripPath(n: NotificationItem): string {
  const trip = n.metadata?.trip;
  const params: Record<string, string> = {
    parkCode: n.park_code ?? '',
    ...(n.park_name ? { parkName: n.park_name } : {}),
    ...(n.park_states ? { parkStates: n.park_states } : {}),
    ...(trip?.start ? { tripStart: trip.start } : {}),
    ...(trip?.end ? { tripEnd: trip.end } : {}),
    ...(trip ? { tripStartExact: trip.start_exact ? '1' : '0', tripEndExact: trip.end_exact ? '1' : '0' } : {}),
    ...(trip?.precision ? { tripPrecision: trip.precision } : {}),
    ...(n.actor_id ? { withId: String(n.actor_id) } : {}),
    ...(n.actor_username ? { withUsername: n.actor_username } : {}),
    ...(n.actor_display_name ? { withName: n.actor_display_name } : {}),
    ...(n.actor_avatar_url ? { withAvatar: n.actor_avatar_url } : {}),
  };
  const q = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `/(modals)/log-visit?${q}`;
}

// Swipe like Apple Mail (Dan, Dec 5): the row follows your finger, and on
// release it snaps open to one button (Unread on the left, Delete on the
// right) or closed. Swiping past FULL_SWIPE of the row does the action
// itself, with a tap of haptics as you cross that point: right marks it
// unread and springs back, left slides it away and deletes it. Runs on the
// UI thread (gesture handler + Reanimated), so it tracks the finger exactly.
// The colored panels move with the row's edge, so nothing shows through the
// row's see-through card.
// True while a row is being swiped (and a moment after), so the row's own
// taps ignore the touch that ended the swipe (Dan, Dec 5: a long swipe
// opened the notification on release).
const SwipeGuard = createContext<{ current: boolean } | null>(null);

const ACTION_W = 88;
const FULL_SWIPE = 0.55;
const SWIPE_SPRING = { damping: 24, stiffness: 280, mass: 0.8 };
const UNREAD_BLUE = '#2F6FD6';
const DELETE_RED = '#D9534F';

// Swiping right toggles read: an unread one is marked read, a read one
// unread (Dan, Dec 11: it offered Unread on rows already unread).
function SwipeableRow({ children, read, onDismiss, onToggleRead }: {
  children: React.ReactNode;
  read: boolean;
  onDismiss: () => void;
  onToggleRead: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const [rowW, setRowW] = useState(0);
  const [open, setOpen] = useState(false);
  const tx = useSharedValue(0);
  const startX = useSharedValue(0);
  const armed = useSharedValue(0);
  const width = useSharedValue(0);
  const swiping = useRef(false);
  const swipeEnd = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startSwipe = useCallback(() => {
    if (swipeEnd.current) clearTimeout(swipeEnd.current);
    swiping.current = true;
  }, []);
  const endSwipe = useCallback(() => {
    if (swipeEnd.current) clearTimeout(swipeEnd.current);
    swipeEnd.current = setTimeout(() => { swiping.current = false; }, 350);
  }, []);
  useEffect(() => () => { if (swipeEnd.current) clearTimeout(swipeEnd.current); }, []);

  const buzz = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }, []);
  const close = useCallback(() => {
    tx.value = withSpring(0, SWIPE_SPRING);
    setOpen(false);
  }, [tx]);
  const toggleRead = useCallback(() => { onToggleRead(); close(); }, [onToggleRead, close]);
  const remove = useCallback(() => {
    tx.value = withTiming(-(width.value || 500), { duration: 200 }, done => { if (done) runOnJS(onDismiss)(); });
  }, [tx, width, onDismiss]);

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onStart(() => { startX.value = tx.value; runOnJS(startSwipe)(); })
    .onFinalize(() => { runOnJS(endSwipe)(); })
    .onUpdate(e => {
      const x = startX.value + e.translationX;
      tx.value = x;
      const full = width.value * FULL_SWIPE;
      const a = x > full ? 1 : x < -full ? -1 : 0;
      if (a !== armed.value) {
        armed.value = a;
        if (a !== 0) runOnJS(buzz)();
      }
    })
    .onEnd(e => {
      const x = tx.value;
      const full = width.value * FULL_SWIPE;
      armed.value = 0;
      if (x > full) {
        runOnJS(onToggleRead)();
        tx.value = withSpring(0, SWIPE_SPRING);
        runOnJS(setOpen)(false);
      } else if (x < -full) {
        tx.value = withTiming(-width.value, { duration: 200 }, done => { if (done) runOnJS(onDismiss)(); });
      } else if (x > ACTION_W / 2 || (x > 0 && e.velocityX > 600)) {
        tx.value = withSpring(ACTION_W, SWIPE_SPRING);
        runOnJS(setOpen)(true);
      } else if (x < -ACTION_W / 2 || (x < 0 && e.velocityX < -600)) {
        tx.value = withSpring(-ACTION_W, SWIPE_SPRING);
        runOnJS(setOpen)(true);
      } else {
        tx.value = withSpring(0, SWIPE_SPRING);
        runOnJS(setOpen)(false);
      }
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  // Each panel's inner edge rides the row's edge.
  const leftStyle = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, tx.value) - width.value }] }));
  const rightStyle = useAnimatedStyle(() => ({ transform: [{ translateX: width.value + Math.min(0, tx.value) }] }));

  return (
    <View
      style={styles.swipeWrap}
      onLayout={e => { const w = e.nativeEvent.layout.width; width.value = w; setRowW(w); }}
    >
      {rowW > 0 && (
        <>
          {/* VoiceOver gets these as actions on the row instead (NotificationRow). */}
          <Reanimated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.swipePanel, { width: rowW, backgroundColor: UNREAD_BLUE, alignItems: 'flex-end' }, leftStyle]}>
            <TouchableOpacity accessibilityRole="button" style={styles.swipeAction} onPress={toggleRead} activeOpacity={0.8} accessibilityLabel={read ? 'Mark unread' : 'Mark read'}>
              <Ionicons name={read ? 'mail-unread' : 'mail-open'} size={20} color="#fff" />
              <Text style={styles.swipeActionText}>{read ? 'Unread' : 'Read'}</Text>
            </TouchableOpacity>
          </Reanimated.View>
          <Reanimated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.swipePanel, { width: rowW, backgroundColor: DELETE_RED, alignItems: 'flex-start' }, rightStyle]}>
            <TouchableOpacity accessibilityRole="button" style={styles.swipeAction} onPress={remove} activeOpacity={0.8} accessibilityLabel="Delete">
              <Ionicons name="trash" size={20} color="#fff" />
              <Text style={styles.swipeActionText}>Delete</Text>
            </TouchableOpacity>
          </Reanimated.View>
        </>
      )}
      <GestureDetector gesture={pan}>
        <Reanimated.View style={rowStyle}>
          <SwipeGuard.Provider value={swiping}>{children}</SwipeGuard.Provider>
          {open && (
            // While a button shows, a tap on the row closes it, as in Mail.
            <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={close} accessible={false} />
          )}
        </Reanimated.View>
      </GestureDetector>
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
  n, status, onRespond, onNavigateToUser, onNavigateToBadge, onNavigateToPost, onNavigateToPark, onOpenPage, onLogTrip, onToggleRead, onDismiss,
}: {
  n: NotificationItem;
  status: FriendReqStatus;
  onRespond: (notificationId: number, friendshipId: number, action: 'accept' | 'reject') => Promise<void>;
  onNavigateToUser: (userId: string) => void;
  onNavigateToBadge: (badgeId: string) => void;
  onNavigateToPost: (postId: number, openMode?: 'likes' | 'comments') => void;
  onNavigateToPark: (parkCode: string) => void;
  /** A broadcast with a page to open. */
  onOpenPage: (page: string) => void;
  /** A friend's trip you were on: log it yourself, with its park and dates filled in. */
  onLogTrip: (n: NotificationItem) => void;
  /** The swipe actions, offered to VoiceOver as actions on the row. */
  onToggleRead: () => void;
  onDismiss: () => void;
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

  // Tagged on a friend's trip to a park you haven't logged: offer to log it.
  const canLogTrip = n.type === 'visit_tag' && !!n.park_code && n.you_logged_park === false;

  const page = n.type === 'system' ? pageForPush(n.metadata?.url) : null;
  const title = broadcastTitle(n);

  const handlePress = canLogTrip
    ? () => onLogTrip(n)
    : page
      ? () => onOpenPage(page)
    : n.type === 'visit_tag' && n.park_code
      ? () => onNavigateToPark(n.park_code!)
    : badgeId
    ? () => onNavigateToBadge(badgeId)
    : postTypes && n.post_id != null
      ? () => onNavigateToPost(n.post_id!, n.type === 'like' ? 'likes' : n.type === 'comment' ? 'comments' : undefined)
      : n.type === 'visit_logged' && n.park_code
        ? () => onNavigateToPark(n.park_code!)
        : n.actor_id
          ? () => onNavigateToUser(String(n.actor_id))
          : undefined;

  // A swipe's last touch isn't a tap (see SwipeGuard).
  const swipeGuard = useContext(SwipeGuard);
  const tap = (fn?: () => void) => (fn ? () => { if (!swipeGuard?.current) fn(); } : undefined);
  const goToActor = tap(n.actor_id ? () => onNavigateToUser(String(n.actor_id)) : undefined);
  // The team's star after the name, inline in the sentence (Dan, Dec 11).
  const isTeam = useIsTeam({ id: n.actor_id != null ? String(n.actor_id) : null, username: n.actor_username });
  const star = isTeam ? <>{' '}<AdminStar size={13} /></> : null;

  // VoiceOver reads the row as one sentence; its buttons and swipe actions
  // are actions on it (swipe up or down to pick one), as in Mail.
  const pending = n.type === 'friend_request' && status === 'pending' && !!n.metadata?.friendship_id;
  const a11yActions = [
    ...(pending ? [{ name: 'accept', label: 'Accept' }, { name: 'decline', label: 'Decline' }] : []),
    ...(n.actor_id && actorName && handlePress && n.type !== 'friend_request' && n.type !== 'friend_accepted'
      ? [{ name: 'profile', label: `View ${actorName}'s profile` }] : []),
    { name: 'read', label: n.read ? 'Mark unread' : 'Mark read' },
    { name: 'delete', label: 'Delete' },
  ];
  const onA11yAction = (e: AccessibilityActionEvent) => {
    switch (e.nativeEvent.actionName) {
      case 'accept': handleRespond('accept'); break;
      case 'decline': handleRespond('reject'); break;
      case 'profile': goToActor?.(); break;
      case 'read': onToggleRead(); break;
      case 'delete': onDismiss(); break;
    }
  };
  const a11yLabel = [
    rowSentence(n, status, actorName, rest, canLogTrip),
    n.type === 'comment' && n.metadata?.excerpt ? `“${n.metadata.excerpt}”` : null,
    timeAgo(n.created_at),
    n.read ? null : 'Unread',
  ].filter(Boolean).join(', ');

  return (
    <TouchableOpacity
      activeOpacity={handlePress ? 0.7 : 1}
      onPress={tap(handlePress)}
      style={[styles.row, !n.read && styles.rowUnread]}
      accessibilityRole={handlePress ? 'button' : undefined}
      accessibilityLabel={a11yLabel}
      accessibilityActions={a11yActions}
      onAccessibilityAction={onA11yAction}
    >

      {/* Avatar / type icon */}
      <View style={{ flexShrink: 0, alignSelf: 'flex-start', position: 'relative' }}>
        {n.actor_id ? (
          <TouchableOpacity accessibilityRole="button" onPress={goToActor} activeOpacity={0.7} hitSlop={4}>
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
        {title ? <Text style={styles.rowTextBold}>{title}</Text> : null}
        {/* A broadcast shows in full: this is the only place to read it. */}
        <Text style={styles.rowText} numberOfLines={n.type === 'system' ? undefined : 3}>
          {n.type === 'friend_request' && status !== 'pending' ? (
            // Settled state replaces the request prompt entirely — the request
            // itself was already resolved, so "sent you a friend request" no
            // longer describes what's true.
            <Text>
              {status === 'accepted' ? 'You are now friends' : 'You declined the friend request'}
              {actorName ? (
                <>
                  {status === 'accepted' ? ' with ' : ' from '}
                  <Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>{star}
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
                <><Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>{star}</>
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
          ) : n.type === 'visit_tag' && n.park_name ? (
            <>
              {actorName ? (
                <><Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>{star}</>
              ) : null}
              <Text> tagged you at </Text>
              <Text style={styles.rowTextBold}>{n.park_name}</Text>
              {canLogTrip ? <Text>. Log it on your passport too?</Text> : null}
            </>
          ) : (n.type === 'post' || n.type === 'visit_logged') && n.park_name ? (
            <>
              {actorName ? (
                <><Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>{star}</>
              ) : null}
              <Text>{n.type === 'post' ? ' posted at ' : ' visited '}</Text>
              <Text style={styles.rowTextBold}>{n.park_name}</Text>
            </>
          ) : (
            <>
              {actorName ? (
                <><Text style={styles.rowTextBold} onPress={goToActor}>{actorName}</Text>{star}</>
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

        {canLogTrip ? (
          <View style={styles.actionRow}>
            <TouchableOpacity accessibilityRole="button" onPress={tap(() => onLogTrip(n))} style={styles.acceptBtn} activeOpacity={0.8}>
              <Text style={styles.acceptText}>Log this trip</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {n.type === 'friend_request' && n.metadata?.friendship_id ? (
          status === 'pending' ? (
            <View style={styles.actionRow}>
              <TouchableOpacity accessibilityRole="button"
                onPress={() => handleRespond('accept')}
                disabled={busy}
                style={[styles.acceptBtn, busy && { opacity: 0.6 }]}
                activeOpacity={0.8}
              >
                <Text style={styles.acceptText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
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
      {/* Unread until it's opened or Mark all read is tapped (v2.1 redesign). */}
      {!n.read && <View style={styles.unreadDot} />}
    </TouchableOpacity>
  );
}

type PushStatus = 'granted' | 'denied' | 'undetermined';

// ── Singleton unread count ────────────────────────────────────────────────────
// Feed and profile tabs both mount NotificationBell simultaneously.
// This singleton ensures one fetch serves both instances.
const _countSetters = new Set<React.Dispatch<React.SetStateAction<number>>>();
let _cachedCount = 0;
// How many of the unread are friend requests (for the Feed tab's count).
const _frSetters = new Set<React.Dispatch<React.SetStateAction<number>>>();
let _cachedFR = 0;
let _getTokenFn: (() => Promise<string | null>) | null = null;
let _appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let _notifSub: ReturnType<typeof Notifications.addNotificationReceivedListener> | null = null;

function _broadcastCount(n: number, friendRequests = 0) {
  _cachedCount = n;
  _countSetters.forEach(s => s(n));
  _cachedFR = friendRequests;
  _frSetters.forEach(s => s(friendRequests));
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
    _broadcastCount(d.unread_count ?? 0, d.unread_friend_requests ?? 0);
  } catch { /* silent */ }
}

/** Re-fetches the unread count (after marking things read or unread). */
export function refreshUnreadCount() { _fetchCount(); }

/**
 * The unread notification count, shared by every bell and the Feed tab's dot:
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

/** How many unread notifications are friend requests (kept with the count above). */
export function useUnreadFriendRequestCount(): number {
  const [n, setN] = useState(_cachedFR);
  useEffect(() => {
    _frSetters.add(setN);
    setN(_cachedFR);
    return () => { _frSetters.delete(setN); };
  }, []);
  return n;
}

// The bell (v2.1 redesign): opens the Notifications sheet (app/notifications.tsx).
// Not on iPad, where the sidebar has the bell (components/PadSidebar.tsx).
/**
 * The red count dot on the bell and the Friends button, with a page-colored
 * ring around it. The ring is its own circle behind the dot, not a border:
 * iOS paints a view's fill out under its rounded border to the very edge,
 * so a bordered dot left a sliver of red outside the ring that read as a
 * second dot or a shadow (Dan, Dec 23). `style` places it; the ring adds
 * 1.5pt on every side of the 18pt dot.
 */
export function CountBadge({ count, style }: { count: number; style?: ViewStyle }) {
  return (
    <View style={[countBadgeStyles.ring, style]} pointerEvents="none">
      <View style={countBadgeStyles.dot}>
        <Text style={countBadgeStyles.text}>{count > 99 ? '99+' : count}</Text>
      </View>
    </View>
  );
}

const countBadgeStyles = StyleSheet.create({
  ring: { position: 'absolute', padding: 1.5, borderRadius: 10.5, backgroundColor: C.bg },
  dot: {
    minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: '#DC2626',
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  text: { fontSize: 13, fontWeight: '700', color: '#fff', lineHeight: 15 },
});

export function NotificationBell({ style }: { style?: ViewStyle }) {
  const router = useRouter();
  const styles = useThemedStyles(makeStyles);
  const unreadCount = useUnreadCount();
  if (Platform.OS === 'ios' && Platform.isPad) return null;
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
      {unreadCount > 0 && <CountBadge count={unreadCount} style={{ top: -1.5, right: -1.5 }} />}
    </View>
  );
}

type Filter = 'all' | 'friends' | 'social' | 'badges';
const FILTERS: { key: Filter; label: string; types: NotificationType[] | null }[] = [
  { key: 'all', label: 'All', types: null },
  { key: 'friends', label: 'Friends', types: ['friend_request', 'friend_accepted', 'visit_logged', 'visit_tag', 'post'] },
  { key: 'social', label: 'Likes & comments', types: ['like', 'comment'] },
  { key: 'badges', label: 'Badges', types: ['badge_earned'] },
];

// The Notifications sheet (v2.1 redesign), a native Liquid Glass sheet at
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
  const [failed, setFailed] = useState(false);
  // Bumped to load again after a failure.
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [headerH, setHeaderH] = useState(0);
  const [footerH, setFooterH] = useState(0);
  // The footer sits on the sheet's bottom at both heights (Dan, Dec 5).
  // React Native lays out only after each native resize, so while the sheet
  // grows or shrinks a pinned footer trails it and bounces (react-native-
  // screens' native sheet footer is Android only). Instead it fades out as
  // soon as the sheet starts changing size and back in once it settles.
  const footerFade = useRef(new Animated.Value(1)).current;
  const lastH = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRootLayout = (h: number) => {
    const prev = lastH.current;
    lastH.current = h;
    if (!prev || Math.abs(h - prev) < 1) return;
    footerFade.stopAnimation();
    footerFade.setValue(0);
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      Animated.timing(footerFade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    }, 220);
  };
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current); }, []);
  // Our own accept/decline outcome per friend request, keyed by friendship_id.
  const [friendReqStatus, setFriendReqStatus] = useState<Record<number, 'accepted' | 'declined'>>({});
  const [pushStatus, setPushStatus] = useState<PushStatus>('undetermined');

  useEffect(() => {
    Notifications.getPermissionsAsync().then(({ status }) => setPushStatus(status as PushStatus));
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let ok = false;
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const data = await getNotifications(tok);
        ok = true;
        if (active) setItems(data);
      } catch { /* shown as failed */ } finally {
        if (active) { setFailed(!ok); setLoading(false); }
      }
    })();
    return () => { active = false; };
  }, [attempt]);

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

  const handleSetRead = useCallback(async (id: number, read: boolean) => {
    setItems(prev => prev.map(n => (n.id === id ? { ...n, read } : n)));
    try {
      const tok = await getTokenRef.current();
      if (tok) { await setNotificationRead(tok, id, read); refreshUnreadCount(); }
    } catch { /* keep the optimistic state */ }
  }, []);

  // The sheet is Liquid Glass (see SHEET.mediumLargeGlass), so the header
  // and footer have no fill of their own: the list fades out under them
  // instead of showing through.
  const listMask = (
    <View style={{ flex: 1 }}>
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
        // VoiceOver's escape (two-finger scrub) closes the sheet.
        onAccessibilityEscape={() => router.back()}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        contentContainerStyle={{ paddingTop: headerH + 2, paddingBottom: footerH + 12 }}
        ListEmptyComponent={loading ? (
          <View style={styles.centerBox}><ActivityIndicator color={C.inkMute} /></View>
        ) : failed ? (
          <LoadFailed compact what="your notifications" onRetry={() => { setLoading(true); setAttempt(a => a + 1); }} />
        ) : (
          <View style={styles.centerBox}>
            <Text style={styles.emptyTitle}>{filter === 'all' ? 'All quiet here' : 'Nothing here yet'}</Text>
            <Text style={styles.centerMuted}>
              {filter === 'all' ? 'Add friends and log visits to get things going.' : 'Try another filter.'}
            </Text>
          </View>
        )}
        renderItem={({ item }) => (
          <SwipeableRow read={item.read} onDismiss={() => handleDismiss(item.id)} onToggleRead={() => handleSetRead(item.id, !item.read)}>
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
              // IncomingHost closes this sheet, then opens the page or its tab.
              onOpenPage={page => { markRead(item.id); openWhenReady(page); }}
              onLogTrip={n => go(item.id, logTripPath(n))}
              onToggleRead={() => handleSetRead(item.id, !item.read)}
              onDismiss={() => handleDismiss(item.id)}
            />
          </SwipeableRow>
        )}
      />
      </MaskedView>

      {/* Watches the sheet's size for the footer fade. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={e => onRootLayout(e.nativeEvent.layout.height)} />

      <View style={StyleSheet.absoluteFill} pointerEvents="box-none" collapsable={false} onAccessibilityEscape={() => router.back()}>
        <View style={styles.sheetTop} onLayout={e => setHeaderH(e.nativeEvent.layout.height)}>
          <View style={styles.sheetTitleRow}>
            <Text style={styles.sheetTitle} accessibilityRole="header">Notifications</Text>
            <GlassButton onPress={() => router.back()} style={styles.closeBtn} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={C.inkSoft} />
            </GlassButton>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={markAllRead} disabled={!unread} style={styles.markAll} hitSlop={6}>
            <Ionicons name="checkmark" size={17} color={unread ? T.primary : C.inkMute} />
            <Text style={[styles.markAllText, { color: unread ? T.primary : C.inkMute }]}>Mark all read</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
            {FILTERS.map(f => {
              const on = filter === f.key;
              return (
                <TouchableOpacity key={f.key} onPress={() => setFilter(f.key)} style={[styles.chip, on && { backgroundColor: T.primary, borderColor: T.primary }]} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[styles.chipText, on && { color: '#FFFBF1' }]} numberOfLines={1}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        <Animated.View style={{ opacity: footerFade }}>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.permFooter, { paddingBottom: 14 + insets.bottom }]}
          onPress={() => Linking.openURL('app-settings:')}
          activeOpacity={0.8}
          onLayout={e => setFooterH(e.nativeEvent.layout.height)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
            <Ionicons
              name={pushStatus === 'granted' ? 'notifications-outline' : 'notifications-off-outline'}
              size={16}
              color={C.inkMute}
            />
            <Text style={[styles.permFooterLabel, { flexShrink: 1 }]}>
              Push notifications:{' '}
              <Text style={{ color: pushStatus === 'granted' ? T.primary : C.inkMute, fontWeight: '700' }}>
                {pushStatus === 'granted' ? 'On' : pushStatus === 'denied' ? 'Off' : 'Not set'}
              </Text>
            </Text>
          </View>
          <Text style={styles.permFooterAction}>Manage</Text>
        </TouchableOpacity>
        </Animated.View>
      </View>
    </>
  );
}

const makeStyles = (T: Colors) => StyleSheet.create({
  // Rows are inset, rounded cards on the glass, as in the design.
  swipeWrap: { overflow: 'hidden', marginHorizontal: 12, marginBottom: 4, borderRadius: 18 },
  swipePanel: { position: 'absolute', top: 0, bottom: 0, left: 0, justifyContent: 'center' },
  swipeAction: { width: ACTION_W, height: '100%', alignItems: 'center', justifyContent: 'center', gap: 3 },
  swipeActionText: { fontSize: 12, fontWeight: '700', color: '#fff' },

  // Sheet header (v2.1 redesign): the title and ✕, then Mark all read on its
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
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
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
