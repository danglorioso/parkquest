// Design tokens for the v2.1 redesign: the one source for web and iOS.
//
// - Web: CSS variables are generated from this file. After any edit, run
//   `node apps/web/scripts/generate-design-tokens.mjs`.
// - iOS: apps/mobile/lib/theme.ts builds its theme from this file.
//
// Node runs this file directly to generate the CSS, so keep it free of imports
// and of TypeScript that needs compiling (enums, namespaces).
//
// Values come from §4 of docs/design/parkquest-redesign-sync-spec.md and the
// Claude Design prototypes. If both prototypes agree on a different value, use
// theirs. If they disagree with each other, use §4.

export type ColorMode = 'light' | 'dark';

interface ModeColor {
  light: string;
  dark: string;
}

interface TextToken {
  size: number;
  weight: 400 | 600 | 700 | 800;
  /** Letter-spacing in px. */
  tracking: number;
  /** Left out where the prototypes use the font's normal line height. */
  lineHeight?: number;
}

/**
 * The label rule: sentence case, with no letter-spacing. Text tokens have no
 * text-transform, and this type only allows a tracking of 0. The passport card
 * is the exception: it keeps its document-style caps in its own styles.
 */
interface LabelToken extends TextToken {
  tracking: 0;
}

interface GradientToken {
  /** CSS angle in degrees. */
  angle: number;
  /** Colors with their positions, from 0 to 1. */
  stops: readonly (readonly [color: string, position: number])[];
}

const color = {
  /** Web only: the canvas behind the window. */
  page: { light: '#E7E0CE', dark: '#0B0A08' },
  bg: { light: '#F2EBDB', dark: '#12110E' },
  surface: { light: '#FFFBF1', dark: '#1D1B17' },
  surfaceAlt: { light: '#F7F0DE', dark: '#211F1A' },
  segmentTrack: { light: '#E9E1CD', dark: '#2A2721' },
  /** Web only. */
  sidebar: { light: '#ECE4D1', dark: '#171612' },
  line: { light: 'rgba(27,26,22,0.11)', dark: 'rgba(255,251,241,0.10)' },

  ink: { light: '#1B1A16', dark: '#F2EBDB' },
  inkSoft: { light: '#3C3A33', dark: '#C9C1AF' },
  inkMute: { light: '#7A746A', dark: '#8E8676' },
  /** Text and icons on primary or accent fills. */
  onPrimary: { light: '#FFFBF1', dark: '#FFFBF1' },

  accent: { light: '#C56B3D', dark: '#D9733F' },
  gold: { light: '#C48A20', dark: '#E0A44A' },
  /** Report, Block and other destructive actions. */
  danger: { light: '#E5484D', dark: '#E5484D' },

  // Status colors don't change with the palette.
  visited: { light: '#2F7A4A', dark: '#5DB582' },
  visitedTint: { light: 'rgba(47,122,74,0.12)', dark: 'rgba(93,181,130,0.14)' },
  bucket: { light: '#D89A3A', dark: '#D89A3A' },
  notYet: { light: '#A8A29A', dark: '#A8A29A' },

  tierBronze: { light: '#B27339', dark: '#B27339' },
  tierSilver: { light: '#A8A39B', dark: '#A8A39B' },
  tierGold: { light: '#D4A93F', dark: '#D4A93F' },
  tierPlatinum: { light: '#6E97A3', dark: '#6E97A3' },
  tierLegendary: { light: '#8B5DBF', dark: '#8B5DBF' },

  // Glass fill, top to bottom. iOS uses the real material (expo-glass-effect).
  glassTop: { light: 'rgba(255,251,241,0.72)', dark: 'rgba(255,255,255,0.14)' },
  glassBottom: { light: 'rgba(255,251,241,0.72)', dark: 'rgba(255,255,255,0.05)' },
  glassHighlight: { light: 'rgba(255,255,255,0.90)', dark: 'rgba(255,255,255,0.22)' },
} as const satisfies Record<string, ModeColor>;

/**
 * FILLS: the primary color behind buttons and other filled shapes. For colored
 * text, links and icons on a background, use `paletteText`: the dark fills fall
 * below 4.5:1 there.
 *
 * The light values come from the iPhone design and are used on both platforms.
 * Dark Forest and Glacier are slightly darker than the design (both owner
 * decisions, Nov 28). White and `onPrimary` text pass AA (4.5:1) on all eight.
 */
