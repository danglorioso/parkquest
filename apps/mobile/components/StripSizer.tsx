import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Keeps a sideways list of cards one height. A FlatList is only as tall as the
 * tallest card it has drawn, and it drops cards as they scroll away, so the
 * whole row changed height mid-swipe (Dan, Jan 1, 2027). `cards` are all of
 * them without their pictures, laid out unseen to set the height; the list
 * fills it.
 */
export function StripSizer({ cards, children }: { cards: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.strip}>
      <View style={styles.sizer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {cards}
      </View>
      <View style={StyleSheet.absoluteFill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Runs to both edges of a park page section (its 16pt padding).
  strip: { marginHorizontal: -16 },
  sizer: { flexDirection: 'row', opacity: 0, overflow: 'hidden' },
});
