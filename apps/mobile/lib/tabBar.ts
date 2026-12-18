import { createContext, useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

const IS_PAD = Platform.OS === 'ios' && Platform.isPad;

// iPad (v2.1 redesign; Dan, Dec 11: the design's sidebar, not Apple's): the tab
// bar is replaced by a floating Liquid Glass sidebar on the left
// (components/PadSidebar.tsx), 272pt wide and 12pt in from the edges, with
// search, Log a visit, the tabs, Your passport and you. Narrow windows (Split
// View, Slide Over, small Stage Manager windows) get the same sidebar as an
// icon rail. The design drew it 244pt on an 11" iPad; Dan, Dec 11: a bit
// wider.
export const SIDEBAR_W = 272;
export const RAIL_W = 64;
export const SIDEBAR_INSET = 12;
// The sidebar's logo row: the column's top padding and the row's height
// (components/PadSidebar.tsx), so a page's first line can sit level with it.
export const SIDEBAR_HEADER_TOP = 14;
export const SIDEBAR_HEADER_H = 40;
/** From the top safe inset to the middle of the sidebar's logo row. */
export const SIDEBAR_HEADER_MID = SIDEBAR_INSET + SIDEBAR_HEADER_TOP + SIDEBAR_HEADER_H / 2;
// Below this the sidebar is a rail (parkquest-design-details.md: "at ≥700pt").
const SIDEBAR_MIN_WIDTH = 700;

export type PadSidebar = 'full' | 'rail';

/** On iPad, whether the sidebar is full or a rail at the current width; null on iPhone. */
export function usePadSidebar(): PadSidebar | null {
  const { width } = useWindowDimensions();
  if (!IS_PAD) return null;
  return width >= SIDEBAR_MIN_WIDTH ? 'full' : 'rail';
}

/** Width the sidebar takes from the left of the screen, inset included (0 on iPhone). */
export function sidebarSpace(sidebar: PadSidebar | null) {
  if (!sidebar) return 0;
  return SIDEBAR_INSET + (sidebar === 'full' ? SIDEBAR_W : RAIL_W);
}

/**
 * The tab pages' insets on iPad, with the sidebar's space on the left.
 * `components/TabInsets.tsx` provides it; null on iPhone and outside the tabs.
 */
export const TabInsetsContext = createContext<EdgeInsets | null>(null);

export function useTabInsets() {
  return useContext(TabInsetsContext);
}

/**
 * Where a tab page's content starts: under the status bar. Use it in place
 * of insets.top on tab pages.
 */
export function useTopInset() {
  const insets = useSafeAreaInsets();
  return insets.top || initialWindowMetrics?.insets.top || 0;
}

/**
 * The width a tab page has to lay out in: the window, minus the sidebar on
 * iPad. Use it in place of useWindowDimensions().width for sizes on tab pages.
 */
export function useContentWidth() {
  const { width } = useWindowDimensions();
  const tab = useTabInsets();
  const column = useContext(ColumnWidthContext);
  if (column != null) return column;
  return tab ? width - tab.left - tab.right : width;
}

/**
 * A narrower column inside a tab page: useContentWidth() returns this width
 * for everything under it (Explore's main column beside its iPad rail).
 */
export const ColumnWidthContext = createContext<number | null>(null);

// Map (v2.1 redesign, iPad): the park sheet is a column on the left when the
// map has room for it beside the column (440pt + 16pt inset, and at least
// about 280pt of map, so a 13" iPad in portrait keeps it beside the 272pt
// sidebar); otherwise it's the iPhone half sheet.
const SIDE_PANEL_MIN_WIDTH = 740;

/** True when the map's park sheet is the iPad side column. */
export function useMapSidePanel() {
  const { width } = useWindowDimensions();
  const sidebar = usePadSidebar();
  return !!sidebar && width - sidebarSpace(sidebar) >= SIDE_PANEL_MIN_WIDTH;
}

/**
 * Space the tab bar takes up above the bottom edge of the screen.
 * Scrollable screens under the tabs use this as their bottom content padding
 * so the last items can scroll clear of the bar.
 */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  // iPad has the sidebar instead of a bar at the bottom.
  if (IS_PAD) return Math.max(insets.bottom, 12) + 12;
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
  // iPad has no Search circle (or + button) at the bottom.
  if (IS_PAD) return Math.max(insets.bottom, 12) + 12;
  return searchBottom + SEARCH_CIRCLE + 12;
}

/** The map emits this (true or false) as its park sheet opens and closes on iPhone. */
export const PARK_SHEET_EVENT = 'pq-map-park-sheet';
/** Emit to bring a shrunk tab bar back to full size (see the tab layout). */
export const EXPAND_TAB_BAR = 'pq-expand-tab-bar';