const palette = {
  forest: { light: '#2F6B4D', dark: '#3B815D' },
  canyon: { light: '#8C4325', dark: '#B4592F' },
  glacier: { light: '#2D5F80', dark: '#3D7AA2' },
  dusk: { light: '#4A3C7A', dark: '#6A5AA8' },
} as const satisfies Record<string, ModeColor>;

/**
 * TEXT: the primary color for text, links and icons on `bg` or `surface`. Don't
 * put white or `onPrimary` text on the dark values: they're too light.
 *
 * Light mode uses the fill color. In dark mode, Forest is the iPhone design's
 * link color, and the others keep their palette's hue at about the same
 * contrast (8.3:1 or higher on `bg` and `surface`).
 */
const paletteText = {
  forest: { light: palette.forest.light, dark: '#7CC49A' },
  canyon: { light: palette.canyon.light, dark: '#DDAA92' },
  glacier: { light: palette.glacier.light, dark: '#94BAD2' },
  dusk: { light: palette.dusk.light, dark: '#B8AFDB' },
} as const satisfies Record<keyof typeof palette, ModeColor>;

const gradient = {
  passport: {
    angle: 155,
    stops: [['#2B5444', 0], ['#1F3D2E', 0.42], ['#0F1D16', 1]],
  },
  passportFoil: {
    angle: 115,
    stops: [
      ['#D89A3A', 0], ['#F6DDA8', 0.1], ['#A6DCC0', 0.22],
      ['#86BFD3', 0.34], ['#C1ABE8', 0.46], ['#F2AE9E', 0.58],
      ['#D89A3A', 0.7], ['#F6DDA8', 0.82], ['#A6DCC0', 1],
    ],
  },
} as const satisfies Record<string, GradientToken>;

const text = {
  display: { size: 40, lineHeight: 44, weight: 800, tracking: -1.2 },
  title: { size: 34, lineHeight: 38, weight: 800, tracking: -1 },
  heading: { size: 26, weight: 800, tracking: -0.6 },
  /** Section headers such as "Picked for you". */
  section: { size: 20, weight: 800, tracking: -0.5 },
  button: { size: 16, weight: 700, tracking: 0 },
  body: { size: 15, lineHeight: 21, weight: 400, tracking: 0 },
  bodySmall: { size: 14, lineHeight: 20, weight: 400, tracking: 0 },
  caption: { size: 13, lineHeight: 18, weight: 400, tracking: 0 },
  /** The owner's exact tab bar size, the one small label with tracking. */
  tabLabel: { size: 10, weight: 600, tracking: -0.25 },
} as const satisfies Record<string, TextToken>;

const label = {
  /** Above page titles, in inkMute: "Thursday, Nov 26". */
  eyebrow: { size: 15, weight: 600, tracking: 0 },
  cardTitle: { size: 17, weight: 800, tracking: 0 },
  /** Form groups, stats and other meta labels. */
  label: { size: 13, weight: 600, tracking: 0 },
} as const satisfies Record<string, LabelToken>;

export const designTokens = {
  color,
  palette,
  paletteText,
  gradient,
  text: { ...text, ...label },
  font: {
    /** Web only. iOS uses SF Pro, the system font, by default. */
    sans: '-apple-system, "SF Pro Text", system-ui, sans-serif',
  },
  radius: { chip: 100, inputSmall: 10, input: 12, cardSmall: 16, card: 18, cardLarge: 20, hero: 24 },
  /** `gutter` is the single left margin that content and row snap points share. */
  space: { xxs: 4, xs: 6, sm: 8, md: 10, lg: 12, xl: 14, xxl: 16, gutter: 20, section: 28 },
  glass: { blur: 22, saturate: 1.7, highlightWidth: 0.5 },
  stampWatermark: {
    opacity: { light: 0.12, dark: 0.18 },
    /** Degrees. */
    rotate: -14,
    size: { web: 190, mobile: 160 },
  },
} as const;

export type ColorTokenName = keyof typeof designTokens.color;
export type PaletteName = keyof typeof designTokens.palette;
export type TextTokenName = keyof typeof designTokens.text;
