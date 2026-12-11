import { createContext, useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

// iPad (v3 redesign; Dan, Dec 10: Apple's sidebar): at regular width iPadOS
// draws the tab bar as a floating pill at the TOP, with a button that turns it
// into Apple's sidebar (shown by default in landscape). Narrow windows (Split
// View, small Stage Manager windows) get the bottom bar, like iPhone. 600pt is
// about where iPadOS switches.
const TOP_BAR_MIN_WIDTH = 600;
// From the bottom of the status bar to just under the pill, with a small gap
// (measured on iPadOS 26). UIKit's own inset is 72, which looked too loose.
export const TOP_TAB_BAR = 58;

/** True when the tab bar is the iPad top pill rather than the bottom bar. */
export function useTabBarOnTop() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'ios' && Platform.isPad && width >= TOP_BAR_MIN_WIDTH;
}

/**
 * UIKit's safe area for the current tab's pages on iPad, which knows whether
 * the top pill or the sidebar is showing. `components/TabInsets.tsx` provides
 * it; null on iPhone and outside the tabs.
 */
export const TabInsetsContext = createContext<EdgeInsets | null>(null);

export function useTabInsets() {
  return useContext(TabInsetsContext);
}

/**
 * Where a tab page's content starts: under the status bar, and on iPad under
 * the top tab bar too. Use it in place of insets.top on tab pages.
 */
export function useTopInset() {
  const insets = useSafeAreaInsets();
  const onTop = useTabBarOnTop();
  const tab = useTabInsets();
  const statusBar = insets.top || initialWindowMetrics?.insets.top || 0;
  // iPad: UIKit's inset is the status bar alone while the sidebar is open,
  // and the pill's 72pt under it otherwise; keep our tighter gap there.
  if (tab) return Math.min(tab.top, statusBar + TOP_TAB_BAR);
  return statusBar + (onTop ? TOP_TAB_BAR : 0);
}

/**
 * The width a tab page has to lay out in: the window, minus Apple's sidebar
 * on iPad when it sits beside the page (landscape). Use it in place of
 * useWindowDimensions().width for sizes on tab pages.
 */
export function useContentWidth() {
  const { width } = useWindowDimensions();
  const tab = useTabInsets();
  return tab ? width - tab.left - tab.right : width;
}

/**
 * Space the tab bar takes up above the bottom edge of the screen.
 * Scrollable screens under the tabs use this as their bottom content padding
 * so the last items can scroll clear of the bar.
 */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom - 8, 12) + 72;
}

// Where iOS 26 draws the tab bar's Search circle on iPhone: 62pt, 21pt in
// from the right and bottom edges (measured on an iPhone with a home
// indicator).
export const SEARCH_CIRCLE = 62;
export const BAR_EDGE = 21;

/** Distance from the bottom of the screen to the bottom of the Search circle. */
export function useSearchCircleBottom() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom - 13, 8);
}

// The orange Log a visit button floats above the Search circle, centered on
// it with a 12pt gap.
export const LOG_BUTTON_SIZE = 52;
export const LOG_BUTTON_RIGHT = BAR_EDGE + (SEARCH_CIRCLE - LOG_BUTTON_SIZE) / 2;

/** Distance from the bottom of the screen to the bottom of the + button. */
export function useLogButtonBottom() {
  const insets = useSafeAreaInsets();
  const searchBottom = useSearchCircleBottom();
  // With the bar at the top there's no Search circle to sit above.
  if (useTabBarOnTop()) return Math.max(insets.bottom, 12) + 12;
  return searchBottom + SEARCH_CIRCLE + 12;
}

/** The map emits this (true or false) as its park sheet opens and closes on iPhone. */
export const PARK_SHEET_EVENT = 'pq-map-park-sheet';
/** Emit to bring a shrunk tab bar back to full size (see the tab layout). */
export const EXPAND_TAB_BAR = 'pq-expand-tab-bar';

