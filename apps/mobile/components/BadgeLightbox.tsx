import { useCallback, useEffect, useRef } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, TouchableOpacity, View, useColorScheme, useWindowDimensions,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { BlurView } from 'expo-blur';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { badgeRarity, type BadgeDesign } from '@parkquest/types';
import { BadgePatch, badgeColor } from '@/components/BadgePatch';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C } from '@/lib/palette';

// The v2.1 redesign's badge lightbox: a centered card over the blurred page.
// The patch floats with a soft glow in its color, then the name and what it's
// for. Earned: the date and Share badge. Locked: "16 of 25" with a bar and
// "9 more to go". Every badge shows what counts and how rare it is. No tier
// names. Someone else's badge (owner set): "{name} earned this", then "You
// have this one too" or "You're at 6 of 10".

export interface LightboxBadge extends BadgeDesign {
  id: string;
  name: string;
  description?: string | null;
  emoji: string;
  tier: string;
  earned: boolean;
  earned_at: string | null;
  progress_current?: number | null;
  progress_target?: number | null;
  what_counts?: string[];
  earned_pct?: number | null;
}

const PATCH = 176;

export interface BadgeOwner {
  /** First name, e.g. "Priya". */
  name: string;
  youHaveIt: boolean;
  /** Your progress toward it, when you don't have it. */
  yours?: { have: number; goal: number } | null;
}

