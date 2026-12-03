import { useEffect, useState } from 'react';
import { useNavigationContainerRef, useRouter } from 'expo-router';
import { Icon, Label, NativeTabs } from 'expo-router/unstable-native-tabs';
import { DeviceEventEmitter, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { STATIC, usePalette } from '../../lib/palette';
import { theme } from '../../lib/theme';
import { LOG_BUTTON_RIGHT, LOG_BUTTON_SIZE, useLogButtonBottom } from '../../lib/tabBar';
import { LineIcon } from '../../components/LineIcon';
import { hasDrafts, onDraftsChanged } from '../../lib/drafts';
import { OnboardingWalkthrough } from '../../components/OnboardingWalkthrough';

// Apple's own tab bar (UITabBarController), so the selection lens, its
// magnification and the morphing are the real iOS 26 Liquid Glass. Search
// uses the system search role, which iOS draws as a separate circle.
// Re-tapping a tab returns to its first screen and scrolls to the top, except
// Feed and Map, which handle a second tap themselves (useTabReselect).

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

// A second tap on the selected tab that iOS doesn't handle itself (popping a
// pushed screen or scrolling to the top) reaches JavaScript as a jump to the
// tab that's already selected. Feed then scrolls to the top and refreshes,
// and Map goes back to its home view, as they did with the custom tab bar.
// The action event fires before the state changes, so the selected tab read
// here is the one the tap started from.
type NavState = { index?: number; routes: { name: string; state?: NavState }[] };

// Expo Router nests the app under a root route, so look for the tabs at any depth.
function findTabs(state: NavState | undefined): NavState | undefined {
  for (const route of state?.routes ?? []) {
    if (route.name === '(tabs)') return route.state;
    const nested = findTabs(route.state);
    if (nested) return nested;
  }
  return undefined;
}

function useTabReselect() {
  const navigation = useNavigationContainerRef();
  useEffect(() => {
    return navigation.addListener('__unsafe_action__', ({ data }) => {
      if (data.action.type !== 'JUMP_TO') return;
      const name = (data.action.payload as { name?: string } | undefined)?.name;
      const tabs = findTabs(navigation.getRootState() as NavState | undefined);
      const selected = tabs?.routes[tabs.index ?? 0]?.name;
      if (!name || name !== selected) return;
      if (name === 'feed') DeviceEventEmitter.emit('feedTabPress');
      if (name === 'map') DeviceEventEmitter.emit('mapTabPress');
    });
  }, [navigation]);
}

export default function TabsLayout() {
  const { paletteId } = usePalette();
  useTabReselect();

  return (
    <>
      {/* Selected tab in the theme's text color: green with the default
          Forest theme, in light and dark mode. */}
      <NativeTabs minimizeBehavior="onScrollDown" tintColor={theme.primaryText[paletteId]}>
        {/* Explore is the Parks list until the v3 Explore screen is built. */}
        <NativeTabs.Trigger name="parks">
          <Label>Explore</Label>
          <Icon sf={{ default: 'safari', selected: 'safari.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="map" disableScrollToTop>
          <Label>Map</Label>
          <Icon sf={{ default: 'map', selected: 'map.fill' }} />
        </NativeTabs.Trigger>
        {/* iOS still pops a pushed post on a second tap; at the top of the
            stack, the tap reaches useTabReselect instead of scrolling. */}
        <NativeTabs.Trigger name="feed" disableScrollToTop>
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
