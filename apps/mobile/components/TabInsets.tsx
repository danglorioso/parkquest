import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaListener, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { STATIC, colorStr } from '@/lib/palette';
import { TOP_TAB_BAR, TabInsetsContext, useTabBarOnTop } from '@/lib/tabBar';

const IS_PAD = Platform.OS === 'ios' && Platform.isPad;

const same = (a: EdgeInsets, b: EdgeInsets) =>
  a.top === b.top && a.left === b.left && a.right === b.right && a.bottom === b.bottom;

/**
 * iPad (v3 redesign; Dan, Dec 10: Apple's sidebar): wraps one tab's pages so
 * they follow UIKit's own safe area for the tab, which the app-wide insets
 * don't include. In landscape Apple's sidebar floats over the left of the tab
 * (UIKit's "overlap" layout), so the pages sit to its right; useTopInset()
 * drops the top pill's space while the sidebar is open; useContentWidth() is
 * the width that's left. iPhone renders the children as they are.
 */
export function TabInsets({ children }: { children: ReactNode }) {
  const root = useSafeAreaInsets();
  const onTop = useTabBarOnTop();
  const [measured, setMeasured] = useState<EdgeInsets | null>(null);
  if (!IS_PAD) return <>{children}</>;

  // Until UIKit reports, guess the pill without the sidebar.
  const insets = measured ?? { ...root, top: root.top + (onTop ? TOP_TAB_BAR : 0) };
  return (
    <SafeAreaListener
      style={{ backgroundColor: colorStr(STATIC.bg) }}
      onChange={({ insets: next }) => {
        // A tab that's off screen reports zeros: keep its last real insets.
        if (next.top <= 0) return;
        setMeasured(prev => (prev && same(prev, next) ? prev : next));
      }}
    >
      {/* Margins, not padding: absolutely positioned children ignore their
          parent's padding. */}
      <View style={{ flex: 1, marginLeft: insets.left, marginRight: insets.right }}>
        <TabInsetsContext.Provider value={insets}>{children}</TabInsetsContext.Provider>
      </View>
    </SafeAreaListener>
  );
}
