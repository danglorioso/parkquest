import { forwardRef } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type View as RNView, type ViewStyle } from 'react-native';
import { GlassView, liquidGlassAvailable } from '@/lib/glass';
import { dyn } from '@/lib/palette';

const glass = liquidGlassAvailable && GlassView != null;

// A Liquid Glass button, built the way Apple's are (Dan, Dec 4: buttons
// didn't feel like real Liquid Glass): the icon or label sits INSIDE an
// interactive glass view, so a touch lights up and flexes the glass itself,
// and the press never fades the button out (any ancestor below full opacity
// turns the glass material off). The earlier pattern, a glass background
// beside the content inside a TouchableOpacity, did both wrong.
//
// `style` is the button's own style as before: position, margins and flex go
// on the touch target; size, shape, padding and content layout go on the
// glass. Borders and fills are dropped when real glass is available (it draws
// its own edge) and kept for the flat fallback (Expo Go, older iOS).

const OUTER = new Set([
  'position', 'top', 'left', 'right', 'bottom', 'start', 'end', 'zIndex', 'elevation',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'marginStart', 'marginEnd', 'alignSelf', 'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'transform',
  'opacity', 'display',
]);
const GLASS_DROPS = new Set(['borderWidth', 'borderColor', 'backgroundColor', 'overflow', 'shadowColor', 'shadowOpacity', 'shadowRadius', 'shadowOffset']);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** Clear glass, for buttons over photos (see GlassIconBg). */
  onMedia?: boolean;
  /** Corner radius; the style's borderRadius, else a full circle or pill. */
  radius?: number;
  tintColor?: string;
  /** The flat fallback's fill when Liquid Glass isn't available. */
  fallbackColor?: string;
  interactive?: boolean;
  /**
   * Round icon buttons are all one size, ROUND_SIZE (Dan, Dec 4: match the
   * bell, about Apple's standard). Pass false to keep this one's own size.
   */
  standard?: boolean;
};

/** The size of every round icon button (Apple's standard 44pt). */
export const ROUND_SIZE = 44;

export const GlassButton = forwardRef<RNView, Props>(function GlassButton(
  { style, children, onMedia = false, radius, tintColor, fallbackColor, interactive = true, standard = true, accessibilityRole, ...rest },
  ref,
) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER.has(k) ? outer : inner)[k] = v;
  // A round icon button (square, fully rounded, 28-48pt) gets the standard
  // size. Small badges on photos and the bigger 52pt bars keep theirs.
  const w = inner.width, h = inner.height, br = radius ?? inner.borderRadius;
  if (standard && typeof w === 'number' && w === h && w >= 28 && w <= 48
    && (br == null || (typeof br === 'number' && br >= w / 2 - 1))) {
    inner.width = ROUND_SIZE;
    inner.height = ROUND_SIZE;
    inner.borderRadius = ROUND_SIZE / 2;
    if (radius != null) radius = ROUND_SIZE / 2;
  }
  // A button that grows (flex) fills its touch target with the glass too.
  const fills = outer.flex != null || outer.flexGrow != null || outer.alignSelf === 'stretch';
  const r = radius ?? (typeof inner.borderRadius === 'number' ? inner.borderRadius : 999);

  if (!glass || !GlassView) {
    return (
      <Pressable
        ref={ref}
        accessibilityRole={accessibilityRole ?? 'button'}
        {...rest}
        style={({ pressed }) => [outer as ViewStyle, pressed && { opacity: 0.7 }]}
      >
        <View style={[
          { borderRadius: r, overflow: 'hidden', backgroundColor: fallbackColor ?? tintColor ?? FALLBACK },
          fills && { flex: 1 },
          inner as ViewStyle,
        ]}>
          {children}
        </View>
      </Pressable>
    );
  }

  const glassStyle: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inner)) if (!GLASS_DROPS.has(k)) glassStyle[k] = v;
  return (
    <Pressable ref={ref} accessibilityRole={accessibilityRole ?? 'button'} {...rest} style={outer as ViewStyle}>
      <GlassView
        style={[fills && { flex: 1 }, glassStyle, { borderRadius: r }]}
        glassEffectStyle={onMedia ? 'clear' : 'regular'}
        tintColor={tintColor}
        isInteractive={interactive}
      >
        {children}
      </GlassView>
    </Pressable>
  );
});

const FALLBACK = dyn('rgba(255,251,241,0.55)', 'rgba(32,29,23,0.55)') as unknown as string;
