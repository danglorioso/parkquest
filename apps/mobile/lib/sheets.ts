import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

// Native iOS sheets (UISheetPresentationController): drag physics, detent
// snapping and dimming come from the system, and partial-height sheets get
// Liquid Glass on iOS 26. Use one of these for any screen presented as a
// sheet, per the v3 design:
// - fit: small prompts sized to their content (the location primer)
// - medium: Report, the date picker
// - mediumLarge: Notifications, Search
// - large: Log a visit, Add past trips, Settings, Interests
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
  },
  large: {
    presentation: 'formSheet',
    sheetAllowedDetents: [1.0],
    sheetGrabberVisible: true,
  },
} satisfies Record<string, NativeStackNavigationOptions>;
