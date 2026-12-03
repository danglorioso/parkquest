import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  return useSearchCircleBottom() + SEARCH_CIRCLE + 12;
}
