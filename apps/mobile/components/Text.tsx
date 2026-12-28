import type { Ref } from 'react';
import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

// The app's Text: React Native's, with a ceiling on how far iOS's text size
// setting can grow it (Dan, Dec 26, 2026: App Store "Larger Text").
//
// Every Text grows with the system text size, up to MAX_PT points. Body and
// caption text (12 to 17pt) still reaches well past 200% before it gets
// there; headlines grow less, the way iOS's own large titles do, instead of
// growing 2-3x into words split across lines ("Out ther / e"). Text already
// bigger than MAX_PT keeps its own size.
//
// Only a Text whose own style sets fontSize gets a ceiling. A nested Text
// without one inherits its parent's size and ceiling. An explicit
// maxFontSizeMultiplier (header chrome, RowButton) wins.
export const MAX_PT = 44;

export type AppTextProps = TextProps & { ref?: Ref<RNText> };

export function Text(props: AppTextProps) {
  if (props.maxFontSizeMultiplier !== undefined || props.allowFontScaling === false) return <RNText {...props} />;
  const size = StyleSheet.flatten(props.style)?.fontSize;
  if (typeof size !== 'number' || size <= 0) return <RNText {...props} />;
  return <RNText {...props} maxFontSizeMultiplier={Math.max(1, MAX_PT / size)} />;
}

/** The ref type for a Text. */
export type TextRef = RNText;
