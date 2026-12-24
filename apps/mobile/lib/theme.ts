// The v2.1 redesign's theme, built from the shared tokens in
// packages/types/src/tokens.ts. Change values there, not here.
// Nothing uses this yet: today's screens use lib/palette.
import type { ColorValue, TextStyle } from 'react-native';
import {
  designTokens,
  type ColorMode,
  type ColorTokenName,
  type PaletteName,
  type TextTokenName,
} from '@parkquest/types';
import { dyn } from './palette';

function mapValues<K extends string, V, R>(source: Record<K, V>, fn: (value: V) => R) {
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, fn(value as V)])
  ) as Record<K, R>;
}

type ModeColor = Record<ColorMode, string>;
type TextToken = { size: number; weight: number; tracking: number; lineHeight?: number };

const colorTokens: Record<ColorTokenName, ModeColor> = designTokens.color;
const paletteTokens: Record<PaletteName, ModeColor> = designTokens.palette;
const paletteTextTokens: Record<PaletteName, ModeColor> = designTokens.paletteText;
const textTokens: Record<TextTokenName, TextToken> = designTokens.text;

const stringsFor = (mode: ColorMode) => ({
  color: mapValues(colorTokens, (c) => c[mode]),
  primary: mapValues(paletteTokens, (c) => c[mode]),
  primaryText: mapValues(paletteTextTokens, (c) => c[mode]),
});

export const theme = {
  // These switch with light and dark mode on their own (iOS only; Android stays
  // light, like lib/palette). Don't use them in Reanimated or Animated styles,
  // where they crash, or add alpha to them. Use `themeStrings` for that.
  color: mapValues(colorTokens, (c): ColorValue => dyn(c.light, c.dark)),
  // `primary` is for fills. `primaryText` is for text, links and icons.
  primary: mapValues(paletteTokens, (c): ColorValue => dyn(c.light, c.dark)),
  primaryText: mapValues(paletteTextTokens, (c): ColorValue => dyn(c.light, c.dark)),

  // No fontFamily, so iOS uses SF Pro. `textTransform: 'none'` is the
  // sentence-case label rule.
  text: mapValues(
    textTokens,
    (t): TextStyle => ({
      fontSize: t.size,
      fontWeight: String(t.weight) as TextStyle['fontWeight'],
      letterSpacing: t.tracking,
      textTransform: 'none',
      ...(t.lineHeight === undefined ? null : { lineHeight: t.lineHeight }),
    })
  ),

  gradient: designTokens.gradient,
  radius: designTokens.radius,
  space: designTokens.space,
  stampWatermark: designTokens.stampWatermark,
} as const;

// Plain color strings for one mode, for Reanimated, gradients and SVG. They
// don't switch on their own, so pick the mode when rendering.
export const themeStrings: Record<ColorMode, ReturnType<typeof stringsFor>> = {
  light: stringsFor('light'),
  dark: stringsFor('dark'),
};
