import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useFocusOnMount } from '@/lib/a11y';
import { badgeRarity, type Badge } from '@parkquest/types';
import { BadgePatch, badgeColor } from '@/components/BadgePatch';

// The Badge earned moment (v2.1 redesign): a near-black screen with a soft glow
// in the badge's color, a dashed stitch ring that sews itself around the
// spot, then the embroidered patch spinning in. "Badge earned", the name, the
// description and how rare it is. Share and Keep exploring. Reduce Motion:
// fades only.

const CREAM = '#F2EBDB';
const AMBER = '#E8A13F';
const PATCH = 230;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function BadgeMoment({ badge, more, reduceMotion, onShare, onDone }: {
  badge: Badge;
  /** How many more badges come after this one. */
  more: number;
  reduceMotion: boolean;
  onShare: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const color = badgeColor(badge);
  const fade = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const stitch = useRef(new Animated.Value(0)).current;
  const patch = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const buttons = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    [glow, stitch, patch, text, buttons].forEach(v => v.setValue(0));
    const d = (ms: number) => (reduceMotion ? 0 : ms);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 1, duration: d(1200), easing: Easing.out(Easing.quad), useNativeDriver: true }),
      // The stitch draws itself (an SVG prop, so not on the native driver).
      Animated.timing(stitch, { toValue: 1, duration: d(1100), delay: d(200), easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(patch, { toValue: 1, duration: reduceMotion ? 300 : 700, delay: d(550), easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
      Animated.timing(text, { toValue: 1, duration: 450, delay: d(1000), easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(buttons, { toValue: 1, duration: 400, delay: d(1250), easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), d(900));
    return () => clearTimeout(t);
  }, [badge.id, fade, glow, stitch, patch, text, buttons, reduceMotion]);

  // VoiceOver starts on the badge's name once it has faded in.
  const textRef = useRef<View>(null);
  useFocusOnMount(textRef, reduceMotion ? 500 : 1300, badge.id);

  const up = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity: fade }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.glow, {
          top: insets.top + 10,
          opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
          transform: [{ scale: reduceMotion ? 1 : glow.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        }]}
      >
        <Svg width={520} height={520}>
          <Defs>
            <RadialGradient id="badgeGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={color} stopOpacity={1} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={260} cy={260} r={260} fill="url(#badgeGlow)" />
        </Svg>
      </Animated.View>

      <View style={[styles.column, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 12 }]}>
        <View style={{ width: PATCH, height: PATCH }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View
            style={[StyleSheet.absoluteFill, !reduceMotion && {
              transform: [{ rotate: stitch.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }],
            }]}
          >
            <Svg width={PATCH} height={PATCH} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
              <AnimatedCircle
                cx={50} cy={50} r={49} fill="none" stroke={CREAM} strokeOpacity={0.7} strokeWidth={0.9}
                strokeDasharray="2.2 1.8"
                strokeDashoffset={stitch.interpolate({ inputRange: [0, 1], outputRange: [320, 0] })}
                opacity={stitch.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] })}
              />
            </Svg>
          </Animated.View>
          <Animated.View
            style={[styles.patch, {
              opacity: patch,
              transform: reduceMotion ? [] : [
                { scale: patch.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                { rotate: patch.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
              ],
            }]}
          >
            <BadgePatch emoji={badge.emoji} tier={badge.tier} size={PATCH - 16} earned design={badge} />
          </Animated.View>
        </View>

        <Animated.View ref={textRef} style={[styles.textBlock, up(text)]} accessible>
          <Text style={styles.kicker}>Badge earned</Text>
          <Text style={styles.name}>{badge.name}</Text>
          {!!badge.description && <Text style={styles.desc}>{badge.description}</Text>}
          {!!badgeRarity(badge.earned_pct) && <Text style={styles.rare}>{badgeRarity(badge.earned_pct)}</Text>}
        </Animated.View>

        <View style={{ flex: 1 }} />

        <Animated.View style={[styles.buttons, up(buttons)]}>
          <TouchableOpacity accessibilityRole="button" style={styles.shareBtn} onPress={onShare} activeOpacity={0.8}>
            <Ionicons name="share-outline" size={19} color={CREAM} />
            <Text style={styles.shareText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Share</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.doneBtn} onPress={onDone} activeOpacity={0.85}>
            <Text style={styles.doneText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{more > 0 ? 'Next badge' : 'Keep exploring'}</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#0C0B09', overflow: 'hidden' },
  glow: { position: 'absolute', left: '50%', marginLeft: -260, width: 520, height: 520 },
  column: { flex: 1, alignItems: 'center', paddingHorizontal: 26 },
  patch: {
    position: 'absolute', top: 8, left: 8, right: 8, bottom: 8,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 16 },
  },
  textBlock: { alignItems: 'center', marginTop: 28, maxWidth: 420 },
  kicker: { fontSize: 15, fontWeight: '700', color: AMBER },
  name: { fontSize: 34, fontWeight: '800', letterSpacing: -1, color: CREAM, marginTop: 4, textAlign: 'center' },
  desc: { fontSize: 16, lineHeight: 22, color: '#C9C1AF', marginTop: 6, textAlign: 'center' },
  rare: { fontSize: 13, color: '#8E8676', marginTop: 10 },
  buttons: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 420 },
  shareBtn: {
    flex: 1, minHeight: 52, paddingVertical: 6, borderRadius: 26, flexDirection: 'row', gap: 7,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,251,241,0.1)', borderWidth: 0.5, borderColor: 'rgba(255,251,241,0.2)',
  },
  shareText: { fontSize: 16, fontWeight: '700', color: CREAM },
  doneBtn: { flex: 1.4, minHeight: 52, paddingVertical: 6, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: CREAM },
  doneText: { fontSize: 16, fontWeight: '800', color: '#12110E' },
});
