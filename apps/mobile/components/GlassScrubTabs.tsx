import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import SegmentedControl from '@react-native-segmented-control/segmented-control';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { GlassIconBg } from '@/components/GlassIconBg';
import { useColors, usePalette } from '@/lib/palette';
import { themeStrings } from '@/lib/theme';

// Inset between the track's outer edge and the sliding indicator/labels —
// matches the app's other thin glass pills (GlassIconBg callers).
const PAD = 3;
const SPRING = { damping: 20, stiffness: 260, mass: 0.7 };

// Thin Liquid-Glass segmented control whose highlight is a single indicator
// that follows your finger continuously across segments — like the built-in
// iOS mode/segment switchers (Camera's mode strip, Control Center groups).
// Built on react-native-gesture-handler + reanimated, the same combo
// FloatingTabBar.tsx already uses for its own drag-to-select bubble — a
// first pass used the classic PanResponder + JS-driven Animated.Value, but
// its move handler compared the live touch position against this
// component's own `active` PROP, which only updates once React re-renders
// this component after `onChange` round-trips back down — one render
// behind the gesture itself. Near the segment boundary that lag caused
// redundant onChange calls (each one forcing the PARENT, e.g. the whole
// park page, to re-render mid-drag — the actual source of the jitter and
// of the glass rendering appearing to drop out while scrubbing), and a
// release could snap the indicator toward a stale target, parking it on
// the wrong side of the boundary. Reanimated shared values fix this at the
// root: `slotIndex` below is read AND written on the UI thread inside the
// gesture worklet itself, same frame, so there's nothing to race.
type TabsProps<T> = {
  segments: { key: T; label: string }[]; active: T; onChange: (key: T) => void;
  /** 'small': the shorter version, such as You / Everyone on a park's Community tab. */
  size?: 'regular' | 'small';
};

// iOS (Dan, Dec 4): Apple's own segmented control, in its own colors. Its
// drag-across-segments and Liquid Glass lens are built in. Custom track and
// tint colors were tried and dropped (Dan, Dec 5): a backgroundColor paints
// a square box behind the rounded track on iOS 26, and the tinted selected
// segment was hard to see. The selected label takes the theme's text color
// instead (Dan, Dec 11). The hand-built version below stays for other
// platforms.
export function GlassScrubTabs<T extends string | number>(props: TabsProps<T>) {
  if (Platform.OS === 'ios') return <NativeSegments {...props} />;
  return <ScrubTabs {...props} />;
}

function NativeSegments<T extends string | number>({ segments, active, onChange, size = 'regular' }: TabsProps<T>) {
  const dark = useColorScheme() === 'dark';
  const { paletteId } = usePalette();
  const fontSize = size === 'small' ? 13 : 14;
  const activeColor = themeStrings[dark ? 'dark' : 'light'].primaryText[paletteId];
  // When the control's width changes after it's on screen, a fresh native
  // control replaces it at the new width. iPad's form sheets lay their
  // content out at the full window width first and then shrink it to the
  // sheet (Settings, Dec 25), and UIKit slid the selected segment's highlight
  // in from past the sheet's right edge. A new control starts with its
  // highlight already in place. iPhone sheets keep one width, so nothing
  // changes there.
  const lastWidth = useRef(0);
  const [generation, setGeneration] = useState(0);
  return (
    <View
      onLayout={e => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (lastWidth.current && w !== lastWidth.current) setGeneration(g => g + 1);
        lastWidth.current = w;
      }}
    >
    <SegmentedControl
      key={generation}
      values={segments.map(s => s.label)}
      selectedIndex={Math.max(0, segments.findIndex(s => s.key === active))}
      onChange={e => {
        const seg = segments[e.nativeEvent.selectedSegmentIndex];
        if (!seg || seg.key === active) return;
        Haptics.selectionAsync();
        onChange(seg.key);
      }}
      appearance={dark ? 'dark' : 'light'}
      fontStyle={{ fontSize, fontWeight: '600' }}
      activeFontStyle={{ fontSize, fontWeight: '700', color: activeColor }}
      style={size === 'small' ? styles.nativeSmall : styles.native}
    />
    </View>
  );
}

