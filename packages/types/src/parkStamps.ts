/**
 * Full park stamps: a complete one-ink stamp SVG per park (frame, art and
 * lettering, 400x400), uploaded at /admin/parks and stored in `park_stamps`.
 * A park with no upload gets one the server draws in the same style
 * (apps/web/src/lib/drawnStamp.ts), served and cached the same way.
 *
 * The SVG draws everything in `currentColor`, and its root `color` is the
 * park's ink. Clients never inline the file: they load
 * /api/parks/<code>/stamp as an image, and the server sets the ink for the
 * page's theme (stampInk below), so one upload reads on cream paper and on a
 * dark page alike. Knockouts are masks, so the background shows through.
 *
 * Which parks have one comes from GET /api/parks/stamps ({ code: version }),
 * fetched once and cached by each client. Full stamps are v2.1 redesign only:
 * nothing about them touches the `parks` table, so the live app and site
 * never see them.
 */

/** GET /api/parks/stamps. `version` changes when a stamp is re-uploaded. */
export interface StampVersionsResponse {
  stamps: Record<string, string>;
  /** Each stamp's own ink ("#RRGGBB"); stampInk() fits it to a theme. Missing from older cached copies. */
  inks?: Record<string, string>;
}

/** Starts the version of a stamp the server drew, for a park with no uploaded art. */
export const DRAWN_STAMP_PREFIX = 'drawn-';
export const isDrawnStampVersion = (version: string) => version.startsWith(DRAWN_STAMP_PREFIX);

export type StampTheme = 'light' | 'dark';

/**
 * The hardest background of each theme for an ink to stand out on: the
 * darkest light surface (bg #F2EBDB) and the lightest dark one
 * (surfaceAlt #211F1A). An ink that clears these clears every surface.
 */
export const STAMP_SURFACES: Record<StampTheme, string> = { light: '#F2EBDB', dark: '#211F1A' };

/** Contrast each theme's ink must reach on its STAMP_SURFACES background. */
const MIN_CONTRAST: Record<StampTheme, number> = { light: 4.5, dark: 6 };

type RGB = [number, number, number];

