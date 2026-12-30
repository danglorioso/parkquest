import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated, Easing, Pressable, StyleSheet, View, useColorScheme, useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C } from '@/lib/palette';

/** Closes the popup, then runs `then` (to open a page once it's gone). */
export type DismissPopup = (then?: () => void) => void;

// A centered popup holding a list, in the badge popup's style (v2.1 redesign;
// Dan, Dec 5): blurred backdrop, and a card with a title, a count, and the
// glass close. Who's been to a park (FriendsVisitedSheet) and the parks you
// and someone share (ParksSheet).
export function PopupCard({ title, count, onClose, children }: {
  title: string;
  count?: string;
  onClose: () => void;
  /** Lists shrink to fit the card: give a FlatList or ScrollView `flexShrink: 1`. */
  children: (dismiss: DismissPopup) => ReactNode;
}) {
  const isDark = useColorScheme() === 'dark';
  const { height } = useWindowDimensions();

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
  const dismiss: DismissPopup = then => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(cardFade, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(grow, { toValue: 0.6, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(() => { onClose(); then?.(); });
  };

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
              {count ? <Text style={styles.count}>{count}</Text> : null}
            </View>
            <GlassButton style={styles.close} onPress={() => dismiss()} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.ink} />
            </GlassButton>
          </View>
          {children(dismiss)}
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
});
