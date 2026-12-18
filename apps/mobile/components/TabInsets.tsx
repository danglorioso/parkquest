import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STATIC, colorStr } from '@/lib/palette';
import { TabInsetsContext, sidebarSpace, usePadSidebar } from '@/lib/tabBar';

/**
 * iPad (v2.1 redesign; Dan, Dec 11: the design's sidebar): wraps one tab's
 * pages so they sit to the right of the floating sidebar
 * (components/PadSidebar.tsx). useContentWidth() is the width that's left.
 * With `fullBleed` the pages keep the whole screen (the map runs under the
 * glass) and read the sidebar's space from useTabInsets() instead.
 * iPhone renders the children as they are.
 */
export function TabInsets({ children, fullBleed = false }: { children: ReactNode; fullBleed?: boolean }) {
  const root = useSafeAreaInsets();
  const sidebar = usePadSidebar();
  const left = root.left + sidebarSpace(sidebar);
  const insets = useMemo(
    () => ({ top: root.top, right: root.right, bottom: root.bottom, left }),
    [root.top, root.right, root.bottom, left],
  );
  if (!sidebar) return <>{children}</>;

  return (
    <View style={{ flex: 1, backgroundColor: colorStr(STATIC.bg) }}>
      {/* Margins, not padding: absolutely positioned children ignore their
          parent's padding. */}
      <View style={{ flex: 1, marginLeft: fullBleed ? 0 : insets.left, marginRight: fullBleed ? 0 : insets.right }}>
        <TabInsetsContext.Provider value={fullBleed ? { ...insets, left: 0, right: 0 } : insets}>
          {children}
        </TabInsetsContext.Provider>
      </View>
    </View>
  );
}
