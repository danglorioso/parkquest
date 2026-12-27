// Draws the worn-ink texture the stamp pop-up lays over a stamp as a mask:
// uneven pressure, mottled ink, and small bare flecks where the paper's grain
// didn't take it. Seeded, so running it again gives the same file, and it
// wraps at the edges, so it can be shifted per park.
//   node scripts/make-stamp-wear.mjs   (from apps/web)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const N = 512;
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = [
  path.join(here, '../public/stamp-wear.png'),
  path.join(here, '../../mobile/assets/stamp-wear.png'),
];

let h = 64;
const rand = () => {
  h = (h + 0x6d2b79f5) | 0;
  let t = Math.imul(h ^ (h >>> 15), 1 | h);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Smooth noise with an even spread of values from 0 to 1. */
function noise(sigma) {
  let a = Float64Array.from({ length: N * N }, rand);
  const r = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  for (const across of [true, false]) {
    const b = new Float64Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) {
        const p = across ? y * N + ((x + i + N) % N) : ((y + i + N) % N) * N + x;
        sum += a[p] * kernel[i + r];
      }
      b[y * N + x] = sum;
    }
    a = b;
  }
  const out = new Float64Array(N * N);
  [...a.keys()].sort((p, q) => a[p] - a[q]).forEach((p, i) => { out[p] = i / (N * N - 1); });
  return out;
}
const smoothstep = (lo, hi, x) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

const pressure = noise(50), mottle = noise(8), tooth = noise(1.5), grain = noise(0.8);
const px = Buffer.alloc(N * N * 2);
for (let i = 0; i < N * N; i++) {
  const light = 1 - pressure[i];
  let alpha = 1 - 0.16 * light - 0.1 * (1 - mottle[i]) - 0.11 * (1 - tooth[i]);
  // Flecks only where the press was light, and few of them (Dan, Dec 27).
  const cut = -0.045 + 0.1 * light;
  alpha *= 1 - 0.72 * (1 - smoothstep(cut - 0.05, cut + 0.06, 0.6 * tooth[i] + 0.4 * grain[i]));
  // 32 levels keep the file small.
  px[i * 2 + 1] = Math.round((Math.round(alpha * 31) / 31) * 255);
}
const png = await sharp(px, { raw: { width: N, height: N, channels: 2 } })
  .toColourspace('b-w').png({ compressionLevel: 9 }).toBuffer();
for (const file of OUT) await sharp(png).png({ compressionLevel: 9 }).toColourspace('b-w').toFile(file);
console.log(`stamp-wear.png: ${png.length} bytes`);
