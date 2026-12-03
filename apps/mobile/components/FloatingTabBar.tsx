import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { STATIC, colorStr, dyn, useColors } from '@/lib/palette';
import { GlassView, GlassContainer, liquidGlassAvailable } from '@/lib/glass';
import { LineIcon } from '@/components/LineIcon';
import { SearchOverlay } from '@/components/SearchOverlay';

// v3 tab bar: one glass capsule (Explore · Map · + · Feed · You) with a glass
// lens on the selected tab, and Search as its own glass circle to the right.
// The bar, the lens and the circle share one GlassContainer, so the system
// material blends them together.
const BAR_H = 60;
const SIDE_MARGIN = 8;
const GAP = 8;            // between the capsule and the search circle
const SEARCH = 60;
const END_PAD = 7;        // keeps the end tabs clear of the capsule's rounded ends
const FAB_SLOT = 56;      // the + is 44pt, centered in a 56pt slot
const LENS_H = BAR_H - 5 * 2;
// Until the iPad sidebar replaces it, the bar stops stretching here.
const MAX_ROW_W = 520;

const SPRING = { damping: 16, stiffness: 220, mass: 0.7 };
// Critically damped so the lens settles onto the target slot without
// sliding past it and springing back (critical damping ≈ 2√(k·m) ≈ 25)
const SLIDE_SPRING = { damping: 26, stiffness: 220, mass: 0.7 };
// Underdamped on purpose — the press-and-hold swell should wobble into
// place like a water droplet (Apple Music's tab bar hold behavior), not
// glide there.
const DROPLET_SPRING = { damping: 12, stiffness: 320, mass: 0.7 };
// How much the lens swells while the active tab is held. Matches the
// drag grow (1.15) plus a touch more so the hold reads as its own state.
const HOLD_SCALE = 1.22;

function bottomOffset(insetBottom: number) {
  return Math.max(insetBottom - 8, 12);
}

/**
 * Vertical space the floating bar occupies above the screen edge.
 * Scrollable screens under the tabs should use this as their bottom
 * content padding so the last items can scroll clear of the bar.
 */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return bottomOffset(insets.bottom) + BAR_H + 12;
}

