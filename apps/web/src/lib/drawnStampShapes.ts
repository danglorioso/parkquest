// The pen the drawn stamps share (drawnStamp.ts, drawnSeashores.ts). Shapes
// paint white (ink) and black (bare paper) into the stamp's mask.

export const ink = (d: string) => `<path d="${d}" fill="white"/>`;
export const cut = (d: string) => `<path d="${d}" fill="black"/>`;
/** A shape with bare paper left around it, so it stands off what's behind. */
export const lifted = (d: string, gap = 7) => `<path d="${d}" fill="white" stroke="black" stroke-width="${gap * 2}" stroke-linejoin="round" paint-order="stroke"/><path d="${d}" fill="white"/>`;
export const line = (d: string, w: number, color = 'white') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const dot = (x: number, y: number, r: number, color = 'white') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
export const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

/** A sun with bands cut from its lower half. */
export const sun = (x: number, y: number, r: number) =>
  dot(x, y, r) + [0.28, 0.54, 0.78].map((f, i) => line(`M${x - r - 6} ${y + r * f}H${x + r + 6}`, 3 + i * 1.6, 'black')).join('');

export const star = (x: number, y: number, r: number) =>
  ink(Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r;
    return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
  }).join('') + 'Z');

/** A pine in tiers, its trunk standing on `y`. */
export function pine(x: number, y: number, h: number, gap = 5): string {
  const tiers = 4, top = y - h, foot = y - h * 0.1, step = (foot - top) / tiers;
  // One side's corners, top to bottom: out to each tier's tip, then back in.
  const side: [number, number][] = [];
  for (let i = 1; i <= tiers; i++) {
    const half = (h * 0.25 * (i + 0.7)) / (tiers + 0.7), at = top + step * i;
    side.push([half, at]);
    if (i < tiers) side.push([half * 0.5, at - step * 0.12]);
  }
  const points = [[x, top], ...side.map(([dx, at]) => [x + dx, at]), ...side.reverse().map(([dx, at]) => [x - dx, at])];
  return lifted(`M${points.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z`, gap)
    + ink(box(x - h * 0.03, foot - 1, h * 0.06, h * 0.1 + 1));
}

/** A round leafy tree. */
export const tree = (x: number, y: number, s: number) =>
  lifted(`M${x - 4 * s} ${y}V${y - 22 * s}C${x - 34 * s} ${y - 18 * s} ${x - 36 * s} ${y - 48 * s} ${x - 20 * s} ${y - 54 * s}C${x - 18 * s} ${y - 78 * s} ${x + 18 * s} ${y - 78 * s} ${x + 20 * s} ${y - 54 * s}C${x + 36 * s} ${y - 48 * s} ${x + 34 * s} ${y - 18 * s} ${x + 4 * s} ${y - 22 * s}V${y}Z`, 5);

export const cloud = (x: number, y: number, w: number) =>
  line(`M${x} ${y}C${x + w * 0.25} ${y - 9} ${x + w * 0.45} ${y + 7} ${x + w} ${y - 3}`, 4);

export const gull = (x: number, y: number, s: number) =>
  line(`M${x - 15 * s} ${y - 5 * s}Q${x - 6 * s} ${y - 9 * s} ${x} ${y}Q${x + 6 * s} ${y - 9 * s} ${x + 15 * s} ${y - 5 * s}`, 4);

export const flag = (x: number, y: number, h: number, w: number) => {
  const fh = w * 0.62, c = w * 0.3;
  const cloth = `M${x} ${y}C${x + c} ${y - 9} ${x + w - c} ${y + 9} ${x + w} ${y}V${y + fh}C${x + w - c} ${y + fh + 9} ${x + c} ${y + fh - 9} ${x} ${y + fh}Z`;
  return line(`M${x} ${y - 6}V${y + h}`, 5) + ink(cloth) + dot(x, y - 8, 4.5)
    + [0.34, 0.67].map(f => line(`M${x + 5} ${y + fh * f}C${x + c} ${y + fh * f - 9} ${x + w - c} ${y + fh * f + 9} ${x + w} ${y + fh * f}`, 3.4, 'black')).join('');
};

export const f1 = (v: number) => v.toFixed(1);
