import { StyleSheet, useColorScheme } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTopInset } from '@/lib/tabBar';

// The v3 top fade: a fixed overlay at the very top of Explore, Feed and You,
// above the scrolling content and below the status bar text. Solid background
// for the top 62%, then transparent, so content dissolves before it reaches
// the Dynamic Island. It's the top inset plus 5pt: 64pt on Dynamic Island
// iPhones, as designed, and short enough not to cover headers on older ones.
// Not used on Map or full-screen photos, which run edge to edge.
export function TopFade({ tabBar = true }: {
  /** False on pages outside the tabs (a person, a collection): iPad shows no
      top tab bar there, so the fade stops at the status bar. */
  tabBar?: boolean;
} = {}) {
  const isDark = useColorScheme() === 'dark';
  // On iPad this reaches down behind Apple's top tab bar too.
  const withBar = useTopInset();
  const insets = useSafeAreaInsets();
  const top = tabBar ? withBar : insets.top;
  const bg = isDark ? '#171511' : '#F2EBDB';
  return (
    <LinearGradient
      pointerEvents="none"
      // Fade to the same color at zero alpha, not "transparent" (black),
      // so the edge doesn't turn grey.
      colors={[bg, bg, `${bg}00`]}
      locations={[0, 0.62, 1]}
      style={[styles.fade, { height: top + 5 }]}
    />
  );
}

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
});
