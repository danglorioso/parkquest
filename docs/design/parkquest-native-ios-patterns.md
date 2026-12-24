# ParkQuest: native iOS patterns to adopt (iOS first, Android later)

Owner direction (Nov 26, 2026): use system components and Liquid Glass wherever possible, so the app feels native to iOS 26. Glass usage rules and fallbacks are in `parkquest-codebase-map.md` → "Liquid Glass".

## 1. Date selection: use the native iOS date picker in a glass sheet

Reference: AllTrails "Create an invite" (screenshots, Jul 2026).

- **Calendar mode (default):**
  - A bottom sheet with a Liquid Glass background (rounded, with a grabber).
  - Header: "July 2026 ›" on the left, ‹ › month arrows on the right.
  - Weekday row SUN–SAT; past or unavailable days are dimmed, and the selected day is a filled white circle (in dark mode).
  - This is the system `UIDatePicker` with the `.inline` style.
- **Month/year mode:**
  - Tapping "July 2026 ›" flips the chevron to ⌄ and swaps the grid for the **native month + year wheel** (two columns, a rounded highlight band over the selected row, rows fading toward top and bottom).
  - Tapping the header again returns to the calendar for the chosen month.
  - The system picker does this on its own; there's nothing custom to build.
- **ParkQuest usage:**
  - **Log a visit → dates.** Start and end use this picker. It replaces the custom calendar sheet and the custom `components/MonthYearWheel.tsx`.
  - **"I don't know the exact date" / rough dates** (also used by Add past trips): show the picker in **year-and-month-only** mode (`UIDatePicker.Mode.yearAndMonth`, iOS 17.4+). Keep the existing toggle copy ("I know the exact date" / "I don't know the exact date").
  - **Trip planning** (Plans): the same picker, with a date-range selection.
- **Implementation note:**
  - Expo / React Native: `@react-native-community/datetimepicker` with `display="inline"` for the calendar. For month/year-only, check whether the installed version exposes `yearAndMonth`; if not, write a small native module wrapping `UIDatePicker` with `.yearAndMonth`.
  - Host it in the existing sheet pattern with a `GlassView` background (`glassEffectStyle="regular"`).
  - Tint the selected day with the theme primary in light mode; dark mode uses the system white selection seen in the reference.
  - Add new packages with `pnpm add` and update `metro.config.js` (see the repo's CLAUDE.md).
- **Android later:** the Material 3 date picker dialog, same flows.
- **Web:** a popover calendar styled to match (month header, chevrons, a circular selected day). Clicking the month header switches to a month/year grid. Keep the same rough-date toggle.

## 2. Tab bar: iOS 26 Liquid Glass pattern

Reference: Apple Music (iOS 26).

- The tabs sit in one floating glass capsule. The selected tab is a raised, lens-like glass bubble with a tinted icon and label.
- **Search is a separate circular glass button** to the right of the capsule, not a tab and not a header icon.
- ParkQuest already has the capsule with the glass bubble and press-and-hold droplet (`components/FloatingTabBar.tsx`).
- **Changes:**
  - Move search out of the top header into that circular button. It opens the existing `SearchOverlay`.
  - Keep the orange + FAB as the only colored control.
  - Let the bar shrink while scrolling down and grow again while scrolling up (system behavior).

## 3. Other system components to prefer over custom

- **Menus:** the ⋯ on posts and profiles (Report post / Block user) should use native context menus (`UIMenu`) with destructive styling.
- **Alerts:** the Block user confirmation and "Report submitted" already use system alerts. Keep them.
- **Segmented controls:** You / Everyone, Info / Community and All-time / 2026 should use native glass segmented controls where available. `components/GlassScrubTabs.tsx` exists.
- **Share:** use the system share sheet for passport, park and post shares, with the passport image attached.
- **Sheets:** use system sheet detents (medium / large) where the custom sheet isn't needed. The **map park sheet stays custom** because of its hero-grow transition (see the interactions doc §1).
- **Haptics:** light impact on stamping a visit, selection feedback on chips and segmented controls, and success on saving.

## 4. Applies to the v2.1 redesign mocks

The Claude Design mocks currently use flat translucent fills where these native pieces would go. When they're turned into code, use the system components above instead of copying the mock styling pixel for pixel.
