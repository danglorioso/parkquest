import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View, useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { LoopView, startLoop, stopLoop, type LoopViewProps } from '@/modules/core-animation-loop';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import LAYOUT from '../assets/splash/layout.json';

export function CompassSpinner({ size = 44, dark = false }: { size?: number; dark?: boolean }) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1600,
        useNativeDriver: true,
      })
    );
    spin.start();
    return () => spin.stop();
  }, []);

  const rotate = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const cx = size / 2;
  const cy = size / 2;
  const r  = size * 0.455;

  const ring1  = dark ? 'rgba(31,61,46,0.20)' : 'rgba(255,251,241,0.30)';
  const ring2  = dark ? 'rgba(31,61,46,0.70)' : 'rgba(255,251,241,0.80)';
  const tick   = dark ? 'rgba(31,61,46,0.55)' : 'rgba(255,251,241,0.60)';
  const north  = dark ? '#1F3D2E' : '#FFFBF1';
  const south  = dark ? 'rgba(31,61,46,0.28)' : 'rgba(255,251,241,0.35)';

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={cx} cy={cy} r={r} stroke={ring1} strokeWidth="2" fill="none" />
        <Circle cx={cx} cy={cy} r={r} stroke={ring2} strokeWidth="2.5" fill="none"
          strokeDasharray="10 20" strokeLinecap="round" />
        {[0, 90, 180, 270].map((deg) => {
          const rad = Math.PI * deg / 180;
          const x1 = cx + Math.sin(rad) * r * 0.78;
          const y1 = cy - Math.cos(rad) * r * 0.78;
          const x2 = cx + Math.sin(rad) * r;
          const y2 = cy - Math.cos(rad) * r;
          return <Line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke={tick} strokeWidth="2" strokeLinecap="round" />;
        })}
        <Path
          d={`M${cx} ${cy - r * 0.68} L${cx - 3} ${cy} L${cx} ${cy - r * 0.10} L${cx + 3} ${cy} Z`}
          fill={north} opacity={0.95}
        />
        <Path
          d={`M${cx} ${cy + r * 0.68} L${cx - 3} ${cy} L${cx} ${cy + r * 0.10} L${cx + 3} ${cy} Z`}
          fill={south}
        />
        <Circle cx={cx} cy={cy} r="2.5" fill="#D89A3A" />
      </Svg>
    </Animated.View>
  );
}

// ─── Launch screen ("Sunrise") ──────────────────────────────────────────────
// scripts/splash renders these layers from the design. The native launch image
// (SplashScreen in Images.xcassets) is the same layers stacked, so the first
// frame here matches it. Every layer sits on one canvas that's cover-fitted to
// the window, the same way the native image is.

// How long the native launch screen takes to fade out (see app/_layout.tsx).
export const LAUNCH_FADE_MS = 200;

const IMAGES: Record<'phone' | 'pad', Record<string, ImageSourcePropType>> = {
  phone: {
    bg: require('../assets/splash/phone/bg.jpg'),
    back: require('../assets/splash/phone/back.png'),
    glow: require('../assets/splash/phone/glow.png'),
    core: require('../assets/splash/phone/core.png'),
    front: require('../assets/splash/phone/front.png'),
    lightL: require('../assets/splash/phone/lightL.png'),
    shadeL: require('../assets/splash/phone/shadeL.png'),
    shadeR: require('../assets/splash/phone/shadeR.png'),
    glowR: require('../assets/splash/phone/glowR.png'),
    top: require('../assets/splash/phone/top.png'),
    words: require('../assets/splash/phone/words.png'),
  },
  pad: {
    bg: require('../assets/splash/pad/bg.jpg'),
    back: require('../assets/splash/pad/back.png'),
    glow: require('../assets/splash/pad/glow.png'),
    core: require('../assets/splash/pad/core.png'),
    front: require('../assets/splash/pad/front.png'),
    lightL: require('../assets/splash/pad/lightL.png'),
    shadeL: require('../assets/splash/pad/shadeL.png'),
    shadeR: require('../assets/splash/pad/shadeR.png'),
    glowR: require('../assets/splash/pad/glowR.png'),
    top: require('../assets/splash/pad/top.png'),
    words: require('../assets/splash/pad/words.png'),
  },
};
// Same split as the asset catalog's iphone/ipad images.
const DEVICE = Platform.OS === 'ios' && Platform.isPad ? 'pad' : 'phone';
const IMG = IMAGES[DEVICE];
const SPEC = LAYOUT[DEVICE];
const IMAGE_COUNT = Object.keys(IMG).length;
// The four light layers, in the order of overlayOpacity's tracks.
const LIGHT_LAYERS = [
  { key: 'lightL', source: IMG.lightL },
  { key: 'shadeL', source: IMG.shadeL },
  { key: 'shadeR', source: IMG.shadeR },
  { key: 'glowR', source: IMG.glowR },
];
// If the layers haven't all loaded by then, skip the overlay rather than show
// it half-drawn, so a slow decode never holds the app on the launch screen.
const HANDOFF_TIMEOUT_MS = 3000;

