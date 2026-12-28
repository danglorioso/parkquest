import { dune } from './drawnSeashores';
import { box, cut, dot, f1, ink, lifted, line } from './drawnStampShapes';

// Larger pieces the monuments and historic sites share: ground, windows,
// wheels, cannons, cave formations, houses, and tipis. Same pen as the other
// drawn stamps (drawnStampShapes.ts).

export const ground = (y: number) => dune(`M0 274V${y}C60 ${y - 6} 130 ${y + 4} 200 ${y}C270 ${y - 4} 340 ${y + 4} 400 ${y}V274Z`);
export const marks = (d: string) => line(d, 3.8, 'black');
/** Dark doors and windows, as [x, y, width, height]. */
export const holes = (...all: [number, number, number, number][]) => cut(all.map(b => box(...b)).join(''));
/** Sagebrush: a low, ragged clump. */
export const sage = (x: number, y: number, s: number) =>
  lifted(`M${x - 20 * s} ${y}C${x - 28 * s} ${y - 12 * s} ${x - 14 * s} ${y - 20 * s} ${x - 10 * s} ${y - 16 * s}C${x - 6 * s} ${y - 28 * s} ${x + 8 * s} ${y - 26 * s} ${x + 9 * s} ${y - 17 * s}C${x + 20 * s} ${y - 20 * s} ${x + 27 * s} ${y - 8 * s} ${x + 20 * s} ${y}Z`, 3);

/** A window with its glazing bars. */
export const win = (x: number, y: number, w = 13, h = 20) =>
  cut(box(x, y, w, h)) + line(`M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`, 2.2);
