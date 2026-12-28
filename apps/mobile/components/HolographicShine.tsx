import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { DeviceMotion } from 'expo-sensors';
import { useFocusEffect } from 'expo-router';
import { loopTilt, MAX_TILT_DELTA } from '@/lib/tilt';
import { LinearGradient as GradientView } from 'expo-linear-gradient';
import Svg, {
  Circle, Defs, G, Line, LinearGradient, Path,
  RadialGradient, Rect, Stop, Text as SvgText, TSpan,
} from 'react-native-svg';

// Hue steps advanced per radian of tilt *change* — the phase accumulates
// tilt deltas rather than mapping absolute orientation, so it works the same
// whether the phone lies flat or is held up at a normal in-hand angle, and a
// ~0.01 rad wobble already visibly shifts the blend.
const PHASE_GAIN = 20;
const UPDATE_MS = 40; // ~25Hz — smooth enough for a sheen, light on the JS bridge

const TILT_A = -14; // primary guilloche family — also carries the shimmer
const TILT_B = 11;  // secondary family, crossing the first for a woven look

// Solid foil color for the edge logo lockup — flat throughout (unlike the
// url(#holo) gradient used elsewhere in this shimmer layer), matching the
// passport gold used across the app (see profile screen's GOLD constant).
const LOGO_FILL = '#F0C550';

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