export function parseHexColor(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function toHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: string, b: string): number {
  const ca = parseHexColor(a), cb = parseHexColor(b);
  if (!ca || !cb) return 1;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rr ? ((gg - bb) / d + (gg < bb ? 6 : 0)) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/**
 * The ink to print a stamp in on a theme. Light keeps the stamp's own color,
 * only darkened if it's too pale for cream paper. Dark keeps the hue but
 * lifts it to a light, softer tint, like the drawn stamps' dark inks
 * (#2D4F66 → #8FBEDE), and goes lighter until it stands out.
 */
export function stampInk(ink: string, theme: StampTheme): string {
  const rgb = parseHexColor(ink) ?? [58, 58, 58];
  const surface = STAMP_SURFACES[theme];
  const target = MIN_CONTRAST[theme];
  const [h, s0, l0] = rgbToHsl(rgb);
  if (theme === 'light') {
    let l = l0;
    let out = toHex(rgb);
    while (contrastRatio(out, surface) < target && l > 0.05) { l -= 0.02; out = toHex(hslToRgb(h, s0, l)); }
    return out;
  }
  // Grays stay gray; colors get enough saturation to still read as their hue.
  const s = s0 < 0.08 ? s0 : Math.min(0.6, Math.max(0.3, s0 * 1.25));
  let l = 0.68;
  let out = toHex(hslToRgb(h, s, l));
  while (contrastRatio(out, surface) < target && l < 0.95) { l += 0.02; out = toHex(hslToRgb(h, s, l)); }
  return out;
}

/** PNG widths the stamp route renders, so phones share a few cached sizes. */
const PNG_WIDTHS = [128, 256, 512, 1024];

export function stampPngWidth(px: number): number {
  return PNG_WIDTHS.find((w) => w >= px) ?? PNG_WIDTHS[PNG_WIDTHS.length - 1];
}

/**
 * Path (no origin) of a park's stamp image. `ink` (e.g. gold foil) wins over
 * `theme`. `width` is in device pixels and only matters for PNG. `blur` asks
 * for a stamp you haven't earned yet: a soft smudge of its shape, always a
 * PNG, so the art itself only reaches you once you've been.
 */
export function stampImagePath(
  parkCode: string,
  version: string,
  opts: { theme?: StampTheme; ink?: string; format?: 'svg' | 'png'; width?: number; blur?: boolean } = {},
): string {
  const q = new URLSearchParams({ v: version });
  const ink = opts.ink ? parseHexColor(opts.ink) : null;
  if (ink) q.set('ink', toHex(ink).slice(1));
  else q.set('t', opts.theme ?? 'light');
  if (opts.format === 'png' || opts.blur) { q.set('f', 'png'); q.set('w', String(stampPngWidth(opts.width ?? 512))); }
  if (opts.blur) q.set('blur', '1');
  return `/api/parks/${encodeURIComponent(parkCode)}/stamp?${q.toString()}`;
}

/**
 * Stamp files whose name isn't the park_code: Sequoia and Kings Canyon share
 * NPS code SEKI, but ParkQuest has a row for each.
 */
export const STAMP_FILE_ALIASES: Record<string, string> = {
  'seki-sequoia': 'sequ',
  'seki-kings-canyon': 'king',
};

/** The park a stamp file is for: its name (acad.svg), then the SVG's data-park-code. */
export function stampFileParkCode(fileName: string, dataParkCode: string | null, knownCodes: Set<string>): string | null {
  const candidates = [fileName.replace(/\.svg$/i, ''), dataParkCode ?? '']
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean)
    .map((c) => STAMP_FILE_ALIASES[c] ?? c);
  return candidates.find((c) => knownCodes.has(c)) ?? null;
}

/** Sets a stamp SVG's ink: the root `color` attribute, which all its currentColor reads. */
export function recolorStampSvg(svg: string, color: string): string {
  const hex = parseHexColor(color);
  if (!hex) return svg;
  const c = toHex(hex);
  return svg.replace(/<svg\b([^>]*?)>/, (tag, attrs: string) =>
    /\scolor\s*=\s*["'][^"']*["']/.test(attrs)
      ? tag.replace(/(\scolor\s*=\s*)["'][^"']*["']/, `$1"${c}"`)
      : `<svg color="${c}"${attrs}>`,
  );
}

/** The root `color` of a stamp SVG (its default ink), if it has one. */
export function stampSvgInk(svg: string): string | null {
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
  const m = /\scolor\s*=\s*["'](#[0-9a-fA-F]{3,6})["']/.exec(root);
  const rgb = m ? parseHexColor(m[1]) : null;
  return rgb ? toHex(rgb) : null;
}

/**
 * Ink specks that fly off a stamp when you tap it in the stamp pop-up (v2.1
 * redesign). Positions are shares of the stamp's size, measured from its
 * center: each speck starts at the stamp's rim (x, y) and travels by
 * (dx, dy). They're drawn behind the stamp (Dan, Dec 23), like ink
 * spattering out from under it, so they start at the rim rather than inside
 * the art, and travel far enough to clear the corners of a square stamp.
 * `seed` picks the pattern, so web and the app match, and a new seed per tap
 * gives a new splash.
 */
export function stampSpecks(seed: string, count = 12): { x: number; y: number; dx: number; dy: number; size: number; delay: number }[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + rand() * 0.7) / count) * Math.PI * 2;
    const r0 = 0.44 + rand() * 0.06;
    const travel = 0.2 + rand() * 0.14;
    return {
      x: Math.cos(angle) * r0, y: Math.sin(angle) * r0,
      dx: Math.cos(angle) * travel, dy: Math.sin(angle) * travel,
      size: 0.02 + rand() * 0.028,
      delay: Math.round(rand() * 70),
    };
  });
}