// Emblem geometry, as fractions of the emblem's size (the design's 0–100 box).
const CLIP_R = 0.346;          // the sun is clipped to this circle, inside the ring

// The exit's hole is a ring (a circle with a border thick enough to cover the
// screen) scaled up on the native driver, so it runs on the GPU with JS busy
// starting the app. It starts with a hole this fraction of its final size,
// which the first frame of the ease-out passes anyway; a cover hides it until
// then.
const RING_SCALE = 24;

// Builds an interpolation from a curve over one loop, sampled finely enough
// that the steps don't show. The status loop is a single linear timing, so it
// runs entirely on the native driver while JS is busy starting the app.
function sampled(fn: (t: number) => number, steps = 120) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= steps; i++) {
    inputRange.push(i / steps);
    outputRange.push(fn(i / steps));
  }
  return { inputRange, outputRange };
}
// Eases v0→v1 between t0 and t1.
const segment = (t: number, t0: number, t1: number, v0: number, v1: number, ease: (x: number) => number) =>
  v0 + (v1 - v0) * ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));

// ─── The sun's arc (v2.1.1 §2.1.1.9) ─────────────────────────────────────────────
// Like a sunrise and sunset on a circle, in the emblem's 0–100 units: the sun
// climbs up and left from its place in the icon, leaves through the top of the
// ring while still rising, goes around out of view, and comes back up from
// behind the right-hand peak. It's clipped to the inner ring and drawn behind
// the peaks, so it never shows outside the emblem's scene. 3.2s per loop, in
// Core Animation (modules/core-animation-loop), so it keeps moving while the
// app's first screen is built underneath: Reanimated, like React Native's
// native driver, steps on the main thread and froze mid-arc then (Dec 22).
const ARC_X = 5;
const ARC_Y = 68;
const ARC_R = 72.8;
const HOME_X = 66.5;
const HOME_Y = 29;
const TAU = Math.PI * 2;
// Angles are on screen (y down), so "up and left" from home is decreasing.
const HOME_A = Math.atan2(HOME_Y - ARC_Y, HOME_X - ARC_X);
// How far along the circle the sun is fully out of view: past the inner ring
// (34.6) by its own radius (8.2). About 24°.
const EXIT_A = (() => {
  for (let d = 0; d < Math.PI; d += 0.002) {
    const a = HOME_A - d;
    if (Math.hypot(ARC_X + ARC_R * Math.cos(a) - 50, ARC_Y + ARC_R * Math.sin(a) - 50) > 34.6 + 8.2) return d;
  }
  return (24 * Math.PI) / 180;
})();
// It reappears from behind the meadow and the right-hand peak 45° before home.
const ENTER_A = (45 * Math.PI) / 180;
const SUN_LOOP_MS = 3200;
// Hold 0.3s, set 1.0s (easing in), out of view 0.4s, rise 1.5s (easing out).
const T_HOLD = 300 / SUN_LOOP_MS;
const T_SET = 1300 / SUN_LOOP_MS;
const T_GONE = 1700 / SUN_LOOP_MS;
// The loop starts at the handoff, partway into its hold, so the sun sets as
// soon as the native launch screen has faded rather than a whole hold later.
const SUN_START = Math.max(0, T_HOLD - LAUNCH_FADE_MS / SUN_LOOP_MS);