function ScrubTabs<T extends string | number>({ segments, active, onChange }: TabsProps<T>) {
  const C = useColors();
  const [innerWidth, setInnerWidth] = useState(0);
  const segWidth = innerWidth > 0 ? innerWidth / segments.length : 0;

  const indexOf = (key: T) => Math.max(0, segments.findIndex(s => s.key === key));

  const indicatorX = useSharedValue(0);
  const slotIndex = useSharedValue(indexOf(active));
  const dragging = useSharedValue(0);

  // Snaps the indicator to the active segment whenever it changes from
  // OUTSIDE a drag (a plain tap elsewhere in the app, the parent switching
  // tabs programmatically, or the very first layout) — skipped mid-drag so
  // this doesn't fight the gesture's own live-follow.
  useEffect(() => {
    if (dragging.value === 1 || segWidth === 0) return;
    const idx = indexOf(active);
    slotIndex.value = idx;
    indicatorX.value = withSpring(idx * segWidth, SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, segWidth]);

  // Plain JS-thread callbacks the gesture worklet hands off to via runOnJS
  // — Haptics and onChange both need the JS thread, not the UI thread the
  // worklet itself runs on.
  const notify = (key: T) => onChange(key);
  const tick = () => Haptics.selectionAsync();

  const pan = Gesture.Pan()
    // Requires real horizontal movement before this claims the gesture at
    // all, and releases to whatever's underneath (the page's own vertical
    // ScrollView) the moment vertical movement dominates instead — without
    // these, ANY drag starting on the pill, including a plain scroll of
    // the page with a finger that happens to land here, got claimed and
    // flipped tabs. Same recipe as the passport's edge-swipe-to-close.
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onStart(() => {
      dragging.value = 1;
    })
    .onUpdate(e => {
      if (segWidth === 0) return;
      // e.x is relative to the track View the GestureDetector wraps, which
      // includes the track's own padding — shift into the padded-out inner
      // coordinate space, then center the indicator under the finger.
      const raw = e.x - PAD - segWidth / 2;
      const clamped = Math.min(Math.max(raw, 0), innerWidth - segWidth);
      indicatorX.value = clamped;
      const idx = Math.min(segments.length - 1, Math.max(0, Math.round(clamped / segWidth)));
      if (idx !== slotIndex.value) {
        slotIndex.value = idx;
        runOnJS(tick)();
        runOnJS(notify)(segments[idx].key);
      }
    })
    .onFinalize(() => {
      dragging.value = 0;
      if (segWidth > 0) {
        indicatorX.value = withSpring(slotIndex.value * segWidth, SPRING);
      }
    });

  // Plain tap on the inactive side — Pan requires real movement to activate,
  // so a tap with no drag never reaches its onUpdate; this gesture picks up
  // whatever Pan fails to claim (Exclusive gives Pan first refusal) and jumps
  // straight to the tapped segment with the same spring used on drag release.
  const tap = Gesture.Tap().onEnd(e => {
    if (segWidth === 0) return;
    const idx = Math.min(segments.length - 1, Math.max(0, Math.floor((e.x - PAD) / segWidth)));
    if (idx !== slotIndex.value) {
      slotIndex.value = idx;
      runOnJS(tick)();
      runOnJS(notify)(segments[idx].key);
    }
    indicatorX.value = withSpring(idx * segWidth, SPRING);
  });

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segWidth,
    transform: [{ translateX: indicatorX.value }],
  }));

  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View
        style={styles.track}
        onLayout={e => setInnerWidth(e.nativeEvent.layout.width - PAD * 2)}
      >
        <GlassIconBg borderRadius={17} interactive={false} />
        {segWidth > 0 && (
          <Animated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]}>
            <GlassIconBg tintColor={C.primary} borderRadius={14} />
          </Animated.View>
        )}
        <View style={styles.row} pointerEvents="none">
          {segments.map(s => (
            <View key={s.key} style={styles.btn}>
              <Text
                style={[styles.text, { color: s.key === active ? C.onPrimary : C.inkMute }]}
                numberOfLines={1}
              >
                {s.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // The system control's height on iOS 26, and a compact one.
  native: { height: 36 },
  nativeSmall: { height: 32 },
  track: {
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    padding: PAD,
  },
  indicator: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
});
