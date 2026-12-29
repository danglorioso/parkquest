import { useEffect, useRef } from 'react';
import {
  Animated, Easing, Pressable, ScrollView, StyleSheet, TouchableOpacity, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Avatar } from '@/components/Avatar';
import { TeamStar } from '@/components/AdminStar';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C } from '@/lib/palette';
import type { ParkVisitorsSummary } from '@/lib/api';

// Who's been to a park, from the park page's "Maya & Jon and 3 others have
// visited" row. A centered popup in the badge popup's style (v2.1 redesign;
// Dan, Dec 5: the old slide-up sheet looked dated): blurred backdrop, a
// card with the glass close, friends first, then everyone else with a
// public post from the park. Tapping someone opens their page. A profile's
// "Friends with Maya R. and 7 others" opens it too, for friends in common.
export function FriendsVisitedSheet({
  friends, others = [], onClose, title = 'Who’s been here', inCommon = false,
}: {
  friends: ParkVisitorsSummary['friends'];
  others?: ParkVisitorsSummary['friends'];
  onClose: () => void;
  title?: string;
  /** Friends you share with someone: one list, so no headings, and a count of friends. */
  inCommon?: boolean;
}) {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const { height } = useWindowDimensions();
  const total = friends.length + others.length;

  // The backdrop fades and the card grows into place. The card itself never
  // fades: glass under a faded parent renders no material.
  const backdrop = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(0)).current;
  // Fades only on the way out (Dan, Dec 5: closing flashed as the card
  // vanished at full opacity); by then the glass doesn't matter.
  const cardFade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(grow, { toValue: 1, duration: 280, easing: Easing.bezier(0.2, 0.9, 0.3, 1.1), useNativeDriver: true }),
    ]).start();
  }, [backdrop, grow]);

  const closing = useRef(false);
  const dismiss = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(cardFade, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(grow, { toValue: 0.6, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(() => { onClose(); then?.(); });
  };

  const openProfile = (userId: string) => dismiss(() => router.push(`/user/${userId}` as never));

  const renderRow = (f: ParkVisitorsSummary['friends'][number]) => {
    const name = f.display_name ?? f.username ?? 'Explorer';
    return (
      <TouchableOpacity accessibilityRole="button"
        key={f.clerk_user_id}
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => openProfile(f.clerk_user_id)}
      >
        <Avatar url={f.avatar_url} name={name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
            <TeamStar id={f.clerk_user_id} username={f.username} size={14} />
          </View>
          {f.username ? <Text style={styles.sub} numberOfLines={1}>@{f.username}</Text> : null}
        </View>
        <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
      </TouchableOpacity>
    );
  };

  const countLine = inCommon ? `${total} ${total === 1 ? 'friend' : 'friends'}` : [
    `${total} ${total === 1 ? 'person' : 'people'}`,
    friends.length ? `${friends.length} ${friends.length === 1 ? 'friend' : 'friends'}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => dismiss()} statusBarTranslucent>
      <View style={styles.overlay} collapsable={false} onAccessibilityEscape={() => dismiss()}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdrop }]} pointerEvents="none">
          <BlurView intensity={30} tint={isDark ? 'dark' : 'default'} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,6,5,0.5)' }]} />
        </Animated.View>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => dismiss()} accessible={false} />

        <Animated.View
          style={[styles.card, {
            maxHeight: height * 0.7,
            opacity: cardFade,
            transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
          }]}
        >
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              {total > 0 && <Text style={styles.count}>{countLine}</Text>}
            </View>
            <GlassButton style={styles.close} onPress={() => dismiss()} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.ink} />
            </GlassButton>
          </View>

          {total === 0 ? (
            <Text style={styles.empty}>No one has visited yet.</Text>
          ) : (
            <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10 }}>
              {friends.length > 0 && (
                <>
                  {!inCommon && <Text accessibilityRole="header" style={styles.sectionLabel}>Friends</Text>}
                  {friends.map(renderRow)}
                </>
              )}
              {others.length > 0 && (
                <>
                  <Text accessibilityRole="header" style={styles.sectionLabel}>From the community</Text>
                  {others.map(renderRow)}
                </>
              )}
            </ScrollView>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%', maxWidth: 420,
    backgroundColor: C.surface, borderRadius: 24,
    borderWidth: 0.5, borderColor: C.hairline,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingLeft: 20, paddingRight: 12, paddingTop: 18, paddingBottom: 6,
  },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: C.ink, marginTop: 4 },
  count: { fontSize: 14, color: C.inkMute, marginTop: 2 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 15, color: C.inkMute, paddingHorizontal: 20, paddingVertical: 24 },
  sectionLabel: {
    fontSize: 13, fontWeight: '700', color: C.inkMute,
    paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingVertical: 9,
  },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 14, color: C.inkMute, marginTop: 1 },
});
