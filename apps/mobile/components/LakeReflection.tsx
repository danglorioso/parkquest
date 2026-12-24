import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// The sun's reflection on the sign-in lake (v2.1.1 §2.1.1.7): wavy, uneven gold
// ripples under the sun's glow that drift a little, plus a few faint ripples
// to the sides so the whole lake reads as water. Built once from a fixed seed,
// so the pattern is the same on every launch. Replaces DuskScene's seven
// straight lines; revert its commit to bring them back.
//
// Everything is in the scene's own units (viewBox 960 x 880). Each ripple is
// its own small view, so it can drift and brighten on the native driver.

interface Ripple {
  d: string;          // path, relative to the ripple's box
  x: number;          // box, in scene units
  y: number;
  w: number;
  h: number;
  color: string;
  width: number;      // stroke width
  opacity: number;
  drift: number;      // sideways swing each way, in points
  seconds: number;    // one full swing
  phase: number;      // where in its swing it starts (0–1), so they never move together
}

// mulberry32: small, fast and the same on every device.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CENTER_X = 626;
const TOP_Y = 766;
const BOTTOM_Y = 834;
const PAD = 3; // room around each path for its stroke and wave

// One gentle wave along a piece, flattening to nothing at both tips.
function wave(rand: () => number, length: number, amp: number, waves: number) {
  const phase = rand() * Math.PI * 2;
  const steps = Math.max(8, Math.round(length / 3));
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const y = amp * Math.sin(Math.PI * 2 * waves * s + phase) * Math.sin(Math.PI * s);
    pts.push(`${i === 0 ? 'M' : 'L'}${(PAD + s * length).toFixed(2)} ${(PAD + amp + y).toFixed(2)}`);
  }
  return pts.join(' ');
}

function motion(rand: () => number) {
  return { drift: 1.5 + rand() * 3, seconds: 3.4 + rand() * 3.6, phase: rand() };
}

function build(): Ripple[] {
  const rand = seeded(20261202);
  const out: Ripple[] = [];
  const piece = (cx: number, y: number, length: number, t: number, half: number) => {
    const amp = 0.45 + rand() * 0.7;
    const waves = 0.7 + rand() * 1.1;
    const width = Math.max(0.5, 1.5 - 0.8 * t + (rand() * 0.3 - 0.15));
    const edge = Math.min(1, Math.abs(cx - CENTER_X) / half);
    const opacity = 0.14 + 0.44 * (1 - edge * 0.7) * (1 - t * 0.55);
    out.push({
      d: wave(rand, length, amp, waves),
      x: cx - length / 2 - PAD, y: y - amp - PAD, w: length + PAD * 2, h: amp * 2 + PAD * 2,
      color: '#F6C27A', width, opacity, ...motion(rand),
    });
  };

  // Rows step down 4–8.5 from the top of the lake. The column widens toward
  // the viewer, and pieces get longer lower down.
  for (let y = TOP_Y; y <= BOTTOM_Y; y += 4 + rand() * 4.5) {
    const t = (y - TOP_Y) / (BOTTOM_Y - TOP_Y);
    const half = 26 + 44 * t;
    const length = 10 + rand() * 40 + t * 50;
    const cx = CENTER_X + (rand() * 2 - 1) * half * 0.55;
    if (rand() < 1 / 3 && length > 24) {
      // Split into two shorter pieces with a gap.
      const gap = 4 + rand() * 8;
      const a = (length - gap) * (0.35 + rand() * 0.3);
      const b = length - gap - a;
      piece(cx - length / 2 + a / 2, y, a, t, half);
      piece(cx + length / 2 - b / 2, y + (rand() - 0.5), b, t, half);
    } else {
      piece(cx, y, length, t, half);
    }
  }

  // Six faint, longer, flatter ripples to the sides of the glow.
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const y = TOP_Y + 6 + rand() * (BOTTOM_Y - TOP_Y - 6);
    const t = (y - TOP_Y) / (BOTTOM_Y - TOP_Y);
    const length = 60 + rand() * 70;
    const cx = CENTER_X + side * (26 + 44 * t + 20 + length / 2 + rand() * 50);
    const amp = 0.3 + rand() * 0.3;
    out.push({
      d: wave(rand, length, amp, 0.6 + rand() * 0.6),
      x: cx - length / 2 - PAD, y: y - amp - PAD, w: length + PAD * 2, h: amp * 2 + PAD * 2,
      color: '#C9D6CC', width: 0.6, opacity: 0.06 + rand() * 0.05, ...motion(rand),
    });
  }
  return out;
}

const RIPPLES = build();

// One swing, sampled for the native driver: sideways and back with an
// ease-in-out (a cosine), brightest (100%) mid-swing and 75% at the ends.
// The phase shifts the curve so each ripple starts somewhere in its swing.
function swing(phase: number) {
  const inputRange: number[] = [];
  const x: number[] = [];
  const o: number[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const p = ((i / steps + phase) % 1) * Math.PI * 2;
    inputRange.push(i / steps);
    x.push(-Math.cos(p));
    o.push(0.75 + 0.25 * Math.abs(Math.sin(p)));
  }
  return { inputRange, x, o };
}

function RippleView({ r, scale, offX, offY, still }: { r: Ripple; scale: number; offX: number; offY: number; still: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  const curve = useRef(swing(r.phase)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: r.seconds * 1000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [t, r.seconds, still]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: offX + r.x * scale, top: offY + r.y * scale, width: r.w * scale, height: r.h * scale,
        opacity: still ? 1 : t.interpolate({ inputRange: curve.inputRange, outputRange: curve.o }),
        transform: still ? [] : [{ translateX: t.interpolate({ inputRange: curve.inputRange, outputRange: curve.x.map((v) => v * r.drift) }) }],
      }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${r.w} ${r.h}`}>
        <Path d={r.d} stroke={r.color} strokeWidth={r.width} strokeOpacity={r.opacity} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

export function LakeReflection({ scale, offX, offY, still }: { scale: number; offX: number; offY: number; still: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      {RIPPLES.map((r, i) => (
        <RippleView key={i} r={r} scale={scale} offX={offX} offY={offY} still={still} />
      ))}
    </View>
  );
}