// Triangular crossfade weights across n stops on a RING for a continuous,
// unbounded phase — 1 at the nearest stop, falling linearly to 0 a full step
// away, measured circularly so the fade from the last hue wraps back into
// the first without a seam. Weights always sum to ~1, so blending them as
// layered opacities never dims or brightens the total, only shifts which hue
// dominates — and the cycle repeats forever as the phase keeps growing in
// either direction.
function crossfadeWeights(phase: number, n: number): number[] {
  const p = ((phase % n) + n) % n;
  return Array.from({ length: n }, (_, i) => {
    const d = Math.abs(p - i);
    return clamp(1 - Math.min(d, n - d), 0, 1);
  });
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if      (h < 60)  { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else              { r = c; g = 0; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Four variants of the same 5-stop rainbow, each rotated a quarter-turn
// around the hue wheel from the last — crossfading between them (by tilt)
// shifts which hues land where along the line, without moving anything.
const N_HUES = 4;
// crossfadeWeights sums to ~1 across the N_HUES layers — that's "fully
// opaque, solid-colored lines" since hueStops are plain opaque hex, not
// rgba. Scale everything down against this so the lines stay as faint
// background texture, not a solid rainbow drawn over the readable text.
const LINE_INTENSITY = 0.45;
// How bright the passport's rainbow gets while the phone is tilting (see
// waveInk below). The rainbow sits faint at rest so the type keeps its
// contrast, then comes up strongly while you tilt: Dan, Dec 23, wanted it as
// obvious as 2.0.5's, whose rainbow stayed at 0.45 all the time.
const MOVING_INTENSITY = 0.7;
// How quickly the passport's tilt brightness fades once you stop, per motion
// update (UPDATE_MS): 0.95 lingers about 2s, so the colors stay up while you
// look at them.
const ENERGY_DECAY = 0.95;

// The passport's colors follow the phone's angle, as real foil does, rather
// than cycling with every movement (Dan, Dec 23): hold still and the color
// holds, tilt back and the same color returns. The angle is measured from a
// resting angle that slowly follows how you hold the phone (BASE_DRIFT per
// update, about 7s to settle), so a new grip comes back to the resting look.
// ANGLE_GAIN is hue steps per radian; four steps are the whole rainbow, so
// it goes round once in about 25 degrees.
const ANGLE_GAIN = 9;
const BASE_DRIFT = 0.006;
// Tilted this far (radians, about 20 degrees) the colors are as bright as
// ANGLE_LIFT of the way to MOVING_INTENSITY, even holding still.
const ANGLE_FULL = 0.35;
const ANGLE_LIFT = 0.6;

// The passport's light band: a soft cream band across the foil that slides
// as you tilt, like light catching a laminated page. Positions are fractions
// of the width: where it rests, and how far a radian of tilt moves it.
// It loops (Dan, Dec 26): the same band follows BAND_LOOP behind, so as one
// slides off an edge the next comes in at the other, about every 40 degrees.
// Held still, the nearest one eases to the resting place (lib/tilt.ts).
const BAND_REST = -0.3;
const BAND_TRAVEL = 2.4;
const BAND_LOOP = 1.7;
const BAND_W = 0.7;
// The band also turns when you twist the phone in its own plane, the way a
// reflection stays put in the room while the page turns under it. The gyro's
// screen-axis rate is added up into a twist (degrees) that eases back to rest
// like the tilt does (BASE_DRIFT) and stops at BAND_TWIST_MAX either way.
const BAND_ANGLE = -24;
const BAND_TWIST_MAX = 70;
const BAND_COLORS = [
  'rgba(255,248,230,0)', 'rgba(255,248,230,0.07)', 'rgba(255,250,240,0.14)',
  'rgba(255,248,230,0.07)', 'rgba(255,248,230,0)',
] as const;
const BAND_STOPS = [0, 0.3, 0.5, 0.7, 1] as const;
const hueStops = (offsetDeg: number, vivid = false) =>
  [0, 1, 2, 3, 4].map(i => hslToHex(offsetDeg + i * 72, vivid ? 1 : 0.85, vivid ? 0.66 : 0.62));

// One proven wave-hump shape, 400 units wide — tiled horizontally across
// whatever span is needed, so density scales with the card's real measured
// size instead of a hardcoded viewBox. (A fixed viewBox that didn't match
// the card's actual on-screen aspect ratio previously cropped/misaligned
// the seal and edge text under preserveAspectRatio="slice" — this
// component measures itself via onLayout and builds geometry from the
// real width/height, so there's nothing left to mismatch.)
const SEG_SPAN = 400;
const waveSegD = (xOffset: number, y: number, amp: number) =>
  `M${xOffset - 20} ${y} C ${xOffset + 40} ${y - amp}, ${xOffset + 80} ${y + amp}, ${xOffset + 120} ${y} ` +
  `S ${xOffset + 200} ${y - amp}, ${xOffset + 240} ${y} S ${xOffset + 320} ${y + amp}, ${xOffset + 380} ${y}`;

function tiledWaveD(y: number, xStart: number, xEnd: number, amp: number): string {
  let d = '';
  for (let x = xStart; x < xEnd; x += SEG_SPAN) d += waveSegD(x, y, amp) + ' ';
  return d;
}

function waveRows(w: number, h: number, yStart: number, rowGap: number, amp: number): string[] {
  const xStart = -0.6 * w;
  const xEnd   = 1.6 * w;
  const rows: string[] = [];
  for (let y = yStart; y < 1.6 * h; y += rowGap) rows.push(tiledWaveD(y, xStart, xEnd, amp));
  return rows;
}

// The passport's fine guilloche (v2.1 redesign): dense, nearly level wave
// lines, each a little out of phase with the next so neighbors drift
// together and apart like engraved banknote line work.
export type FineWaves = { gap: number; amp: number; wavelength: number };

function fineWaveRows(w: number, h: number, { gap, amp, wavelength }: FineWaves): string[] {
  const rows: string[] = [];
  const step = wavelength / 10;
  for (let i = 0, y = -gap; y < h + gap; i++, y += gap) {
    const phase = i * 0.8 + Math.sin(i * 0.23) * 1.2;
    const a = amp * (0.65 + 0.35 * Math.sin(i * 0.37));
    let d = '';
    for (let x = -step; x <= w + step; x += step) {
      const yy = y + a * Math.sin((x / wavelength) * Math.PI * 2 + phase);
      d += `${d ? ' L' : 'M'}${x.toFixed(1)} ${yy.toFixed(1)}`;
    }
    rows.push(d);
  }
  return rows;
}

// Flowing ribbon mesh — a bundle of near-parallel curves whose offsets flip
// sign along the run (off·cos), so the bundle pinches and crosses itself
// mid-sweep like the braided wave meshes on banknotes. It sweeps around the
// bottom-left corner: enters from the left edge and exits through the bottom
// edge, squaring the corner off, balancing the seal/rosette at top-right.
function ribbonPaths(w: number, h: number, count = 26): string[] {
  const spread = h * 0.16;
  const steps = 30;
  // Corner arc the bundle follows, filling the bottom-left quadrant: enters
  // already off-screen past the left edge (x −0.10w at 0.42h), sweeps
  // through the corner, and exits off-screen below the bottom edge (0.60w,
  // 1.10h) — both ends start/finish outside the visible cover. The eased
  // exponents keep it hugging the left edge before turning out through the
  // bottom.
  const base = (t: number) => ({
    x: w * (-0.10 + 0.70 * Math.pow(t, 1.30)),
    y: h * (0.42 + 0.68 * Math.pow(t, 0.75)),
  });
  const paths: string[] = [];
  for (let i = 0; i < count; i++) {
    const off = (i / (count - 1) - 0.5) * 2; // -1..1 across the bundle
    let d = '';
    let prev = base(0);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = base(t);
      // Unit normal of the arc (tangent rotated 90°), from the last sample —
      // offsets ride perpendicular to the sweep so the bundle stays a ribbon
      // through the turn instead of shearing.
      const next = base(Math.min(1, t + 1 / steps));
      const tx = next.x - prev.x, ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len, ny = tx / len;
      const wobble =
        Math.sin(t * Math.PI * 1.6 + 0.4) * h * 0.04 +
        off * spread * Math.cos(t * Math.PI * 1.15);
      const x = p.x + nx * wobble;
      const y = p.y + ny * wobble;
      d += `${s === 0 ? 'M' : ' L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      prev = p;
    }
    paths.push(d);
  }
  return paths;
}

// A ring of overlapping circles around a shared center — the classic
// spirograph/guilloche "rosette" seen on currency and certificates. Each
// circle's own center sits on a small ring (radius offsetR) around (cx,cy);
// with circR slightly less than offsetR, no single circle reaches the true
// center, leaving the small clear hole that gives the flower its shape.
function rosette(cx: number, cy: number, offsetR: number, circR: number, count: number, phase = 0) {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (i * 2 * Math.PI) / count;
    return { cx: cx + Math.cos(a) * offsetR, cy: cy + Math.sin(a) * offsetR, r: circR };
  });
}

// String-art web: chords from each of `count` points on the inner ring to
// the point `skip` steps around on the outer ring. Rendered with both
// +skip and -skip, the chords cross into the woven net/fan mesh that fills
// the bands between circle rings on engraved certificates.
function webBand(cx: number, cy: number, rIn: number, rOut: number, count: number, skip: number) {
  return Array.from({ length: count }, (_, i) => {
    const a1 = (i * 2 * Math.PI) / count;
    const a2 = ((i + skip) * 2 * Math.PI) / count;
    return {
      x1: cx + Math.cos(a1) * rIn,  y1: cy + Math.sin(a1) * rIn,
      x2: cx + Math.cos(a2) * rOut, y2: cy + Math.sin(a2) * rOut,
    };
  });
}

// ── Seal center ── engraved line art of the app icon, in units of the seal
// radius with y pointing down: a woven band of six phase-shifted sine rings
// (in place of clock ticks), the mountain outline with fine wavy hatching and
// snowcap contour lines under the peaks, a spirograph (hypotrochoid) sun with
// fine rings spreading from it across the sky, and wavy water lines below.
const MTN: [number, number][] = [[-0.63, 0.47], [-0.21, -0.26], [0, 0.05], [0.24, -0.42], [0.63, 0.47]];
const MTN_BASE = 0.47;
// Each peak's snow line: no hatching above it, contour lines just below it.
const PEAKS = [{ x: -0.21, snow: -0.17 }, { x: 0.24, snow: -0.31 }];
const SUN = { x: 0.47, y: -0.5, r: 0.15 };
const SKY_R = 0.95; // rings and water stop just inside the seal's inner circle

function insideMountain(x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = MTN.length - 1; i < MTN.length; j = i++) {
    const [xi, yi] = MTN[i], [xj, yj] = MTN[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Where the mountain outline crosses height y, left to right; consecutive
// pairs are the spans inside the mountain.
function mountainCrossings(y: number): number[] {
  const xs: number[] = [];
  for (let i = 0, j = MTN.length - 1; i < MTN.length; j = i++) {
    const [xi, yi] = MTN[i], [xj, yj] = MTN[j];
    if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
  }
  return xs.sort((a, b) => a - b);
}

const nearestPeak = (x: number) =>
  PEAKS.reduce((best, pk) => (Math.abs(pk.x - x) < Math.abs(best.x - x) ? pk : best));

// The span at height y that belongs to the given peak.
function peakSpan(y: number, peakX: number): [number, number] | null {
  const xs = mountainCrossings(y);
  let best: [number, number] | null = null;
  for (let k = 0; k + 1 < xs.length; k += 2) {
    if (!best || Math.abs((xs[k] + xs[k + 1]) / 2 - peakX) < Math.abs((best[0] + best[1]) / 2 - peakX)) {
      best = [xs[k], xs[k + 1]];
    }
  }
  return best;
}

function sealGeometry(cx: number, cy: number, r: number) {
  const pt = (x: number, y: number) => `${(cx + x * r).toFixed(1)} ${(cy + y * r).toFixed(1)}`;

  // Six closed rings around the band, each a sine wave in radius with the
  // same frequency and a sixth of a turn of phase apart, so they braid.
  let weave = '';
  for (let i = 0; i < 6; i++) {
    const phase = (i * 2 * Math.PI) / 6;
    for (let s = 0; s <= 480; s++) {
      const t = (s / 480) * 2 * Math.PI;
      const rho = 1.08 + 0.06 * Math.sin(16 * t + phase);
      weave += `${s === 0 ? 'M' : 'L'}${pt(Math.cos(t) * rho, Math.sin(t) * rho)}`;
    }
    weave += 'Z';
  }

  const mountain = `M${MTN.map(([x, y]) => pt(x, y)).join('L')}Z`;

  // Wavy hatching inside the mountain, kept off the outline and out of the
  // snowcaps.
  let hatch = '';
  let row = 0;
  for (let y = -0.4; y < MTN_BASE - 0.02; y += 0.045, row++) {
    const xs = mountainCrossings(y);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = xs[k] + 0.03, x1 = xs[k + 1] - 0.03;
      if (x1 - x0 < 0.04) continue;
      if (y < nearestPeak((x0 + x1) / 2).snow + 0.08) continue;
      for (let x = x0, first = true; ; x += 0.025, first = false) {
        const xx = Math.min(x, x1);
        hatch += `${first ? 'M' : 'L'}${pt(xx, y + 0.012 * Math.sin(xx * 38 + row * 1.3))}`;
        if (xx >= x1) break;
      }
    }
  }

  // Two jagged contour lines under each peak, where the snow ends.
  let snow = '';
  for (const pk of PEAKS) {
    [0, 0.045].forEach((depth, li) => {
      const y = pk.snow + depth;
      const span = peakSpan(y, pk.x);
      if (!span) return;
      const [xl, xr] = span;
      const d = xr - xl;
      const dips = li === 0 ? [0, 0.05, 0.005, 0.045, 0] : [0, 0.035, 0.01, 0.03, 0];
      snow += dips.map((dy, i) => `${i === 0 ? 'M' : 'L'}${pt(xl + (d * i) / 4, y + dy)}`).join('');
    });
  }

  // Hypotrochoid rosette: a 7-unit circle rolling inside a 12-unit one,
  // traced from 6 units off its center, gives 12 looped petals.
  let sun = '';
  {
    const R = 12, rr = 7, dd = 6;
    const k = SUN.r / (R - rr + dd);
    const end = 2 * Math.PI * rr;
    for (let t = 0, first = true; t <= end + 1e-6; t += 0.04, first = false) {
      const x = (R - rr) * Math.cos(t) + dd * Math.cos(((R - rr) / rr) * t);
      const y = (R - rr) * Math.sin(t) - dd * Math.sin(((R - rr) / rr) * t);
      sun += `${first ? 'M' : 'L'}${pt(SUN.x + x * k, SUN.y + y * k)}`;
    }
  }

  // Fine rings around the sun, drawn only in open sky: inside the seal,
  // above the water, and a little clear of the mountain.
  let sky = '';
  for (let rho = SUN.r + 0.06; rho < 1.9; rho += 0.06) {
    const step = 0.025 / rho;
    let drawing = false;
    for (let a = 0; a <= 2 * Math.PI + step / 2; a += step) {
      const x = SUN.x + Math.cos(a) * rho, y = SUN.y + Math.sin(a) * rho;
      const ok = x * x + y * y < SKY_R * SKY_R && y < MTN_BASE - 0.02 && !insideMountain(x, y + 0.035);
      if (ok) sky += `${drawing ? 'L' : 'M'}${pt(x, y)}`;
      drawing = ok;
    }
  }

  // Wavy water lines below the mountain, out to the seal's edge.
  let water = '';
  row = 0;
  for (let y = 0.54; y < 0.92; y += 0.07, row++) {
    const half = Math.sqrt(SKY_R * SKY_R - y * y) - 0.02;
    for (let x = -half, first = true; ; x += 0.025, first = false) {
      const xx = Math.min(x, half);
      water += `${first ? 'M' : 'L'}${pt(xx, y + 0.018 * Math.sin(xx * 42 + row * 0.9))}`;
      if (xx >= half) break;
    }
  }

  return { weave, mountain, hatch, snow, sun, sky, water };
}

export type SealPlacement = { cx: number; cy: number; r: number };

// Pure geometry build for a given (w,h) — wave rows, seal/rosette/web
// mandala, ribbon mesh. Cached below by exact (w,h) since it's the same
// handful of trig-heavy loops every time a caller asks for that size again
// (e.g. the passport-expand overlay re-mounting this component at its
// fixed cover size on every open) — without the cache, that recomputation
// happening synchronously on mount was slow enough to eat into the first
// few frames of the overlay's own entrance animation, so it either had to
// delay mounting this (leaving the cover a flash of plain green with no
// pattern before popping in) or visibly stutter the animation's start.
function buildLayers(w: number, h: number, placement?: SealPlacement, fine?: FineWaves) {
  const rowsA = fine
    ? fineWaveRows(w, h, fine)
    : waveRows(w, h, -0.6 * h,           h / 9,   h * 0.11); // primary — shimmers
  const rowsB = waveRows(w, h, -0.6 * h + h / 17,   h / 7.6, h * 0.08); // secondary — static crosshatch
  // Default: kept deliberately small — the seal + mandala is background
  // texture on a card full of real text; at h*0.42 with three bands it
  // dominated. Shrunk further (0.21 → 0.13) so the bottom-left ribbon sweep
  // has the whole lower-left quadrant to itself without tangling with the
  // rings. The seal is drawn upright now (the mountain shouldn't lean), so
  // the default center is where the old TILT_A turn used to put it.
  const tilt = (TILT_A * Math.PI) / 180;
  const sealCx = placement?.cx ?? w / 2 + w * 0.32 * Math.cos(tilt);
  const sealCy = placement?.cy ?? h / 2 + w * 0.32 * Math.sin(tilt);
  const sealR = placement?.r ?? h * 0.13;
  // Two interleaved rosette rings — different radius, size, and a
  // half-step phase shift, so the circles weave through each other into a
  // moiré lattice instead of one string of evenly-spaced rings. circR is
  // several times the center-to-center spacing so consecutive circles
  // overlap neighbors deep (spirograph weave, not barely-touching rings).
  // Bands hug the seal — inner rosette ring's near edge basically touches
  // the seal's outline, no dead gap between logo and decoration.
  const rosetteCircles = [
    ...rosette(sealCx, sealCy, sealR * 1.17, sealR * 0.235, 72),
    ...rosette(sealCx, sealCy, sealR * 1.26, sealR * 0.2,   72, Math.PI / 72),
  ];
  // One crossing string-art web band, framed by two solid rings — the
  // outermost circle-ring band from the reference dropped; with the
  // smaller seal it pushed the mandala's footprint back to "distracting".
  const webLines = [
    ...webBand(sealCx, sealCy, sealR * 1.44, sealR * 1.74, 72, 6),
    ...webBand(sealCx, sealCy, sealR * 1.44, sealR * 1.74, 72, -6),
  ];
  const frameRings = [1.42, 1.76].map(k => sealR * k);
  const ribbon = ribbonPaths(w, h).join('');
  const seal = sealGeometry(sealCx, sealCy, sealR);
  // Drawn as one path each wherever that looks the same (opaque ink, or lines
  // that never cross): every separate line is its own native view and its own
  // gradient fill on the main thread, and hundreds of them held up whatever
  // else was on the page (onboarding's text and button, Dec 28). The seal's
  // resting copy is see-through and overlaps itself, so it stays separate.
  const n = (v: number) => v.toFixed(2);
  const rosettePath = rosetteCircles.map(c =>
    `M${n(c.cx - c.r)} ${n(c.cy)}a${n(c.r)} ${n(c.r)} 0 1 0 ${n(c.r * 2)} 0a${n(c.r)} ${n(c.r)} 0 1 0 ${n(-c.r * 2)} 0`).join('');
  const webPath = webLines.map(l => `M${n(l.x1)} ${n(l.y1)}L${n(l.x2)} ${n(l.y2)}`).join('');
  return {
    wavesA: rowsA.join(' '), wavesB: rowsB.join(' '), sealCx, sealCy, sealR, seal,
    rosetteCircles, webLines, rosettePath, webPath, frameRings, ribbon,
  };
}

const layersCache = new Map<string, ReturnType<typeof buildLayers>>();

function getCachedLayers(w: number, h: number, placement?: SealPlacement, fine?: FineWaves) {
  const key = (placement ? `${w}x${h}@${placement.cx},${placement.cy},${placement.r}` : `${w}x${h}`)
    + (fine ? `~${fine.gap},${fine.amp},${fine.wavelength}` : '');
  let cached = layersCache.get(key);
  if (!cached) {
    cached = buildLayers(w, h, placement, fine);
    layersCache.set(key, cached);
  }
  return cached;
}

/** Works out the pattern for a size ahead of time, so it's ready when it's drawn. */
export function prepareShine(w: number, h: number, placement?: SealPlacement, fine?: FineWaves) {
  getCachedLayers(w, h, placement, fine);
}

// The seal: inner and outer rings with the woven band between them, and the
// engraved scene inside (see sealGeometry). Hatching and sky rings are finer
// than the outlines, like an engraving.
function SealMark({ cx, cy, r, seal, stroke, strokeWidth = 1 }: {
  cx: number; cy: number; r: number; seal: ReturnType<typeof sealGeometry>; stroke: string; strokeWidth?: number;
}) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} stroke={stroke} strokeWidth={strokeWidth} fill="none" />
      <Circle cx={cx} cy={cy} r={r * 1.16} stroke={stroke} strokeWidth={strokeWidth * 0.6} fill="none" opacity={0.6} />
      <Path d={seal.weave} stroke={stroke} strokeWidth={strokeWidth * 0.5} fill="none" />
      <Path d={seal.sky} stroke={stroke} strokeWidth={strokeWidth * 0.35} fill="none" />
      <Path d={seal.sun} stroke={stroke} strokeWidth={strokeWidth * 0.5} fill="none" />
      <Path d={seal.water} stroke={stroke} strokeWidth={strokeWidth * 0.5} fill="none" />
      <Path d={seal.hatch} stroke={stroke} strokeWidth={strokeWidth * 0.4} fill="none" />
      <Path d={seal.snow} stroke={stroke} strokeWidth={strokeWidth * 0.6} fill="none" />
      <Path d={seal.mountain} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" fill="none" />
    </G>
  );
}

// Cover background: a dense, two-angle guilloche lattice (like currency/
// passport security print), a soft static spotlight/vignette for depth, an
// engraved compass/mountain seal, and a holo micro-print strip on the right
// edge — all behind the cover's text siblings by plain document order (this
// renders as their first sibling).
//
// The seal/rosette/text shimmer is a second, identical copy of that art (in
// holo-gradient color) layered on top of the static gold base copy, inside
// a plain Animated.View whose opacity responds to device tilt. The wave
// lines get a different treatment (see N_HUES above): they're always fully
// colorful, never faint gold — tilt crossfades between four hue-rotated
// copies of the same static line geometry, so color shifts across the
// rainbow without the lines themselves moving. Deliberately NOT using
// Reanimated's useAnimatedProps on the SVG gradient/group/text here —
// animating those directly aborts the app (SIGABRT in
// reanimated::ReanimatedCommitHook::shadowTreeWillCommit; react-native-svg's
// Defs/paint-server + group elements aren't safe targets for Reanimated's
// Fabric prop-commit path on this RN/reanimated/svg version combo). Plain
// RN Animated on a normal View only ever touches opacity, which is the
// standard, safe path.
export function HolographicShine({ edgeTextSize, edgeTextSpan, staticSize, lineIntensity, wavesAboveSeal, staticShimmer, seal, edgeLockup = true, fineWaves, waveInk, sealInk }: {
  /** Fixed px text size for the ParkQuest logo+wordmark lockup on the right
      edge. Defaults to scaling with container height — right for
      card-sized containers, oversized on the passport page's
      near-full-screen cover. */
  edgeTextSize?: number;
  /** [startFrac, endFrac] of container height the logo+wordmark lockup is
      vertically centered within. Defaults to nearly the full height; the
      passport page pins it to the name-through-stats zone instead. */
  edgeTextSpan?: [number, number];
  /** Fixed geometry size in px — skips self-measurement entirely. Use when
      the container's height changes across loading states (e.g. the passport
      cover): measured geometry would rebuild + visibly rescale when content
      lands, whereas a fixed size keeps the pattern rock-steady and lets the
      container's overflow clipping absorb the difference. */
  staticSize?: { w: number; h: number };
  /** Overrides the default 0.45 opacity ceiling for the colorful wave-line
      family — the passport page's near-full-screen cover reads the same
      geometry much larger than the profile card, so it needs to sit fainter
      to stay clear of the identity/stats text on top. */
  lineIntensity?: number;
  /** Stacks the wave lines above the seal/mandala/ribbon group instead of
      below it (the default) — still behind every real text sibling outside
      this component regardless, since that's plain document order one level up. */
  wavesAboveSeal?: boolean;
  /** Freezes the hue pattern at its resting phase and skips the DeviceMotion
      subscription entirely — for renders that get captured as a static image
      (the passport export card) rather than viewed live, where a
      device-tilt-driven shimmer would be pointless overhead and, worse,
      would make the captured frame depend on whatever tilt the phone
      happened to be at when the user tapped "share." */
  staticShimmer?: boolean;
  /** Where the seal sits and how big, in px of this component's own size.
      Defaults to a small seal right of center. Pass a constant object (or
      a memoized one): the geometry is cached by it. */
  seal?: SealPlacement;
  /** The ParkQuest logo lockup up the right edge. The You page's passport
      card turns it off, since its seal sits on that edge. */
  edgeLockup?: boolean;
  /** The passport's dense, level guilloche in place of the wide tilted
      sweeps (v2.1 redesign). The tilt shimmer runs on these lines the same way.
      Pass a constant object: the geometry is cached by it. */
  fineWaves?: FineWaves;
  /** A solid color for the wave lines under the shimmer, so they read at
      rest (the design's gold line work). Default: shimmer only. */
  waveInk?: string;
  /** The seal's resting color. Default: almost invisible until tilted. */
  sealInk?: string;
} = {}) {
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);
  const size = staticSize ?? measured;
  const intensity = lineIntensity ?? LINE_INTENSITY;
  const glow = useRef(new Animated.Value(0.08)).current;
  const REST_PHASE = (N_HUES - 1) / 2;
  const hueGlows = useRef(
    crossfadeWeights(REST_PHASE, N_HUES).map(wt => new Animated.Value(wt * intensity))
  ).current;
  // Unbounded hue phase, advanced by tilt deltas — see the listener below.
  const phaseRef = useRef(REST_PHASE);
  // How lively the passport's shimmer is: raised by tilting, decays when still.
  const energyRef = useRef(0);
  const prevRotRef = useRef<{ beta: number; gamma: number } | null>(null);
  // The passport's resting angle (see ANGLE_GAIN).
  const baseRotRef = useRef<{ beta: number; gamma: number } | null>(null);
  // The light band's place in its loop, in widths, never wrapped (see
  // BAND_LOOP): the wrap is the native modulo below, so the animation between
  // two samples never runs backwards across the card.
  const bandPosRef = useRef(0);
  const bandX = useRef(new Animated.Value(0)).current;
  // The band's twist from BAND_ANGLE, in degrees (see BAND_TWIST_MAX).
  const twistRef = useRef(0);
  const prevTimeRef = useRef<number | null>(null);
  const bandTurn = useRef(new Animated.Value(0)).current;
  const bandRotate = useMemo(() => bandTurn.interpolate({
    inputRange: [-BAND_TWIST_MAX, BAND_TWIST_MAX],
    outputRange: [`${BAND_ANGLE - BAND_TWIST_MAX}deg`, `${BAND_ANGLE + BAND_TWIST_MAX}deg`],
  }), [bandTurn]);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    // Quantized to 16px steps — containers whose height settles a few px
    // after first layout (e.g. skeleton → real content swaps) shouldn't
    // rebuild the whole pattern geometry; a visible reshuffle for nothing.
    const width  = Math.round(e.nativeEvent.layout.width / 16) * 16;
    const height = Math.round(e.nativeEvent.layout.height / 16) * 16;
    setMeasured(prev => (prev && prev.w === width && prev.h === height) ? prev : { w: width, h: height });
  }, []);

  const w = size?.w ?? 0;
  const bandLoopX = useMemo(() => Animated.modulo(bandX, Math.max(1, w * BAND_LOOP)), [bandX, w]);
  const h = size?.h ?? 0;

  // Tabs stay mounted when you switch away (no unmountOnBlur), so a plain
  // useEffect would keep the gyro polling in the background forever —
  // useFocusEffect starts/stops the subscription with screen focus instead.
  useFocusEffect(
    useCallback(() => {
      if (!size || staticShimmer) return; // wait for a measured layout before we have a px range to map into
      DeviceMotion.setUpdateInterval(UPDATE_MS);
      const sub = DeviceMotion.addListener(({ rotation, rotationRate }) => {
        if (!rotation) return;
        const { beta, gamma } = rotation;
        // Seconds since the last update, for adding up the twist rate.
        const prevTime = prevTimeRef.current;
        prevTimeRef.current = rotation.timestamp;
        const dt = prevTime == null ? 0 : clamp(rotation.timestamp - prevTime, 0, 0.2);

        // Phase accumulates CHANGE in tilt, both axes summed — not absolute
        // orientation. That makes it orientation-agnostic (works identically
        // held flat or upright in the hand) and endless: keep tilting in any
        // direction and the hues keep cycling around the ring, instead of
        // saturating after one sweep of an absolute range.
        const prev = prevRotRef.current;
        prevRotRef.current = { beta, gamma };
        if (!prev) { baseRotRef.current = { beta, gamma }; return; }
        const db = beta - prev.beta;
        const dg = gamma - prev.gamma;
        // Orientation flips (gamma's sign jump past vertical) read as huge
        // deltas — skip them so the colors don't leap a cycle in one frame.
        // The passport's resting angle jumps with them, so its angle doesn't.
        if (Math.abs(db) > MAX_TILT_DELTA || Math.abs(dg) > MAX_TILT_DELTA) {
          if (baseRotRef.current) { baseRotRef.current.beta += db; baseRotRef.current.gamma += dg; }
          return;
        }
        // The passport (waveInk): color from the angle (see ANGLE_GAIN).
        // Elsewhere the hues cycle with movement, as before.
        let angleMag = 0;
        if (waveInk) {
          const base = baseRotRef.current ?? { beta, gamma };
          base.beta += (beta - base.beta) * BASE_DRIFT;
          base.gamma += (gamma - base.gamma) * BASE_DRIFT;
          baseRotRef.current = base;
          const ab = beta - base.beta;
          const ag = gamma - base.gamma;
          phaseRef.current = REST_PHASE + (ab + ag) * ANGLE_GAIN;
          angleMag = clamp((Math.abs(ab) + Math.abs(ag)) / ANGLE_FULL, 0, 1);
          bandPosRef.current = loopTilt(bandPosRef.current, (dg + db * 0.6) * BAND_TRAVEL, BAND_LOOP, BASE_DRIFT);
          Animated.timing(bandX, {
            toValue: bandPosRef.current * w,
            duration: UPDATE_MS * 2, easing: Easing.linear, useNativeDriver: true,
          }).start();
          // Twisting the phone counterclockwise (a positive rate around the
          // screen's axis) turns the band clockwise on the card by as much,
          // so it holds its angle in the room.
          const twistRate = rotationRate?.alpha ?? 0; // degrees per second
          twistRef.current = clamp(
            (twistRef.current + twistRate * dt) * (1 - BASE_DRIFT),
            -BAND_TWIST_MAX, BAND_TWIST_MAX,
          );
          Animated.timing(bandTurn, {
            toValue: twistRef.current,
            duration: UPDATE_MS * 2, easing: Easing.linear, useNativeDriver: true,
          }).start();
        } else {
          phaseRef.current += (db + dg) * PHASE_GAIN;
        }

        // Shimmer brightness tracks how fast you're tilting right now. On
        // the passport it's far more sensitive, and it lingers: it jumps up
        // with movement and fades out over about two seconds.
        const rateMag = clamp((Math.abs(db) + Math.abs(dg)) / 0.02, 0, 1);
        if (waveInk) {
          const sensitive = clamp((Math.abs(db) + Math.abs(dg)) / 0.006, 0, 1);
          energyRef.current = Math.max(sensitive, energyRef.current * ENERGY_DECAY);
        }
        const energy = waveInk ? energyRef.current : rateMag;
        Animated.timing(glow, {
          toValue: 0.10 + energy * (waveInk ? 0.4 : 0.34), duration: UPDATE_MS * 2, easing: Easing.linear, useNativeDriver: true,
        }).start();

        // Over the passport's solid gold line work (waveInk), the rainbow
        // sits faint at rest and brightens strongly while you tilt, or while
        // you hold it tilted. Without waveInk, constant as before.
        const lift = Math.max(energy, angleMag * ANGLE_LIFT);
        const level = waveInk ? intensity + lift * (MOVING_INTENSITY - intensity) : intensity;
        crossfadeWeights(phaseRef.current, N_HUES).forEach((wt, i) => {
          Animated.timing(hueGlows[i], {
            // Twice the update interval on the passport, not three times:
            // the colors follow the tilt more closely.
            toValue: wt * level, duration: waveInk ? UPDATE_MS * 2 : UPDATE_MS, easing: Easing.linear, useNativeDriver: true,
          }).start();
        });
      });
      return () => {
        sub.remove(); prevRotRef.current = null; baseRotRef.current = null; prevTimeRef.current = null;
      };
    // intensity is a per-mount prop, not reactive state — omitted from deps deliberately
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size, glow, hueGlows, bandX, bandTurn])
  );

  const sealCx = seal?.cx, sealCy = seal?.cy, sealR = seal?.r;
  const layers = useMemo(
    () => (size ? getCachedLayers(w, h, sealCx != null && sealCy != null && sealR != null ? { cx: sealCx, cy: sealCy, r: sealR } : undefined, fineWaves) : null),
    [size, w, h, sealCx, sealCy, sealR, fineWaves],
  );
  // Fine waves run level; the original sweeps keep their turn.
  const waveTurn = fineWaves ? 0 : TILT_A;

  // Wave lines — always fully colorful (not faint-gold-then-shimmer like the
  // rest of the pattern). Four copies of the identical static geometry, each
  // a different quarter-turn of the same 5-stop rainbow; tilt crossfades
  // their opacity via hueGlows, so color shifts across the wheel without any
  // line moving. Extracted from render order below so wavesAboveSeal can
  // stack it relative to the static seal/mandala/ribbon group — it's still
  // behind every real text sibling outside this component either way, since
  // that's plain document order one level up (this whole component renders
  // as the cover's first child).
  const waveLines = size && layers && [
    waveInk ? (
      <Svg key="ink" width={w} height={h} viewBox={`0 0 ${w} ${h}`} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Path d={layers.wavesA} stroke={waveInk} strokeWidth={0.7} fill="none" />
      </Svg>
    ) : null,
    ...Array.from({ length: N_HUES }).map((_, vi) => (
    <Animated.View
      key={vi}
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, { opacity: hueGlows[vi] }]}
    >
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} pointerEvents="none">
        <Defs>
          <LinearGradient id={`hue${vi}`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={w} y2={0}>
            {hueStops(vi * (360 / N_HUES), !!waveInk).map((color, si) => (
              <Stop key={si} offset={si / 4} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <G rotation={waveTurn} origin={[w / 2, h / 2]}>
          <Path d={layers.wavesA} stroke={`url(#hue${vi})`} strokeWidth={fineWaves ? 0.8 : 1} fill="none" />
        </G>
      </Svg>
    </Animated.View>
    )),
  ];

  const staticSvg = size && layers && (
          <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} pointerEvents="none">
            <Defs>
              <RadialGradient id="spotlight" cx="18%" cy="8%" r="70%">
                <Stop offset="0" stopColor="#fff8e6" stopOpacity={0.16} />
                <Stop offset="1" stopColor="#fff8e6" stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="vignette" cx="88%" cy="100%" r="75%">
                <Stop offset="0" stopColor="#000000" stopOpacity={0.24} />
                <Stop offset="1" stopColor="#000000" stopOpacity={0} />
              </RadialGradient>
            </Defs>

            {/* Ambient depth — fixed light source, doesn't move with tilt */}
            <Rect x={0} y={0} width={w} height={h} fill="url(#spotlight)" />
            <Rect x={0} y={0} width={w} height={h} fill="url(#vignette)" />

            {/* Secondary crosshatch family — static, crossing angle, denser/thinner.
                Kept faint — this cover now carries real stats/numbers, not just
                decorative identity text, so the pattern has to stay well behind
                it in contrast, not compete with it. */}
            <G rotation={TILT_B} origin={[w / 2, h / 2]}>
              <Path d={layers.wavesB} stroke="rgba(201,169,74,0.007)" strokeWidth={0.6} fill="none" />
            </G>

            {/* Seal + mandala — static base, always visible, drawn on top of
                the rainbow lines like a stamp impression over paper. Seal
                stays gold (it's the official mark); the surrounding bands go
                muted sage/teal like the engraved-certificate reference, which
                sits naturally against the dark green cover next to the gold. */}
            <G>
              <SealMark cx={layers.sealCx} cy={layers.sealCy} r={layers.sealR} seal={layers.seal} stroke={sealInk ?? 'rgba(201,169,74,0.007)'} />
              {layers.rosetteCircles.map((c, i) => (
                <Circle key={i} cx={c.cx} cy={c.cy} r={c.r} stroke={sealInk ?? 'rgba(142,196,166,0.009)'} strokeWidth={0.5} fill="none" />
              ))}
              {layers.webLines.map((l, i) => (
                <Line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={sealInk ?? 'rgba(120,182,170,0.007)'} strokeWidth={0.4} />
              ))}
              {layers.frameRings.map((r, i) => (
                <Circle key={i} cx={layers.sealCx} cy={layers.sealCy} r={r} stroke={sealInk ?? 'rgba(120,182,170,0.01)'} strokeWidth={i === 0 ? 0.8 : 0.5} fill="none" />
              ))}
            </G>

            {/* Bottom-left corner ribbon mesh — static base copy, faint like
                the mandala's; the shimmer copy below carries the color. */}
            <G>
              <Path d={layers.ribbon} stroke="rgba(142,196,166,0.01)" strokeWidth={0.5} fill="none" />
            </G>
          </Svg>
  );

  return (
    <View style={[StyleSheet.absoluteFillObject, waveInk ? { overflow: 'hidden' } : null]} onLayout={staticSize ? undefined : onLayout} pointerEvents="none">
      {size && layers && (
        <>
          {wavesAboveSeal ? staticSvg : waveLines}
          {wavesAboveSeal ? waveLines : staticSvg}

          {/* Holo shimmer copy of the seal/rosette/text — plain Animated.View,
              opacity only. Never touches SVG native props directly (see the
              note above on why). */}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFillObject, { opacity: glow }]}
          >
            <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} pointerEvents="none">
              <Defs>
                <LinearGradient id="holo" gradientUnits="userSpaceOnUse" x1={-w * 0.2} y1={0} x2={w * 1.2} y2={h}>
                  <Stop offset="0"    stopColor="#ff6ec7" />
                  <Stop offset="0.25" stopColor="#ffd36e" />
                  <Stop offset="0.5"  stopColor="#6effc0" />
                  <Stop offset="0.75" stopColor="#6ec7ff" />
                  <Stop offset="1"    stopColor="#c76eff" />
                </LinearGradient>
              </Defs>

              {/* opacity on the group halves the mandala's share of the tilt
                  shimmer without dimming the ParkQuest logo lockup below it */}
              <G opacity={0.45}>
                <SealMark cx={layers.sealCx} cy={layers.sealCy} r={layers.sealR} seal={layers.seal} stroke="url(#holo)" />
                <Path d={layers.rosettePath} stroke="url(#holo)" strokeWidth={0.5} fill="none" />
                <Path d={layers.webPath} stroke="url(#holo)" strokeWidth={0.4} fill="none" />
                {layers.frameRings.map((r, i) => (
                  <Circle key={i} cx={layers.sealCx} cy={layers.sealCy} r={r} stroke="url(#holo)" strokeWidth={i === 0 ? 0.8 : 0.5} fill="none" />
                ))}
              </G>

              {/* Ribbon mesh shimmer — same holo treatment as the mandala */}
              <G opacity={0.45}>
                <Path d={layers.ribbon} stroke="url(#holo)" strokeWidth={0.5} fill="none" />
              </G>

              {/* ParkQuest logo + wordmark lockup, upright along the right
                  edge — same mountain glyph + "ParkQuest" wordmark as the
                  feed/profile header's Wordmark component, laid out
                  horizontally then rotated -90 as one group so it climbs
                  the edge exactly like the old rotated PARKQUEST
                  micro-print did. Solid fill (not the holo gradient) so
                  glyph and text read as one flat color throughout, same as
                  a foil stamp. textLength + lengthAdjust="spacing" pins the
                  text run to a fixed width so the icon's position can be
                  computed exactly. */}
              {edgeLockup && (() => {
                const [startFrac, endFrac] = edgeTextSpan ?? [0.02, 0.98];
                const cy = ((startFrac + endFrac) / 2) * h;
                const fontSize = edgeTextSize ?? Math.max(8, h * 0.08);
                const iconSize = fontSize / 0.82; // matches Wordmark's icon:text size ratio
                // Rotation pivot sits at the row's own vertical center (cy), so
                // after the -90 turn that vertical thickness becomes the
                // distance from the right edge — pivotX has to back off by
                // half of it, or the icon's top/bottom half is clipped by the
                // card's viewBox instead of sitting flush against the edge.
                const edgePad = 4;
                const pivotX = w - iconSize / 2 - edgePad;
                const gap = fontSize * 0.3;
                const textWidth = fontSize * 5.2; // tuned for "ParkQuest" at this weight
                const totalWidth = iconSize + gap + textWidth;
                const rowStartX = pivotX - totalWidth / 2;
                return (
                  <G transform={`rotate(-90, ${pivotX}, ${cy})`}>
                    <G transform={`translate(${rowStartX}, ${cy - iconSize / 2}) scale(${iconSize / 24})`}>
                      <Path
                        d="M3 20L9 9l3 5 3-7 6 13H3z"
                        stroke={LOGO_FILL}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                      <Circle cx={20} cy={4} r={3.5} fill={LOGO_FILL} />
                    </G>
                    <SvgText
                      x={rowStartX + iconSize + gap}
                      y={cy + fontSize * 0.32}
                      fontSize={fontSize}
                      fill={LOGO_FILL}
                      textLength={textWidth}
                      lengthAdjust="spacing"
                    >
                      <TSpan fontWeight="800">Park</TSpan>
                      <TSpan fontWeight="500">Quest</TSpan>
                    </SvgText>
                  </G>
                );
              })()}
            </Svg>
          </Animated.View>

          {/* The passport's light band (see BAND_REST): laid out at its
              resting place, turned and then moved across itself on the
              native driver. Long enough to cross the card at any turn.
              Still under the passport's text, which comes after this whole
              component. Not on captured images (staticShimmer). */}
          {waveInk && !staticShimmer ? (() => {
            const bandW = w * BAND_W;
            const bandH = Math.hypot(w, h) * 2.2;
            // bandLoopX runs from 0 to one loop, so this one starts at rest
            // and the one a loop behind takes over as it leaves.
            return [0, -1].map(k => (
              <Animated.View
                key={k}
                pointerEvents="none"
                style={{
                  position: 'absolute', width: bandW, height: bandH,
                  left: w / 2 - bandW / 2 + BAND_REST * w, top: h / 2 - bandH / 2,
                  transform: [{ rotate: bandRotate }, { translateX: bandLoopX }, { translateX: k * BAND_LOOP * w }],
                }}
              >
                <GradientView
                  colors={BAND_COLORS}
                  locations={BAND_STOPS}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            ));
          })() : null}
        </>
      )}
    </View>
  );
}