function sunAngle(t: number) {
  if (t < T_HOLD) return HOME_A;
  if (t < T_SET) {
    const p = (t - T_HOLD) / (T_SET - T_HOLD);
    return HOME_A - EXIT_A * p * p;
  }
  if (t < T_GONE) {
    const p = (t - T_SET) / (T_GONE - T_SET);
    return HOME_A - EXIT_A - (TAU - EXIT_A - ENTER_A) * p;
  }
  const p = (t - T_GONE) / (1 - T_GONE);
  const eased = 1 - (1 - p) * (1 - p) * (1 - p);
  return HOME_A - TAU + ENTER_A * (1 - eased);
}

const smooth = (x: number) => {
  return x * x * (3 - 2 * x);
};
const sunHeight = (y: number) => {
  return Math.min(1, Math.max(0, (69 - y) / 55));
};

// Light on the mountains, from the sun's position: left face warm light, left
// face shadow, right face shadow, right face sunrise glow (§2.1.1.9's formulas).
function lightAt(x: number, y: number): [number, number, number, number] {
  const sx = Math.min(1, Math.max(-1, (x - 44) / 30));
  const h = sunHeight(y);
  return [
    0.42 * h * Math.max(0, -sx) + 0.2 * h * (1 - Math.abs(sx)),
    0.24 * (1 - h),
    0.32 * Math.max(0, -sx) * h + 0.2 * (1 - h) * (sx >= 0 ? 0.4 : 1),
    0.32 * Math.max(0, sx) * (1 - h),
  ];
}
const arcPoint = (a: number) => [ARC_X + ARC_R * Math.cos(a), ARC_Y + ARC_R * Math.sin(a)] as const;
// Each overlay shows only what's changed since home, so the first frame
// matches the icon and the native launch image exactly.
const LIGHT_HOME = lightAt(HOME_X, HOME_Y);
const LIGHT_EXIT = lightAt(...arcPoint(HOME_A - EXIT_A));
const LIGHT_ENTER = lightAt(...arcPoint(HOME_A + ENTER_A));
const GLOW_HOME = 0.8 + 0.2 * smooth(sunHeight(HOME_Y));

function overlayOpacity(t: number, i: number) {
  let v: number;
  if (t >= T_SET && t < T_GONE) {
    // Out of view: blend from where the light was as the sun left to where it
    // will be as it comes back, instead of following the hidden sun.
    const p = smooth((t - T_SET) / (T_GONE - T_SET));
    v = LIGHT_EXIT[i] + (LIGHT_ENTER[i] - LIGHT_EXIT[i]) * p;
  } else {
    const a = sunAngle(t);
    v = lightAt(ARC_X + ARC_R * Math.cos(a), ARC_Y + ARC_R * Math.sin(a))[i];
  }
  return Math.max(0, v - LIGHT_HOME[i]);
}

// The loop as keyframes for Core Animation, which draws straight lines between
// them: 10ms apart, so the arc and the easing stay smooth. Offsets are in the
// emblem's 0–100 units (scaled to points per window size below); keyframe 0 is
// home, where every overlay is clear and the glow is at full strength.
const SUN_KEYS = 320;
const KEY_TIMES = Array.from({ length: SUN_KEYS + 1 }, (_, i) => i / SUN_KEYS);
const SUN_DX = KEY_TIMES.map((t) => ARC_X + ARC_R * Math.cos(sunAngle(t)) - HOME_X);
const SUN_DY = KEY_TIMES.map((t) => ARC_Y + ARC_R * Math.sin(sunAngle(t)) - HOME_Y);
const GLOW_OPACITY = KEY_TIMES.map((t) => {
  const y = ARC_Y + ARC_R * Math.sin(sunAngle(t));
  return Math.min(1, (0.8 + 0.2 * smooth(sunHeight(y))) / GLOW_HOME);
});
const OVERLAY_OPACITY = [0, 1, 2, 3].map((i) => KEY_TIMES.map((t) => overlayOpacity(t, i)));

