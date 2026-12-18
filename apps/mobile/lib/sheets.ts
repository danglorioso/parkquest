import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { STATIC } from '@/lib/palette';

// Native iOS sheets (UISheetPresentationController): drag physics, detent
// snapping and dimming come from the system, and partial-height sheets get
// Liquid Glass on iOS 26. Use one of these for any screen presented as a
// sheet, per the v2.1 design:
// - fit: small prompts sized to their content (the location primer)
// - medium: Report, the date picker
// - mediumLarge: Notifications, Search, Interests from Explore
// - large: Log a visit, Add past trips, Settings, Interests from Settings
// The map's park sheet is the exception and stays custom.
export const SHEET = {
  fit: {
    presentation: 'formSheet',
    sheetAllowedDetents: 'fitToContents',
    sheetGrabberVisible: true,
  },
  medium: {
    presentation: 'formSheet',
    sheetAllowedDetents: [0.5],
    sheetGrabberVisible: true,
  },
  mediumLarge: {
    presentation: 'formSheet',
    sheetAllowedDetents: [0.5, 1.0],
    sheetGrabberVisible: true,
    // Fills the sheet at either height (see large below).
    contentStyle: { backgroundColor: STATIC.bg, bottom: 0 },
  },
  // mediumLarge on the sheet's own Liquid Glass: the screen draws no
  // background, so the system material shows through (Notifications, as in
  // the design).
  mediumLargeGlass: {
    presentation: 'formSheet',
    sheetAllowedDetents: [0.5, 1.0],
    sheetGrabberVisible: true,
    contentStyle: { backgroundColor: 'transparent', bottom: 0 },
  },
  large: {
    presentation: 'formSheet',
    sheetAllowedDetents: [1.0],
    sheetGrabberVisible: true,
    // On iOS a form sheet's content is pinned top/left/right with no bottom,
    // so it has no height of its own and content can't be pinned to the
    // sheet's bottom. bottom: 0 makes it fill the sheet. Note: the sheet's
    // first ScrollView is also resized to the whole sheet by
    // react-native-screens, so put it first and float any header or footer
    // over it (see app/(modals)/log-visit.tsx).
    contentStyle: { backgroundColor: STATIC.bg, bottom: 0 },
  },
} satisfies Record<string, NativeStackNavigationOptions>;