export function BadgeLightbox({ badge, owner, onClose, onShare }: {
  badge: LightboxBadge;
  /** Someone else's badge: theirs is earned; the lines below are about you. */
  owner?: BadgeOwner;
  onClose: () => void;
  /** Shown for your own earned badges. */
  onShare?: () => void;
}) {
  const isDark = useColorScheme() === 'dark';
  const { width, height } = useWindowDimensions();
  const cardW = Math.min(width - 44, 440);
  const color = badgeColor(badge);

  const backdrop = useRef(new Animated.Value(0)).current;
  const card = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    Animated.timing(card, {
      toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.9, 0.3, 1.15), useNativeDriver: true,
    }).start();
    // A gentle float, 4s a cycle, unless Reduce Motion is on.
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (reduce || cancelled) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]));
      loop.start();
    });
    return () => { cancelled = true; loop?.stop(); };
  }, [backdrop, card, float]);

  const leave = useCallback((then: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(card, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start(() => then());
  }, [backdrop, card]);

  const earned = owner ? true : badge.earned;
  const goal = badge.progress_target ?? 0;
  const have = Math.min(badge.progress_current ?? 0, goal);
  const showProgress = !owner && !badge.earned && goal > 0;
  const earnedOn = badge.earned_at
    ? new Date(badge.earned_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  const counts = badge.what_counts?.filter(Boolean) ?? [];
  // Nothing at all when no one has it yet (Dan, Dec 5); nearest 5% (Dec 6).
  const rare = badgeRarity(badge.earned_pct);

  // Animated views carry only transforms and opacity; palette colors sit on
  // plain views inside them (dynamic colors crash Animated styles).
  const cardStyle = {
    opacity: card,
    transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
  };
  const floatStyle = {
    transform: [
      { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
      { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] }) },
    ],
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => leave(onClose)} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdrop }]}>
        <BlurView intensity={30} tint={isDark ? 'dark' : 'default'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,6,5,0.55)' }]} />
      </Animated.View>
      {/* The backdrop and the card's tap-catcher aren't VoiceOver elements,
          or the whole card would read as one; escape (two-finger Z) closes. */}
      <Pressable style={styles.center} onPress={() => leave(onClose)} accessible={false} onAccessibilityEscape={() => leave(onClose)}>
        <Animated.View style={[{ width: cardW }, cardStyle]}>
          <Pressable style={[styles.card, { maxHeight: height - 100 }]} onPress={() => {}} accessible={false}>
            {/* Soft glow in the badge's color behind the patch. */}
            <Svg pointerEvents="none" width={420} height={360} style={[styles.glow, { left: cardW / 2 - 210 }]}>
              <Defs>
                <RadialGradient id="badgeGlow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={color} stopOpacity={0.35} />
                  <Stop offset="1" stopColor={color} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Ellipse cx={210} cy={180} rx={210} ry={180} fill="url(#badgeGlow)" />
            </Svg>
            <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={styles.content}>
              <Animated.View style={[styles.patch, floatStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <BadgePatch emoji={badge.emoji} tier={badge.tier} design={badge} size={PATCH} earned={earned} />
              </Animated.View>
              <Text style={styles.name} accessibilityRole="header">{badge.name}</Text>
              {badge.description ? <Text style={styles.desc}>{badge.description}</Text> : null}

              {owner ? (
                <>
                  <View style={styles.earned}>
                    <Ionicons name="checkmark" size={15} color={C.visited} />
                    <Text style={styles.earnedText}>{owner.name} earned this</Text>
                  </View>
                  {owner.youHaveIt ? (
                    <Text style={styles.you}>You have this one too</Text>
                  ) : owner.yours && owner.yours.goal > 0 ? (
                    <Text style={[styles.you, { color: C.inkSoft }]}>
                      You're at {Math.min(owner.yours.have, owner.yours.goal)} of {owner.yours.goal}
                    </Text>
                  ) : null}
                </>
              ) : badge.earned ? (
                <View style={styles.earned}>
                  <Ionicons name="checkmark" size={15} color={C.visited} />
                  <Text style={styles.earnedText}>{earnedOn ? `Earned ${earnedOn}` : 'Earned'}</Text>
                </View>
              ) : null}

              {showProgress && (
                <View
                  style={styles.progress}
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel="Progress"
                  accessibilityValue={{ min: 0, max: goal, now: have, text: `${have} of ${goal}, ${goal - have} more to go` }}
                >
                  <View style={styles.progressRow}>
                    <Text style={styles.progressCount}>{have} of {goal}</Text>
                    <Text style={styles.progressLeft}>{goal - have} more to go</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={{ height: '100%', width: `${(have / goal) * 100}%`, backgroundColor: color, borderRadius: 4 }} />
                  </View>
                </View>
              )}

              {(counts.length > 0 || rare) && (
                <View style={styles.facts}>
                  {counts.length > 0 && (
                    <Text style={styles.counts}>
                      <Text style={styles.countsLabel}>What counts. </Text>
                      {counts.join(' ')}
                    </Text>
                  )}
                  {rare ? <Text style={styles.rare}>{rare}</Text> : null}
                </View>
              )}

              {!owner && badge.earned && onShare && (
                <TouchableOpacity accessibilityRole="button" style={styles.share} onPress={() => leave(onShare)} activeOpacity={0.7}>
                  <Ionicons name="share-outline" size={18} color={C.ink} />
                  <Text style={styles.shareText}>Share badge</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
            <GlassButton style={styles.close} onPress={() => leave(onClose)} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={C.inkSoft} />
            </GlassButton>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    borderRadius: 30,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
    boxShadow: '0 30px 60px rgba(0,0,0,0.45)',
  },
  glow: {
    position: 'absolute',
    top: -120,
  },
  content: {
    paddingTop: 34,
    paddingHorizontal: 24,
    paddingBottom: 24,
    alignItems: 'center',
    gap: 10,
  },
  patch: {
    width: PATCH,
    height: PATCH,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 11,
    shadowOffset: { width: 0, height: 14 },
  },
  name: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: C.ink,
    textAlign: 'center',
    marginTop: 6,
  },
  desc: {
    fontSize: 16,
    lineHeight: 22,
    color: C.inkSoft,
    textAlign: 'center',
  },
  earned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: C.surfaceAlt,
    marginTop: 4,
  },
  earnedText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
  },
  you: {
    fontSize: 13.5,
    fontWeight: '600',
    color: C.visited,
  },
  progress: {
    alignSelf: 'stretch',
    marginTop: 6,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressCount: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
  },
  progressLeft: {
    fontSize: 14,
    fontWeight: '600',
    color: C.inkMute,
  },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: C.surfaceAlt,
    marginTop: 8,
    overflow: 'hidden',
  },
  facts: {
    alignSelf: 'stretch',
    borderTopWidth: 0.5,
    borderTopColor: C.hairline,
    marginTop: 8,
    paddingTop: 14,
    gap: 8,
  },
  counts: {
    fontSize: 13.5,
    lineHeight: 19,
    color: C.inkSoft,
  },
  countsLabel: {
    fontWeight: '700',
    color: C.ink,
  },
  rare: {
    fontSize: 13,
    color: C.inkMute,
  },
  share: {
    alignSelf: 'stretch',
    minHeight: 46, paddingVertical: 6,
    borderRadius: 23,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.surfaceAlt,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  shareText: {
    fontSize: 15,
    fontWeight: '700',
    color: C.ink,
  },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