export const wins = (xs: number[], y: number, w = 13, h = 20) => xs.map(x => win(x, y, w, h)).join('');
/** An arched opening standing on `y`. */
export const arched = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}V${y - h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y - h + w / 2}V${y}Z`;
/** A spoked wheel. */
export const wheel = (x: number, y: number, r: number) =>
  dot(x, y, r + 3.5, 'black') + dot(x, y, r) + dot(x, y, r * 0.74, 'black')
  + line([0, 1, 2, 3].map(i => { const a = (i * Math.PI) / 4, c = Math.cos(a) * r * 0.8, t = Math.sin(a) * r * 0.8; return `M${f1(x - c)} ${f1(y - t)}L${f1(x + c)} ${f1(y + t)}`; }).join(''), 3) + dot(x, y, r * 0.24);
/** A field gun pointing right (or left with `d` of -1), its wheel on `y`. */
export const cannon = (x: number, y: number, s: number, d: 1 | -1) =>
  `<g transform="translate(${x} ${y}) scale(${s * d} ${s})">` + lifted('M-14 -34L-78 -6V2H-68L-8 -20Z', 4)
  + lifted('M-26 -46C-32 -44 -32 -34 -26 -32L-10 -30L66 -42V-54L-10 -50Z', 4) + wheel(0, -24, 24) + '</g>';
/** A saguaro standing on `y`. */
export const saguaro = (x: number, y: number, h: number) => [h * 0.16 + 8, h * 0.16].map((w, i) =>
  line(`M${x} ${y}V${y - h}M${x} ${f1(y - h * 0.36)}H${f1(x - h * 0.24)}V${f1(y - h * 0.68)}M${x} ${f1(y - h * 0.46)}H${f1(x + h * 0.24)}V${f1(y - h * 0.8)}`, w, i ? 'white' : 'black')).join('')
  + line(`M${x} ${y - 4}V${f1(y - h * 0.95)}`, 2, 'black');
/** Dripstone hanging from `y`, as [x, width, length]. */
export const drips = (y: number, ...all: [number, number, number][]) =>
  ink(all.map(([x, w, l]) => `M${x - w / 2} ${y - 4}C${x - w * 0.2} ${y + l * 0.3} ${x - 2} ${y + l * 0.7} ${x} ${y + l}C${x + 2} ${y + l * 0.7} ${x + w * 0.2} ${y + l * 0.3} ${x + w / 2} ${y - 4}Z`).join(''));
/** Dripstone rising from `y`. */
export const risers = (y: number, ...all: [number, number, number][]) =>
  ink(all.map(([x, w, l]) => `M${x - w / 2} ${y + 4}C${x - w * 0.3} ${y - l * 0.4} ${x - 5} ${y - l} ${x} ${y - l}C${x + 5} ${y - l} ${x + w * 0.3} ${y - l * 0.4} ${x + w / 2} ${y + 4}Z`).join(''));

interface House {
  /** Left wall, ground line, and width. */
  x: number; y: number; w: number;
  /** Storeys, and the height of each. */
  st?: number; sh?: number;
  bays?: number;
  /** `hip` slopes on every side, `side` shows its eaves, `front` shows its gable. */
  roof?: 'hip' | 'side' | 'front' | 'mansard' | 'flat'; rh?: number;
  /** Which bay the door is in, from 0, or -1 for none. */
  door?: number;
  /** Chimneys, by center x. */
  ch?: number[];
  dormers?: number;
  /** Window width. */
  ww?: number;
  /** A porch from x to x, and how many posts. */
  porch?: [number, number, number];
}
export function house({ x, y, w, st = 2, sh = 38, bays = 5, roof = 'hip', rh = 34, door = Math.floor(bays / 2), ch = [], dormers = 0, ww = 13, porch }: House): string {
  const t = y - st * sh, r = x + w, pitch = w / bays, top = t - rh;
  const inset = { hip: w * 0.16, side: 4, front: w / 2, mansard: 8, flat: -6 }[roof], e = roof === 'flat' ? 6 : 9;
  const slope = (k: number) => x - e + (inset + e) * k;
  let out = ch.map(cx => ink(box(cx - 7, top - 13, 14, rh + 12))).join('');
  out += lifted(`M${x - e} ${t}L${f1(x + inset)} ${top}H${f1(r - inset)}L${r + e} ${t}Z`, 4) + ch.map(cx => ink(box(cx - 7, top - 13, 14, 16))).join('');
  if (roof === 'hip' || roof === 'side') out += line([0.36, 0.7].map(k => `M${f1(slope(k) + 12)} ${f1(t - rh * k)}H${f1(x + r - slope(k) - 12)}`).join(''), 3, 'black');
  out += lifted(box(x, t + 3, w, st * sh - 3), 3);
  for (let i = 0; i < dormers; i++) {
    const cx = x + (w * (i + 1)) / (dormers + 1), dy = t - 4;
    out += lifted(`M${f1(cx - 11)} ${dy}V${dy - 16}L${f1(cx)} ${dy - 26}L${f1(cx + 11)} ${dy - 16}V${dy}Z`, 3) + win(cx - 5, dy - 16, 10, 13);
  }
  for (let s = 0; s < st; s++) for (let b = 0; b < bays; b++) {
    const cx = x + pitch * (b + 0.5), wy = t + s * sh;
    if (s === st - 1 && b === door) out += cut(box(cx - 9, y - sh * 0.78, 18, sh * 0.78)) + ink(box(cx - 5, y - sh * 0.68, 10, sh * 0.68));
    else out += win(cx - ww / 2, wy + sh * 0.26, ww, sh * 0.54);
  }
  if (porch) out += veranda(porch[0], porch[1], y, sh, porch[2]);
  return out;
}
/** A porch roof on posts, over whatever is behind it. */
export const veranda = (a: number, b: number, y: number, h: number, posts: number) => {
  const d = Array.from({ length: posts }, (_, i) => `M${f1(a + 3 + ((b - a - 6) * i) / (posts - 1))} ${y}V${y - h + 4}`).join('');
  return line(d, 9, 'black') + line(d, 4.5) + lifted(`M${a - 7} ${y - h + 5}L${a} ${y - h - 6}H${b}L${b + 7} ${y - h + 5}Z`, 3);
};
/** Columns under a pediment, standing on `y`. */
export const portico = (a: number, b: number, y: number, h: number, posts: number, peak = 24) => {
  const d = Array.from({ length: posts }, (_, i) => `M${f1(a + 5 + ((b - a - 10) * i) / (posts - 1))} ${y}V${y - h}`).join('');
  return line(d, 12, 'black') + line(d, 7) + lifted(`M${a - 6} ${y - h}V${y - h - 8}L${(a + b) / 2} ${y - h - 8 - peak}L${b + 6} ${y - h - 8}V${y - h}Z`, 4) + line(`M${a + 8} ${y - h - 9}H${b - 8}`, 2.6, 'black');
};
/** Front steps, widening down to `y`. */
export const steps = (cx: number, y: number, w: number, n = 3) =>
  Array.from({ length: n }, (_, i) => lifted(box(cx - w / 2 - i * 5, y - (n - i) * 5, w + i * 10, 5), 1.6)).join('');
/** A picket fence from a to b. */
export const pickets = (a: number, b: number, y: number, h: number) =>
  lifted(Array.from({ length: Math.round((b - a) / 9) }, (_, i) => `M${a + i * 9} ${y}V${y - h + 4}L${a + i * 9 + 3} ${y - h}L${a + i * 9 + 6} ${y - h + 4}V${y}Z`).join('') + box(a, y - h * 0.68, b - a - 3, 3) + box(a, y - h * 0.3, b - a - 3, 3), 2);
/** A tipi, its poles crossing over the smoke flaps. */
export const tipi = (x: number, y: number, h: number) => {
  const w = h * 0.42, t = y - h;
  return line([-13, -6, 1, 8, 14].map(d => `M${x} ${t + 4}L${f1(x + d * h * 0.011)} ${f1(t - h * 0.17)}`).join(''), 3)
    + lifted(`M${f1(x - w)} ${y}L${x - 3} ${t}H${x + 3}L${f1(x + w)} ${y}Z`, 4) + cut(`M${f1(x - h * 0.08)} ${y}L${x} ${f1(y - h * 0.34)}L${f1(x + h * 0.08)} ${y}Z`)
    + line(`M${x} ${f1(t + h * 0.12)}V${f1(y - h * 0.42)}`, 2.6, 'black');
};
/** A bare winter tree. */
export const bareTree = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${f1(x + dx * s)} ${f1(y - dy * s)}`;
  const d = `M${p(0, 0)}V${f1(y - 34 * s)}M${p(0, 34)}C${p(-2, 50)} ${p(-20, 56)} ${p(-26, 78)}M${p(0, 34)}C${p(2, 52)} ${p(20, 56)} ${p(24, 82)}M${p(0, 30)}C${p(0, 56)} ${p(2, 70)} ${p(-1, 92)}`;
  const twigs = `M${p(-16, 58)}L${p(-34, 64)}M${p(-22, 68)}L${p(-14, 84)}M${p(16, 58)}L${p(34, 66)}M${p(22, 70)}L${p(12, 86)}M${p(0, 60)}L${p(-9, 74)}M${p(1, 68)}L${p(9, 80)}`;
  return line(d + twigs, 5 * s + 5, 'black') + line(`M${p(0, 0)}V${f1(y - 34 * s)}`, 7 * s) + line(d, 4 * s) + line(twigs, 2.8 * s);
};
/** A street lamp. */
export const lampPost = (x: number, y: number, h: number) =>
  line(`M${x} ${y}V${y - h}`, 9, 'black') + line(`M${x} ${y}V${y - h}M${x - 6} ${y}H${x + 6}`, 4) + lifted(`M${x - 5} ${y - h}L${x - 8} ${y - h - 15}H${x + 8}L${x + 5} ${y - h}Z`, 3) + lifted(`M${x - 10} ${y - h - 15}L${x} ${y - h - 23}L${x + 10} ${y - h - 15}Z`, 2);
