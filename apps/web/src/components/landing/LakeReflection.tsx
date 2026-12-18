// The sun's reflection on the landing lake (v2.1.1 §2.1.1.7): wavy, uneven gold
// ripples under the sun's glow that drift a little, plus a few faint ripples
// to the sides so the whole lake reads as water. Built once from a fixed seed,
// the same one as the app's (apps/mobile/components/LakeReflection.tsx), so
// the pattern matches everywhere and never reshuffles. Replaces DuskScene's
// seven straight lines; revert its commit to bring them back.
//
// Drawn inside DuskScene's SVG, in its units (viewBox 960 x 880). The motion
// is CSS transform and opacity, still under prefers-reduced-motion.

interface Ripple {
  d: string;          // path, relative to the ripple's box
  x: number;          // box, in scene units
  y: number;
  w: number;
  h: number;
  color: string;
  width: number;      // stroke width
  opacity: number;
  drift: number;      // sideways swing each way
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
    pts.push(`${i === 0 ? "M" : "L"}${(PAD + s * length).toFixed(2)} ${(PAD + amp + y).toFixed(2)}`);
  }
  return pts.join(" ");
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
      color: "#F6C27A", width, opacity, ...motion(rand),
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
      color: "#C9D6CC", width: 0.6, opacity: 0.06 + rand() * 0.05, ...motion(rand),
    });
  }
  return out;
}

const RIPPLES = build();

const CSS = `
  @keyframes pqRippleX { from { transform: translateX(calc(-1px * var(--drift))) } to { transform: translateX(calc(1px * var(--drift))) } }
  @keyframes pqRippleO { 0%, 100% { opacity: 0.75 } 50% { opacity: 1 } }
  .pq-ripple {
    animation:
      pqRippleX var(--half) var(--delay) ease-in-out infinite alternate,
      pqRippleO var(--half) var(--delay) ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) { .pq-ripple { animation: none } }
`;

// One swing is out and back: the sideways move alternates each half swing,
// ease-in-out, and it brightens from 75% to 100% at the middle of each half.
export function LakeReflection() {
  return (
    <g>
      <style>{CSS}</style>
      {RIPPLES.map((r, i) => (
        <g key={i} transform={`translate(${r.x.toFixed(2)} ${r.y.toFixed(2)})`}>
          <path
            className="pq-ripple"
            d={r.d}
            stroke={r.color}
            strokeWidth={r.width.toFixed(2)}
            strokeOpacity={r.opacity.toFixed(3)}
            strokeLinecap="round"
            fill="none"
            style={{
              "--drift": r.drift.toFixed(2),
              "--half": `${(r.seconds / 2).toFixed(2)}s`,
              "--delay": `${(-r.phase * r.seconds).toFixed(2)}s`,
            } as React.CSSProperties}
          />
        </g>
      ))}
    </g>
  );
}