// Without the native module (a dev client built before it), the layers rest
// at home. Plain Views ignore the loop props.
const Loop = (LoopView ?? View) as ComponentType<LoopViewProps>;

// Status lines take turns, a third of the loop apart. Each fades in (and
// rises 6pt) by 6% of its turn, stays to 28%, and is gone by 34%. They're
// only for slow launches: the first starts 1.2s after the handoff, so a
// normal launch opens before any line shows.
const STATUS = ['Unfolding the map…', 'Checking the weather…', 'Finding your passport…'];
const STATUS_MS = 4800;
const STATUS_DELAY_MS = 1200;
const cssEase = Easing.bezier(0.25, 0.1, 0.25, 1);
const statusPhase = (t: number, line: number) => (((t - line / STATUS.length) % 1) + 1) % 1;
const STATUS_OPACITY = STATUS.map((_, line) => sampled((t) => {
  const p = statusPhase(t, line);
  return p < 0.06 ? segment(p, 0, 0.06, 0, 1, cssEase) : p < 0.28 ? 1 : segment(p, 0.28, 0.34, 1, 0, cssEase);
}, 240));
const STATUS_RISE = STATUS.map((_, line) => sampled((t) => {
  const p = statusPhase(t, line);
  return p < 0.06 ? segment(p, 0, 0.06, 6, 0, cssEase) : 0;
}, 240));

