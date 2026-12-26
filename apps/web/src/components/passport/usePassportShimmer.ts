import { useEffect, useRef } from "react";

// The passport's shimmer on the web: the app's HolographicShine, with the
// pointer standing in for the phone's tilt. As there, nothing is redrawn while
// it runs: the rainbow lines are still pictures whose opacity changes, and the
// light band only moves, so the browser can do it all without repainting the
// card. Everything eases toward the pointer once per frame.

/** Copies of the rainbow, each a quarter turn of the color wheel from the last. */
export const HUES = 4;
const REST_PHASE = (HUES - 1) / 2;
// The app's levels: faint at rest, strong while moving, and part of the way
// there while held at an angle.
const REST_LEVEL = 0.06;
const MOVING_LEVEL = 0.7;
const HELD_LIFT = 0.6;
// Hue steps across the card's width and height (4 is once round the rainbow).
const STEPS_X = 4.5;
const STEPS_Y = 2.25;
// How fast things follow, in ms to cover about two thirds of the way.
const FOLLOW = 60;
const LEAVE = 380;
const ENERGY_FADE = 780;
/** Where the light band rests, as a fraction of the card's width from its center. */
const BAND_REST = -0.45;

/** How much of each copy shows at this point on the wheel; always adds up to 1. */
export function hueWeights(phase: number) {
  const p = ((phase % HUES) + HUES) % HUES;
  return Array.from({ length: HUES }, (_, i) => {
    const d = Math.abs(p - i);
    return Math.max(0, 1 - Math.min(d, HUES - d));
  });
}

export const restingHues = hueWeights(REST_PHASE).map(w => w * REST_LEVEL);
export const RESTING_GLOW = 0.08;
export const restingBand = `translateX(${(BAND_REST / 0.7) * 100}%) rotate(-24deg)`;

/** Runs the shimmer on the card it's given, by its [data-hue], [data-glow], [data-band], and [data-foil] parts. */
export function usePassportShimmer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = ref.current;
    if (!card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hues = [...card.querySelectorAll<SVGElement>("[data-hue]")];
    const glow = card.querySelector<SVGElement>("[data-glow]");
    const band = card.querySelector<HTMLElement>("[data-band]");
    const foil = [...card.querySelectorAll<HTMLElement>("[data-foil]")];

    // Positions run from -0.5 to 0.5 across the card.
    let targetX = 0, targetY = 0, x = 0, y = 0;
    let bandTarget = BAND_REST, bandX = BAND_REST;
    let over = false, push = 0, energy = 0, held = 0;
    let frame = 0, last = 0, width = card.offsetWidth;

    const draw = (now: number) => {
      const dt = last ? Math.min(now - last, 50) : 16;
      last = now;
      const k = 1 - Math.exp(-dt / (over ? FOLLOW : LEAVE));
      x += (targetX - x) * k;
      y += (targetY - y) * k;
      bandX += (bandTarget - bandX) * k;
      held += ((over ? Math.min(1, (Math.abs(x) + Math.abs(y)) * 2) : 0) - held) * k;
      // Movement brightens it at once, and it lingers after you stop.
      push *= Math.exp(-dt / ENERGY_FADE);
      energy += (push - energy) * (1 - Math.exp(-dt / FOLLOW));

      const level = REST_LEVEL + Math.max(energy, held * HELD_LIFT) * (MOVING_LEVEL - REST_LEVEL);
      hueWeights(REST_PHASE + x * STEPS_X + y * STEPS_Y).forEach((w, i) => {
        if (hues[i]) hues[i].style.opacity = (w * level).toFixed(3);
      });
      if (glow) glow.style.opacity = (RESTING_GLOW + energy * 0.42).toFixed(3);
      if (band) band.style.transform = `translateX(${(bandX * width).toFixed(1)}px) rotate(-24deg)`;
      for (const el of foil) el.style.backgroundPosition = `${(50 + x * 100).toFixed(1)}% ${(50 + y * 100).toFixed(1)}%`;

      const settled = energy < 0.004 && Math.abs(targetX - x) + Math.abs(targetY - y) + Math.abs(bandTarget - bandX) < 0.002
        && (over || held < 0.004);
      frame = settled ? 0 : requestAnimationFrame(draw);
      if (settled) last = 0;
    };
    const start = () => { if (!frame) frame = requestAnimationFrame(draw); };

    let seenX = 0, seenY = 0;
    const move = (e: PointerEvent) => {
      const r = card.getBoundingClientRect();
      width = r.width;
      const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
      const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
      if (over) push = Math.min(1, Math.max(push, (Math.abs(nx - seenX) + Math.abs(ny - seenY)) * 60));
      over = true;
      seenX = targetX = bandTarget = nx;
      seenY = targetY = ny;
      start();
    };
    const leave = () => {
      over = false;
      targetX = targetY = 0;
      bandTarget = BAND_REST;
      start();
    };
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("pointercancel", leave);
    return () => {
      cancelAnimationFrame(frame);
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
      card.removeEventListener("pointercancel", leave);
    };
  }, []);

  return ref;
}
