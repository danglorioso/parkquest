// Light that follows the phone's tilt round a loop: the passport's light band
// (HolographicShine) and its emblem's sheen (PassportFace). Dan, Dec 26: tilt
// far enough and the light comes round again, and however you've come to hold
// the phone, it settles back to its resting place, so there's always light to
// move.

/** A change in angle above this (radians) in one sample is a flip in how the
    angle is reported (e.g. past vertical), not motion. */
export const MAX_TILT_DELTA = 0.35;

/**
 * The loop position after one sample: moved by `delta`, then eased by `drift`
 * toward the nearest resting place. Every whole `period` is one, so it's never
 * more than half a loop away and never winds back through several.
 */
export function loopTilt(position: number, delta: number, period: number, drift: number): number {
  const p = position + delta;
  return p + (Math.round(p / period) * period - p) * drift;
}
