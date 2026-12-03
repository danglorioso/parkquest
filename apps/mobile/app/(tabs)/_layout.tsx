import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Icon, Label, NativeTabs } from 'expo-router/unstable-native-tabs';
import { DynamicColorIOS, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { STATIC, useColors } from '../../lib/palette';
import { LOG_BUTTON_RIGHT, LOG_BUTTON_SIZE, useLogButtonBottom } from '../../lib/tabBar';
import { LineIcon } from '../../components/LineIcon';
import { hasDrafts, onDraftsChanged } from '../../lib/drafts';
import { OnboardingWalkthrough } from '../../components/OnboardingWalkthrough';

// Apple's own tab bar (UITabBarController), so the selection lens, its
// magnification and the morphing are the real iOS 26 Liquid Glass. Search
// uses the system search role, which iOS draws as a separate circle.
// Re-tapping a tab returns to its first screen and scrolls to the top.

// Log a visit floats just above the Search circle (see lib/tabBar.ts): the
// system bar can't hold a custom orange button.
const FAB = LOG_BUTTON_SIZE;

function LogVisitButton() {
  const router = useRouter();
  const bottom = useLogButtonBottom();
  const [hasDraft, setHasDraft] = useState(false);

  useEffect(() => {
    hasDrafts().then(setHasDraft);
    return onDraftsChanged(() => { hasDrafts().then(setHasDraft); });
  }, []);

  return (
    <View pointerEvents="box-none" style={[styles.fabWrap, { bottom }]}>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push('/(modals)/log-visit');
        }}
        accessibilityLabel={hasDraft ? 'Log a park visit — draft saved' : 'Log a park visit'}
        accessibilityRole="button"
      >
        {({ pressed }) => (
          <>
            <LinearGradient colors={['#D97A47', '#C2602F']} style={[styles.fab, pressed && styles.fabPressed]}>
              <LineIcon name="plus" size={26} strokeWidth={2.4} color="#FFFBF1" />
            </LinearGradient>
            {hasDraft && <View style={styles.draftDot} />}
          </>
        )}
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const C = useColors();
  // Selected tab: the theme color, or cream in dark mode, as in the design.
  const selected = Platform.OS === 'ios'
    ? DynamicColorIOS({ light: C.primary, dark: '#FFFBF1' })
    : C.primary;

  return (
    <>
      <NativeTabs minimizeBehavior="onScrollDown" tintColor={selected}>
        {/* Explore is the Parks list until the v3 Explore screen is built. */}
        <NativeTabs.Trigger name="parks">
          <Label>Explore</Label>
          <Icon sf={{ default: 'safari', selected: 'safari.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="map">
          <Label>Map</Label>
          <Icon sf={{ default: 'map', selected: 'map.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="feed">
          <Label>Feed</Label>
          <Icon sf={{ default: 'newspaper', selected: 'newspaper.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <Label>You</Label>
          <Icon sf={{ default: 'person', selected: 'person.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="search" role="search">
          <Label>Search</Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      <LogVisitButton />
      <OnboardingWalkthrough />
    </>
  );
}

const styles = StyleSheet.create({
  fabWrap: {
    position: 'absolute',
    right: LOG_BUTTON_RIGHT,
  },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 6px 14px rgba(197,107,61,0.45)',
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
  },
  // A draft is waiting: a 10pt dot with a 2pt ring that matches the page,
  // so it reads as cut out of the button.
  draftDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#E5484D',
    borderWidth: 2,
    borderColor: STATIC.bg,
  },
});