export default function FloatingTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const C = useColors();
  const isDark = useColorScheme() === 'dark';
  const { width: screenW } = useWindowDimensions();
  const [searchOpen, setSearchOpen] = useState(false);
  const glass = liquidGlassAvailable && GlassView != null && GlassContainer != null;

  // Geometry comes straight from the window width, so the lens is in place
  // on the first frame.
  const rowW = Math.min(screenW - SIDE_MARGIN * 2, MAX_ROW_W);
  const capsuleW = rowW - GAP - SEARCH;
  const routes = state.routes;
  const isFab = useCallback(
    (i: number) => !!descriptors[routes[i].key].options.tabBarButton,
    [routes, descriptors],
  );
  const fabCount = routes.filter((_, i) => isFab(i)).length;
  const tabW = (capsuleW - END_PAD * 2 - fabCount * FAB_SLOT) / (routes.length - fabCount);
  // Left edge and width of every slot, in capsule coordinates.
  const slots = useMemo(() => {
    let x = END_PAD;
    return routes.map((_, i) => {
      const w = isFab(i) ? FAB_SLOT : tabW;
      const slot = { x, w, center: x + w / 2 };
      x += w;
      return slot;
    });
  }, [routes, isFab, tabW]);
  const centers = slots.map((s) => s.center);
  // Slots the lens can land on (everything except the + slot)
  const navigable = useMemo(
    () => routes.map((_, i) => (isFab(i) ? -1 : i)).filter((i) => i >= 0),
    [routes, isFab],
  );
  const fabIndex = useMemo(() => routes.findIndex((_, i) => isFab(i)), [routes, isFab]);
  const fabStart = fabIndex >= 0 ? slots[fabIndex].x : -1;
  const minX = centers[navigable[0]] ?? 0;
  const maxX = centers[navigable[navigable.length - 1]] ?? capsuleW;

  const lensCx = useSharedValue(centers[state.index] ?? -1000);
  const lensScale = useSharedValue(1);
  // Velocity-driven squash & stretch: >1 = wider and flatter while sliding fast
  const stretch = useSharedValue(1);
  const dragging = useSharedValue(0);
  const slot = useSharedValue(state.index);
  const overFab = useSharedValue(0);

  useEffect(() => {
    slot.value = state.index;
    const cx = centers[state.index];
    if (cx == null) return;
    if (dragging.value === 0) {
      // Slide only — no scale pulse. The droplet swell is reserved for
      // press-and-hold (holdLens) and dragging.
      lensCx.value = withSpring(cx, SLIDE_SPRING);
    }
  }, [state.index, capsuleW]);

  const switchTo = useCallback(
    (index: number) => {
      const route = routes[index];
      navigation.navigate(route.name, route.params);
    },
    [routes, navigation],
  );

  const tick = useCallback(() => {
    Haptics.selectionAsync();
  }, []);

  // Press-and-hold on the active tab swells the glass lens (droplet), and
  // releasing settles it back. The lens is a real GlassView inside the bar's
  // shared GlassContainer, so at hold scale the materials melt together the
  // way Apple's own tab bar selection does.
  const holdLens = useCallback((held: boolean) => {
    // A drag cancels the Pressable (onPressOut fires as the pan activates) —
    // don't let that release shrink the lens mid-drag; onFinalize owns the
    // settle in that path.
    if (!held && dragging.value === 1) return;
    lensScale.value = withSpring(held ? HOLD_SCALE : 1, held ? DROPLET_SPRING : SPRING);
  }, [lensScale, dragging]);

  // Dropping the drag on the + slot opens Log a visit, same as tapping it.
  // The slot has no navigable index of its own, so this can't go through
  // switchTo/navigation.navigate.
  const openLogVisit = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/(modals)/log-visit');
  }, [router]);

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-16, 16])
    .onStart(() => {
      dragging.value = 1;
      overFab.value = 0;
      lensScale.value = withSpring(1.15, SPRING);
    })
    .onUpdate((e) => {
      const x = Math.min(Math.max(e.x, minX), maxX);
      lensCx.value = x;
      // Ease toward a velocity-based stretch so jittery velocity reads smoothly
      const target = 1 + Math.min(Math.abs(e.velocityX) / 1100, 0.5);
      stretch.value = stretch.value + (target - stretch.value) * 0.25;
      let best = slot.value;
      let bestDist = Number.MAX_VALUE;
      for (const i of navigable) {
        const d = Math.abs(centers[i] - x);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      if (best !== slot.value) {
        slot.value = best;
        runOnJS(tick)();
      }
      // The + has no navigable slot of its own, but fire a tick when the
      // drag crosses under it so it still reads as a real button.
      if (fabStart >= 0) {
        const isOverFab = x >= fabStart && x <= fabStart + FAB_SLOT ? 1 : 0;
        if (isOverFab !== overFab.value) {
          overFab.value = isOverFab;
          if (isOverFab === 1) runOnJS(tick)();
        }
      }
    })
    .onEnd(() => {
      // Navigate only once the finger lifts, not while sliding
      if (overFab.value === 1) {
        runOnJS(openLogVisit)();
      } else {
        runOnJS(switchTo)(slot.value);
      }
    })
    .onFinalize(() => {
      dragging.value = 0;
      overFab.value = 0;
      lensScale.value = withSpring(1, SPRING);
      stretch.value = withSpring(1, SPRING);
      lensCx.value = withSpring(centers[slot.value] ?? lensCx.value, SLIDE_SPRING);
    });

  // Stretch by animating width at a fixed corner radius: the droplet gets
  // wider with straight edges (a capsule), instead of scaling into an oval.
  const lensStyle = useAnimatedStyle(() => {
    const w = tabW * stretch.value;
    const h = LENS_H * (1 - (stretch.value - 1) * 0.5);
    return {
      width: w,
      height: h,
      top: (BAR_H - h) / 2,
      transform: [
        { translateX: lensCx.value - w / 2 },
        { scale: lensScale.value },
      ],
    };
  });

  const lens = (
    <Animated.View style={[styles.lens, lensStyle]} pointerEvents="none">
      {glass && GlassView ? (
        /* "clear" = the fully transparent water-droplet material, same as a
           native UISlider knob — "regular" frosts it into a milky pill. */
        <GlassView style={styles.lensFill} glassEffectStyle="clear" isInteractive />
      ) : (
        <View style={[styles.lensFill, styles.lensFallback, { backgroundColor: `${C.primary}14` }]} />
      )}
    </Animated.View>
  );

  const fallbackSurface = (style: object) => (
    <View style={[styles.fallback, style]} pointerEvents="none">
      {Platform.OS === 'ios' && (
        <BlurView
          intensity={90}
          tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor:
              Platform.OS === 'ios'
                ? (isDark ? 'rgba(32,29,23,0.18)' : 'rgba(255,251,241,0.18)')
                : 'rgba(255,251,241,0.92)',
          },
        ]}
      />
    </View>
  );

  const capsuleBox = { left: 0, width: capsuleW };
  const searchBox = { left: capsuleW + GAP };
  const inkMute = colorStr(STATIC.inkMute);
  const selected = isDark ? '#FFFBF1' : C.primary;

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[
          styles.wrap,
          { bottom: bottomOffset(insets.bottom), left: (screenW - rowW) / 2, width: rowW },
        ]}
      >
        {glass && GlassView && GlassContainer ? (
          /* Two stacked GlassViews outside a container can't sample each
             other (the lower one renders opaque white); inside one, the
             shapes also melt together like Apple's own tab bar. */
          <GlassContainer style={StyleSheet.absoluteFill} pointerEvents="none">
            <GlassView style={[styles.capsule, capsuleBox]} glassEffectStyle="regular" />
            {lens}
            <GlassView style={[styles.search, searchBox]} glassEffectStyle="regular" />
          </GlassContainer>
        ) : (
          <>
            {fallbackSurface([styles.capsule, styles.shadow, capsuleBox])}
            {lens}
            {fallbackSurface([styles.search, styles.shadow, searchBox])}
          </>
        )}

        <GestureDetector gesture={pan}>
          <View style={[styles.row, capsuleBox]}>
            {routes.map((route, index) => {
              const { options } = descriptors[route.key];

              if (options.tabBarButton) {
                return (
                  <View key={route.key} style={styles.fabSlot}>
                    {options.tabBarButton({} as never)}
                  </View>
                );
              }

              const focused = state.index === index;
              const color = focused ? selected : inkMute;
              return (
                <Pressable
                  key={route.key}
                  style={[styles.tab, { width: tabW }]}
                  accessibilityRole="button"
                  accessibilityState={focused ? { selected: true } : {}}
                  accessibilityLabel={options.title ?? route.name}
                  onPressIn={() => { if (focused) holdLens(true); }}
                  onPressOut={() => { if (focused) holdLens(false); }}
                  onPress={() => {
                    const event = navigation.emit({
                      type: 'tabPress',
                      target: route.key,
                      canPreventDefault: true,
                    });
                    if (!focused && !event.defaultPrevented) {
                      Haptics.selectionAsync();
                      navigation.navigate(route.name, route.params);
                    }
                  }}
                >
                  {options.tabBarIcon?.({ focused, color, size: 21 })}
                  <Text numberOfLines={1} style={[styles.label, { color }]}>
                    {options.title ?? route.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </GestureDetector>

        <Pressable
          style={[styles.search, styles.searchButton, searchBox]}
          accessibilityRole="button"
          accessibilityLabel="Search"
          onPress={() => {
            Haptics.selectionAsync();
            setSearchOpen(true);
          }}
        >
          <LineIcon name="search" size={20} strokeWidth={2.3} color={colorStr(STATIC.inkSoft)} />
        </Pressable>
      </View>
      <SearchOverlay visible={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    height: BAR_H,
  },
  capsule: {
    position: 'absolute',
    top: 0,
    height: BAR_H,
    borderRadius: BAR_H / 2,
  },
  search: {
    position: 'absolute',
    top: 0,
    width: SEARCH,
    height: SEARCH,
    borderRadius: SEARCH / 2,
  },
  searchButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Only where real Liquid Glass isn't available (Expo Go, older iOS,
  // Android). Liquid Glass draws its own depth, and an RN shadow on an
  // ancestor would flatten it, so the shadow is fallback-only.
  shadow: {
    shadowColor: '#1B1A16',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 12,
  },
  fallback: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: STATIC.hairline,
    backgroundColor: dyn('rgba(255,251,241,0.3)', 'rgba(32,29,23,0.35)'),
  },
  row: {
    position: 'absolute',
    top: 0,
    height: BAR_H,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: END_PAD,
  },
  tab: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  fabSlot: {
    width: FAB_SLOT,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  lens: {
    position: 'absolute',
    left: 0,
  },
  lensFill: {
    flex: 1,
    // Fixed radius: corner curvature stays constant while the width animates
    borderRadius: LENS_H / 2,
    overflow: 'hidden',
  },
  lensFallback: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.7)',
  },
});