export default function LoadingScreen({ visible }: { visible: boolean }) {
  const { width: W, height: H } = useWindowDimensions();

  const loopGroup = useRef(`launch-${Math.random().toString(36).slice(2)}`).current;
  const status = useRef(new Animated.Value(0)).current;
  const wordsOpacity = useRef(new Animated.Value(1)).current;
  const emblemScale = useRef(new Animated.Value(1)).current;
  const emblemOpacity = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const hole = useRef(new Animated.Value(0)).current;

  const loaded = useRef(new Set<string>()).current;
  const handoffStarted = useRef(false);
  const [showing, setShowing] = useState(false); // the native launch screen has faded out
  const [reduceMotion, setReduceMotion] = useState(false);
  const reduceMotionRef = useRef(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { reduceMotionRef.current = on; setReduceMotion(on); })
      .catch(() => {});
  }, []);

  // Hand off from the native launch screen once every layer has drawn.
  const handOff = () => {
    if (handoffStarted.current) return;
    handoffStarted.current = true;
    const ready = loaded.size >= IMAGE_COUNT;
    if (!ready) setDone(true);
    // The sun starts here, with one call, instead of after a JS timer and a
    // re-render: JS is busiest right now, which delayed it. Its first moments
    // are still, so the native launch screen fades over a still frame.
    if (ready && !reduceMotionRef.current) startLoop(loopGroup);
    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => { if (ready) setTimeout(() => setShowing(true), LAUNCH_FADE_MS); });
  };
  const onLayerLoaded = (key: string) => () => {
    loaded.add(key);
    if (loaded.size >= IMAGE_COUNT) handOff();
  };
  useEffect(() => {
    const timer = setTimeout(handOff, HANDOFF_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Reduce Motion can resolve after the handoff: put the sun back home.
  useEffect(() => {
    if (reduceMotion) stopLoop(loopGroup);
  }, [reduceMotion, loopGroup]);
  useEffect(() => () => stopLoop(loopGroup), [loopGroup]);

  // The loop's offsets in points for this window's emblem size.
  const emblemSize = Math.max(W / SPEC.canvas.w, H / SPEC.canvas.h) * SPEC.emblem.size;
  const sunTrack = useMemo(() => {
    const k = emblemSize / 100;
    return { x: SUN_DX.map((d) => d * k), y: SUN_DY.map((d) => d * k) };
  }, [emblemSize]);
  const loopTiming = { group: loopGroup, keyTimes: KEY_TIMES, duration: SUN_LOOP_MS, timeOffset: SUN_START };

  // Status lines wait, and never start once the exit has begun.
  useEffect(() => {
    if (!showing || reduceMotion || !visible) return;
    const loop = Animated.loop(Animated.timing(status, { toValue: 1, duration: STATUS_MS, easing: Easing.linear, useNativeDriver: true }));
    const timer = setTimeout(() => loop.start(), STATUS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [showing, reduceMotion, visible]);

  // Exit, once the app is ready: the words fade, the emblem flies toward you
  // (2.2× and fading), and a hole opens from the compass center past the
  // screen edges. Touches already reach the app underneath.
  useEffect(() => {
    if (visible || !showing) return;
    const finish = ({ finished }: { finished: boolean }) => { if (finished) setDone(true); };
    if (reduceMotion) {
      Animated.timing(fade, { toValue: 0, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(finish);
      return;
    }
    Animated.parallel([
      Animated.timing(wordsOpacity, { toValue: 0, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(emblemScale, { toValue: 2.2, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(emblemOpacity, { toValue: 0, duration: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(90),
        Animated.timing(hole, { toValue: 1, duration: 510, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
    ]).start(finish);
  }, [visible, showing, reduceMotion]);

  if (done) return null;

  // Cover-fit the canvas to the window, like the native image's aspect fill.
  const scale = Math.max(W / SPEC.canvas.w, H / SPEC.canvas.h);
  const left = (W - SPEC.canvas.w * scale) / 2;
  const top = (H - SPEC.canvas.h * scale) / 2;
  const emblem = SPEC.emblem.size * scale;
  const emblemLeft = left + SPEC.emblem.x * scale;
  const emblemTop = top + SPEC.emblem.y * scale;
  const holeX = emblemLeft + emblem / 2;
  const holeY = emblemTop + emblem / 2;
  const holeMax = Math.max(
    Math.hypot(holeX, holeY), Math.hypot(W - holeX, holeY),
    Math.hypot(holeX, H - holeY), Math.hypot(W - holeX, H - holeY),
  ) + 2;
  // The ring's outer edge reaches past the farthest corner; its hole starts at
  // 1/RING_SCALE of that and scales out past it.
  const ringR = holeMax;
  const ringHole = holeMax / RING_SCALE;
  const clipInset = emblem * (0.5 - CLIP_R);
  // Explicit sizes: a bundled image otherwise keeps its own pixel size, which
  // would win over absoluteFill.
  const emblemFill = { position: 'absolute' as const, left: 0, top: 0, width: emblem, height: emblem };

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      // One element for VoiceOver while it's up (the app behind it isn't
      // reachable yet), and out of the way while it fades.
      accessible={visible}
      accessibilityLabel="ParkQuest, loading"
      accessibilityViewIsModal={visible}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'yes' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { zIndex: 999, opacity: fade }]}
    >
      <StatusBar style="light" />
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <View collapsable={false} style={StyleSheet.absoluteFill}>
            {/* Covers the ring's starting hole until the exit begins. */}
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                styles.maskFill,
                { opacity: hole.interpolate({ inputRange: [0, 0.001], outputRange: [1, 0], extrapolate: 'clamp' }) },
              ]}
            />
            {/* Uniform border + overflow hidden is drawn by Core Animation, not
                as a bitmap, so it stays sharp and cheap at any scale. */}
            <Animated.View
              style={{
                position: 'absolute',
                left: holeX - ringR, top: holeY - ringR, width: ringR * 2, height: ringR * 2,
                borderRadius: ringR, borderWidth: ringR - ringHole, borderColor: '#000',
                overflow: 'hidden',
                transform: [{ scale: hole.interpolate({ inputRange: [0, 1], outputRange: [1, RING_SCALE] }) }],
              }}
            />
          </View>
        }
      >
        <Image
          source={IMG.bg}
          onLoad={onLayerLoaded('bg')}
          onError={onLayerLoaded('bg')}
          resizeMode="stretch"
          style={{ position: 'absolute', left, top, width: SPEC.canvas.w * scale, height: SPEC.canvas.h * scale }}
        />

        <Animated.View
          style={{
            position: 'absolute', left: emblemLeft, top: emblemTop, width: emblem, height: emblem,
            opacity: emblemOpacity, transform: [{ scale: emblemScale }],
          }}
        >
          <Image source={IMG.back} onLoad={onLayerLoaded('back')} onError={onLayerLoaded('back')} style={emblemFill} />
          {/* The sky inside the ring: the sun travels its arc, clipped by the ring. */}
          <View
            style={{
              position: 'absolute', left: clipInset, top: clipInset,
              width: emblem * 2 * CLIP_R, height: emblem * 2 * CLIP_R,
              borderRadius: emblem * CLIP_R, overflow: 'hidden',
            }}
          >
            <Loop
              {...loopTiming}
              translateX={sunTrack.x}
              translateY={sunTrack.y}
              style={{ position: 'absolute', left: -clipInset, top: -clipInset, width: emblem, height: emblem }}
            >
              {/* The glow keeps its size; only its brightness follows the sun's
                  height (80% near the horizon to 100% high up), relative to home. */}
              <Loop {...loopTiming} opacity={GLOW_OPACITY} style={emblemFill}>
                <Image source={IMG.glow} onLoad={onLayerLoaded('glow')} onError={onLayerLoaded('glow')} style={emblemFill} />
              </Loop>
              <Image source={IMG.core} onLoad={onLayerLoaded('core')} onError={onLayerLoaded('core')} style={emblemFill} />
            </Loop>
          </View>
          <Image source={IMG.front} onLoad={onLayerLoaded('front')} onError={onLayerLoaded('front')} style={emblemFill} />
          {/* Light on the mountains follows the sun; all four are clear at home. */}
          {LIGHT_LAYERS.map(({ key, source }, i) => (
            <Loop key={key} {...loopTiming} opacity={OVERLAY_OPACITY[i]} style={[emblemFill, { opacity: 0 }]}>
              <Image source={source} onLoad={onLayerLoaded(key)} onError={onLayerLoaded(key)} style={emblemFill} />
            </Loop>
          ))}
          {/* The snow cap, meadow and river sit above the light, as in the icon. */}
          <Image source={IMG.top} onLoad={onLayerLoaded('top')} onError={onLayerLoaded('top')} style={emblemFill} />
        </Animated.View>

        <Animated.Image
          source={IMG.words}
          onLoad={onLayerLoaded('words')}
          onError={onLayerLoaded('words')}
          resizeMode="stretch"
          style={{
            position: 'absolute',
            left: left + SPEC.words.x * scale, top: top + SPEC.words.y * scale,
            width: SPEC.words.w * scale, height: SPEC.words.h * scale,
            opacity: wordsOpacity,
          }}
        />

        {!reduceMotion && (
          <Animated.View style={[styles.status, DEVICE === 'pad' && styles.statusPad, { opacity: wordsOpacity }]}>
            {STATUS.map((line, i) => (
              <Animated.Text
                key={line}
                style={[
                  styles.statusText,
                  DEVICE === 'pad' && styles.statusTextPad,
                  {
                    opacity: status.interpolate(STATUS_OPACITY[i]),
                    transform: [{ translateY: status.interpolate(STATUS_RISE[i]) }],
                  },
                ]}
              >
                {line}
              </Animated.Text>
            ))}
          </Animated.View>
        )}
      </MaskedView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  maskFill: {
    backgroundColor: '#000',
  },
  status: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 70,
    height: 20,
  },
  statusPad: {
    bottom: 96,
    height: 24,
  },
  statusText: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 14,
    color: '#C9C1AF',
  },
  statusTextPad: {
    fontSize: 16,
  },
});
