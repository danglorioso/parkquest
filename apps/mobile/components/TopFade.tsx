import { StyleSheet, useColorScheme } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

// The v3 top fade: a fixed overlay at the very top of Explore, Feed and You,
// above the scrolling content and below the status bar text. Solid background
// for the top 62%, then transparent, so content dissolves before it reaches
// the Dynamic Island. It's the top inset plus 5pt: 64pt on Dynamic Island
// iPhones, as designed, and short enough not to cover headers on older ones.
// Not used on Map or full-screen photos, which run edge to edge.
export function TopFade() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const top = insets.top || initialWindowMetrics?.insets.top || 0;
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
