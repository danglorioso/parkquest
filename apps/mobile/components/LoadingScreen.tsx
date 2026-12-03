import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View, useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Circle, Defs, Line, Mask, Path, Rect } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import LAYOUT from '../assets/splash/layout.json';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
    words: require('../assets/splash/phone/words.png'),
  },
  pad: {
    bg: require('../assets/splash/pad/bg.jpg'),
    back: require('../assets/splash/pad/back.png'),
    glow: require('../assets/splash/pad/glow.png'),
    core: require('../assets/splash/pad/core.png'),
    front: require('../assets/splash/pad/front.png'),
    words: require('../assets/splash/pad/words.png'),
  },
};
// Same split as the asset catalog's iphone/ipad images.
const DEVICE = Platform.OS === 'ios' && Platform.isPad ? 'pad' : 'phone';
const IMG = IMAGES[DEVICE];
const SPEC = LAYOUT[DEVICE];
const IMAGE_COUNT = Object.keys(IMG).length;
// If the layers haven't all loaded by then, skip the overlay rather than show
// it half-drawn, so a slow decode never holds the app on the launch screen.
const HANDOFF_TIMEOUT_MS = 3000;

// Emblem geometry, as fractions of the emblem's size (the design's 0–100 box).
const CLIP_R = 0.346;          // the sun is clipped to this circle, inside the ring
const SUN_DIP = 0.28;          // how far the sun sinks
const GLOW_MIN = 0.7 / 1.15;   // the glow shrinks from 1.15× to 0.7× (it's drawn at 1.15×)

// Builds an interpolation from a curve over one loop, sampled finely enough
// that the steps don't show. The loops are a single linear timing each, so
// they run entirely on the native driver while JS is busy starting the app.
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

// The sun: sinks behind the peaks (38% of the loop), rests until 50%, then
// climbs back. Its glow shrinks until 45%, then swells. 2.6s per loop.
const SUN_MS = 2600;
const sunEase = Easing.bezier(0.45, 0, 0.25, 1);
const glowEase = Easing.bezier(0.42, 0, 0.58, 1);
const DIP = sampled((t) => (t < 0.38 ? segment(t, 0, 0.38, 0, 1, sunEase) : t < 0.5 ? 1 : segment(t, 0.5, 1, 1, 0, sunEase)));
const BREATHE = sampled((t) => (t < 0.45 ? segment(t, 0, 0.45, 0, 1, glowEase) : segment(t, 0.45, 1, 1, 0, glowEase)));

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

  const sun = useRef(new Animated.Value(0)).current;
  const status = useRef(new Animated.Value(0)).current;
  const wordsOpacity = useRef(new Animated.Value(1)).current;
  const emblemScale = useRef(new Animated.Value(1)).current;
  const emblemOpacity = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const holeRadius = useRef(new Animated.Value(0)).current;

  const loaded = useRef(new Set<string>()).current;
  const handoffStarted = useRef(false);
  const [showing, setShowing] = useState(false); // the native launch screen has faded out
  const [reduceMotion, setReduceMotion] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  // Hand off from the native launch screen once every layer has drawn.
  const handOff = () => {
    if (handoffStarted.current) return;
    handoffStarted.current = true;
    const ready = loaded.size >= IMAGE_COUNT;
    if (!ready) setDone(true);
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

  // The sun starts once the overlay is what's on screen, so the handoff
  // happens on the still frame. It stops when the overlay unmounts.
  useEffect(() => {
    if (!showing || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(sun, { toValue: 1, duration: SUN_MS, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [showing, reduceMotion]);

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
        Animated.timing(holeRadius, { toValue: 1, duration: 510, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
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
  const clipInset = emblem * (0.5 - CLIP_R);
  // Explicit sizes: a bundled image otherwise keeps its own pixel size, which
  // would win over absoluteFill.
  const emblemFill = { position: 'absolute' as const, left: 0, top: 0, width: emblem, height: emblem };

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, { zIndex: 999, opacity: fade }]}
    >
      <StatusBar style="light" />
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
            <Defs>
              <Mask id="splashReveal" maskUnits="userSpaceOnUse">
                <Rect x={0} y={0} width={W} height={H} fill="#fff" />
                <AnimatedCircle
                  cx={holeX}
                  cy={holeY}
                  r={holeRadius.interpolate({ inputRange: [0, 1], outputRange: [0, holeMax] })}
                  fill="#000"
                />
              </Mask>
            </Defs>
            <Rect x={0} y={0} width={W} height={H} fill="#fff" mask="url(#splashReveal)" />
          </Svg>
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
          {/* The sky inside the ring: the sun sinks behind the peaks and is clipped by the ring. */}
          <View
            style={{
              position: 'absolute', left: clipInset, top: clipInset,
              width: emblem * 2 * CLIP_R, height: emblem * 2 * CLIP_R,
              borderRadius: emblem * CLIP_R, overflow: 'hidden',
            }}
          >
            <Animated.View
              style={{
                position: 'absolute', left: -clipInset, top: -clipInset, width: emblem, height: emblem,
                opacity: sun.interpolate({ ...DIP, outputRange: DIP.outputRange.map((v) => 1 - 0.55 * v) }),
                transform: [{ translateY: sun.interpolate({ ...DIP, outputRange: DIP.outputRange.map((v) => v * SUN_DIP * emblem) }) }],
              }}
            >
              <Animated.Image
                source={IMG.glow}
                onLoad={onLayerLoaded('glow')}
                onError={onLayerLoaded('glow')}
                style={[
                  emblemFill,
                  {
                    transformOrigin: '66.5% 29%',
                    transform: [{ scale: sun.interpolate({ ...BREATHE, outputRange: BREATHE.outputRange.map((v) => 1 - (1 - GLOW_MIN) * v) }) }],
                  },
                ]}
              />
              <Image source={IMG.core} onLoad={onLayerLoaded('core')} onError={onLayerLoaded('core')} style={emblemFill} />
            </Animated.View>
          </View>
          <Image source={IMG.front} onLoad={onLayerLoaded('front')} onError={onLayerLoaded('front')} style={emblemFill} />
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
