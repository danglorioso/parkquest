import type { BadgeColorFamily, BadgeDesign, BadgeLevel } from './index';

// The v2.1 redesign's badge patch, the part both the app and the web draw from
// (their BadgePatch components only render it): a round embroidered patch
// with a line icon.
// - A twisted merrow-stitch edge (96 slanted satin stitches in two thread
//   tones) over a band in the badge's darker shade, then a chain-stitch ring.
// - No tier names. Difficulty only shows in the finish: level 2 adds a ring of
//   running-stitch dots, and an earned level 3 badge gets a holographic foil rim.
// - Color follows the series (color_family). Locked badges are plain, with a
//   muted icon.
// Badges without the design fields yet fall back to a level from their tier.

/** The old admin-set two-color field on badges. Patches use color_family instead. */
export type BadgeColorPair = { fill: string; light: string };

export const BADGE_FAMILIES: Record<BadgeColorFamily, [string, string]> = {
  forest: ['#4E9A6B', '#1F4D33'],
  canyon: ['#D27A4A', '#7A3418'],
  glacier: ['#5E9CC4', '#22496A'],
  gold: ['#E2B24E', '#93621A'],
  ember: ['#E6804A', '#9C3A1E'],
  legend: ['#8F72C9', '#3B2A6B'],
};

export const BADGE_FOIL = ['#D89A3A', '#F6DDA8', '#A6DCC0', '#86BFD3', '#C1ABE8', '#F2AE9E', '#D89A3A'];

export function badgeFamily(design?: BadgeDesign | null): BadgeColorFamily {
  return design?.color_family && BADGE_FAMILIES[design.color_family] ? design.color_family : 'forest';
}

export function badgeLevel(tier: string, design?: BadgeDesign | null): BadgeLevel {
  if (design?.level === 1 || design?.level === 2 || design?.level === 3) return design.level;
  if (tier === 'legendary') return 3;
  if (tier === 'gold' || tier === 'platinum') return 2;
  return 1;
}

/** The family's main color: progress bars and the lightbox glow. */
export function badgeColor(design?: BadgeDesign | null): string {
  return BADGE_FAMILIES[badgeFamily(design)][0];
}

// Stitch geometry in the patch's 100-unit box, shared by every patch. k
// shrinks it to make room for the foil rim.
export function badgeStitches(k: number) {
  const P = (r: number, a: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  const f = (v: number) => v.toFixed(2);
  let merrowA = '';
  let merrowB = '';
  const N = 96, rI = 41.5 * k, rO = 48 * k;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const [x1, y1] = P(rI, a);
    const [x2, y2] = P(rO, a + 0.075);
    const seg = `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
    if (i % 2) merrowB += seg; else merrowA += seg;
  }
  // Chain stitch: small loops along a ring, each turned along the ring.
  let chain = '';
  const CN = 44, rc = 37.2 * k, rx = 2.3 * k, ry = 0.95 * k;
  for (let i = 0; i < CN; i++) {
    const a = (i / CN) * Math.PI * 2;
    const [x, y] = P(rc, a);
    const rot = a + Math.PI / 2;
    const dx = rx * Math.cos(rot), dy = rx * Math.sin(rot);
    const deg = f((rot * 180) / Math.PI);
    chain += `M${f(x + dx)} ${f(y + dy)}A${f(rx)} ${f(ry)} ${deg} 0 1 ${f(x - dx)} ${f(y - dy)}A${f(rx)} ${f(ry)} ${deg} 0 1 ${f(x + dx)} ${f(y + dy)}`;
  }
  // Running stitch for level 2 and up: tiny dots.
  let dots = '';
  const DN = 60, rd = 33.4 * k, r = 0.55;
  for (let i = 0; i < DN; i++) {
    const a = (i / DN) * Math.PI * 2;
    const [x, y] = P(rd, a);
    dots += `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  return { merrowA, merrowB, chain, dots, rI, rO };
}

/** The stitch paths for a plain patch, and one shrunk to fit the foil rim. */
export const BADGE_STITCHES = { plain: badgeStitches(1), foiled: badgeStitches(0.93) };

