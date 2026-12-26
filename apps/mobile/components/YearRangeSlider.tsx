import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { STATIC as C, useColors } from '@/lib/palette';

// A line from the first year to the last with a handle at each end: drag
// either one in to narrow the years (Dan, Dec 24; the journal's filters).
// One pan on the whole line takes whichever handle is nearer the finger, or,
// when they sit together, the one in the direction you drag. The handles
// follow the finger on the UI thread, step to whole years with a tick, and
// settle on the year when you let go. Colors sit on plain inner Views:
// dynamic colors crash in Reanimated styles.

const THUMB = 28;
const TRACK_H = 4;
const LINE_H = 44; // tall enough to grab comfortably; the line runs through the middle
const SPRING = { damping: 22, stiffness: 260, mass: 0.6 };
// Year marks on the line, while they're at least this far apart.
const TICK_MIN_GAP = 7;

export function YearRangeSlider({ min, max, value, onChange }: {
  /** First and last year on the line (max > min). */
  min: number;
  max: number;
  /** The picked years, both included. */
  value: [number, number];
  onChange: (from: number, to: number) => void;
}) {
  const T = useColors();
  const steps = Math.max(1, max - min);
  // How far a handle travels, in px: the line's width less a handle.
  const [travelW, setTravelW] = useState(0);
  const travel = useSharedValue(0);
  const lo = useSharedValue(0);
  const hi = useSharedValue(0);
  const loIdx = useSharedValue(value[0] - min);
  const hiIdx = useSharedValue(value[1] - min);
  const active = useSharedValue(0); // 0 none, 1 the left handle, 2 the right
  const grab = useSharedValue(0);
  const dragging = useSharedValue(false);
  const placed = useRef(false);

  // Follow the picked years when they change from outside (Reset, a chip,
  // VoiceOver) and when the width does. Not mid-drag: the drag sets them.
  useEffect(() => {
    if (!travelW || dragging.value) return;
    travel.value = travelW;
    loIdx.value = value[0] - min;
    hiIdx.value = value[1] - min;
    const a = (loIdx.value / steps) * travelW;
    const b = (hiIdx.value / steps) * travelW;
    if (placed.current) {
      lo.value = withSpring(a, SPRING);
      hi.value = withSpring(b, SPRING);
    } else {
      lo.value = a; hi.value = b; placed.current = true;
    }
  // Shared values are stable refs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travelW, value[0], value[1], min, steps]);

  const emit = (a: number, b: number) => {
    Haptics.selectionAsync().catch(() => {});
    onChange(min + a, min + b);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-14, 14])
    .onStart(e => {
      // Where the finger came down, in handle positions.
      const x0 = e.x - e.translationX - THUMB / 2;
      const dl = Math.abs(x0 - lo.value);
      const dh = Math.abs(x0 - hi.value);
      active.value = dl < dh ? 1 : dh < dl ? 2 : e.translationX < 0 ? 1 : 2;
      grab.value = x0 - (active.value === 1 ? lo.value : hi.value);
      dragging.value = true;
    })
    .onUpdate(e => {
      if (!active.value || travel.value <= 0) return;
      const x = e.x - THUMB / 2 - grab.value;
      const step = travel.value / steps;
      if (active.value === 1) {
        lo.value = Math.min(Math.max(x, 0), hi.value);
        const i = Math.round(lo.value / step);
        if (i !== loIdx.value) { loIdx.value = i; runOnJS(emit)(i, hiIdx.value); }
      } else {
        hi.value = Math.max(Math.min(x, travel.value), lo.value);
        const i = Math.round(hi.value / step);
        if (i !== hiIdx.value) { hiIdx.value = i; runOnJS(emit)(loIdx.value, i); }
      }
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      const step = travel.value / steps;
      lo.value = withSpring(loIdx.value * step, SPRING);
      hi.value = withSpring(hiIdx.value * step, SPRING);
      active.value = 0;
      dragging.value = false;
    });

  const loStyle = useAnimatedStyle(() => ({ transform: [{ translateX: lo.value }] }));
  const hiStyle = useAnimatedStyle(() => ({ transform: [{ translateX: hi.value }] }));
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: lo.value }],
    width: Math.max(0, hi.value - lo.value),
  }));

  const onLayout = (e: LayoutChangeEvent) => setTravelW(Math.max(0, e.nativeEvent.layout.width - THUMB));
  const showTicks = travelW > 0 && travelW / steps >= TICK_MIN_GAP;

  // VoiceOver: each handle is its own adjustable control.
  const a11y = (which: 'from' | 'to') => ({
    accessible: true,
    accessibilityRole: 'adjustable' as const,
    accessibilityLabel: which === 'from' ? 'From year' : 'To year',
    accessibilityValue: { text: String(which === 'from' ? value[0] : value[1]) },
    accessibilityActions: [{ name: 'increment' as const }, { name: 'decrement' as const }],
    onAccessibilityAction: (ev: { nativeEvent: { actionName: string } }) => {
      const d = ev.nativeEvent.actionName === 'increment' ? 1 : -1;
      if (which === 'from') onChange(Math.min(Math.max(value[0] + d, min), value[1]), value[1]);
      else onChange(value[0], Math.max(Math.min(value[1] + d, max), value[0]));
    },
  });

  return (
    <View>
      <GestureDetector gesture={pan}>
        <View style={styles.line} onLayout={onLayout}>
          <View style={[styles.track, { backgroundColor: C.hairline }]} />
          {showTicks && (
            <View style={styles.ticks} pointerEvents="none">
              {Array.from({ length: steps + 1 }, (_, i) => (
                <View
                  key={i}
                  style={[styles.tick, { left: THUMB / 2 + (i / steps) * travelW - 0.5, backgroundColor: C.inkMute }]}
                />
              ))}
            </View>
          )}
          <Reanimated.View style={[styles.fill, fillStyle]} pointerEvents="none">
            <View style={[StyleSheet.absoluteFill, { backgroundColor: T.primary, borderRadius: TRACK_H / 2 }]} />
          </Reanimated.View>
          <Reanimated.View style={[styles.thumbWrap, loStyle]} {...a11y('from')}>
            <View style={[styles.thumb, { backgroundColor: C.surface, borderColor: C.hairline }]} />
          </Reanimated.View>
          <Reanimated.View style={[styles.thumbWrap, hiStyle]} {...a11y('to')}>
            <View style={[styles.thumb, { backgroundColor: C.surface, borderColor: C.hairline }]} />
          </Reanimated.View>
        </View>
      </GestureDetector>
      <View style={styles.ends} pointerEvents="none">
        <Text style={styles.endText}>{min}</Text>
        <Text style={styles.endText}>{max}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { height: LINE_H },
  track: {
    position: 'absolute', left: THUMB / 2, right: THUMB / 2, top: (LINE_H - TRACK_H) / 2,
    height: TRACK_H, borderRadius: TRACK_H / 2,
  },
  ticks: { ...StyleSheet.absoluteFillObject },
  tick: { position: 'absolute', top: LINE_H / 2 + TRACK_H / 2 + 4, width: 1, height: 5, opacity: 0.35 },
  fill: {
    position: 'absolute', left: THUMB / 2, top: (LINE_H - TRACK_H) / 2,
    height: TRACK_H, borderRadius: TRACK_H / 2, overflow: 'hidden',
  },
  thumbWrap: {
    position: 'absolute', left: 0, top: (LINE_H - THUMB) / 2,
    width: THUMB, height: THUMB,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  thumb: { flex: 1, borderRadius: THUMB / 2, borderWidth: 0.5 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  endText: { fontSize: 13, color: C.inkMute, fontVariant: ['tabular-nums'] },
});
