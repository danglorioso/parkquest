import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Animated, ScrollView, StyleSheet, TouchableOpacity, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { LineIcon } from '@/components/LineIcon';
import { STATIC as C } from '@/lib/palette';

// A round arrow over the bottom edge of a scroll view while its last line is
// still out of view (Dan, Dec 25), so a sheet that has to scroll reads as one.
// Used by the SHEET.fit screens (What's New, the location prompt), which only
// scroll with a larger text size.

export const MORE_BELOW_ARROW = 40;

/** Tracks whether `scrollRef`'s content runs past its bottom edge. Spread `scrollProps` on the ScrollView. */
export function useMoreBelow(scrollRef: RefObject<ScrollView | null>) {
  const [moreBelow, setMoreBelow] = useState(false);
  const m = useRef({ y: 0, viewport: 0, content: 0 });
  const check = () => {
    const { y, viewport, content } = m.current;
    const more = viewport > 0 && content - (y + viewport) > 4;
    setMoreBelow(prev => (prev === more ? prev : more));
  };
  return {
    moreBelow,
    /** Scrolls down about a screenful. */
    scrollDown: () => {
      const { y, viewport } = m.current;
      scrollRef.current?.scrollTo({ y: y + Math.max(80, viewport - 60), animated: true });
    },
    scrollProps: {
      scrollEventThrottle: 32,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { m.current.y = e.nativeEvent.contentOffset.y; check(); },
      onLayout: (e: LayoutChangeEvent) => { m.current.viewport = e.nativeEvent.layout.height; check(); },
      onContentSizeChange: (_w: number, h: number) => { m.current.content = h; check(); },
    },
  };
}

/**
 * The arrow, centered and floating just above the top of its parent. Put it
 * first inside the view that comes right after the ScrollView (the footer),
 * so it sits over the ScrollView's bottom edge. Always mounted; fades in and
 * out.
 */
export function MoreBelowArrow({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [visible, opacity]);
  return (
    <Animated.View
      style={[styles.wrap, { opacity }]}
      pointerEvents={visible ? 'box-none' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Show more" hitSlop={8}>
        {/* Dynamic colors on a plain view, not the animated one. */}
        <View style={styles.arrow}>
          <View style={{ transform: [{ rotate: '-90deg' }] }}>
            <LineIcon name="chevLeft" size={20} strokeWidth={2.2} color={C.ink} />
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: -(MORE_BELOW_ARROW + 4), left: 0, right: 0, alignItems: 'center' },
  arrow: {
    width: MORE_BELOW_ARROW, height: MORE_BELOW_ARROW, borderRadius: MORE_BELOW_ARROW / 2,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.hairline,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
});
