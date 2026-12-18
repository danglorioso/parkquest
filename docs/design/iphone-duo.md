# iPhone Duo layout plan

Started Dec 11, 2026, after Dan asked to "start laying this out for iPhone Duo". Nothing in this file is built yet. It records what we know, what was checked, and a proposed layout to agree on before any code.

## The device

Apple's first foldable, announced Sept 9, 2026, on sale Oct 23 (iOS 27).

| | Inner display (open) | Cover display (closed) |
|---|---|---|
| Size | 7.6" | 5.4" |
| Pixels | 2670 × 1878, 430 ppi | 1398 × 2034, 460 ppi |
| Shape | **Landscape** when open (164.6 × 117.8 mm) | Portrait, short and wide (84.1 × 117.8 mm) |
| Points, if @3x (not published) | about **890 × 626** | about **466 × 678** |

Apple's pages don't give point sizes, size classes or how existing iPhone apps behave on the inner display. MacRumors reports a vertical Dock, a corner status bar, Split View with two apps side by side, and "SDKs for developers to adapt their apps". Sources: apple.com/iphone-duo/specs, macrumors.com/roundup/iphone-duo.

## What was checked (Dec 11)

- **No Duo simulator here.** This Mac has Xcode 26.6 with iOS 26.5 at most. The Duo needs Xcode 27 and the iOS 27 SDK.
- **Cover display:** no simulator matches it, so the iPhone SE (3rd generation, 375 × 667 pt) on iOS 26.5 stood in. It is narrower and shorter than the Duo's cover screen, so anything that fits there fits on the cover. These all fit with nothing cut off: sign-in, Explore, Map with its filter chips, Feed, You and the passport, a park page (Yellowstone, three states), Add past trips, Your stats, Settings, Notifications, Share your passport. The cover display should need no changes.
- **Inner display:** can't be tested yet. Today the app is portrait-only on iPhone (`Info.plist` `UISupportedInterfaceOrientations` has only the two portrait entries), and the inner display is landscape when open. Older iPhone apps on new screen shapes have usually run in a compatibility window until rebuilt with the new SDK. Expect the same here, but don't count on it.

## How the code decides layout today

Width-based, so the inner display would pick these up on its own:

- `useFeedColumns()` (`lib/responsive.ts`): two-up posts at 700 pt or wider. Feed, profile posts, park community.
- `YOU_COLUMN` (600 pt max width): You, Your stats and other people's profiles stay a centered column.

Keyed on `Platform.isPad`, so an iPhone-idiom Duo would get the **phone** version:

- Tab bar: `app/(tabs)/_layout.tsx` (`IS_PAD`), `components/TabInsets.tsx`, `lib/tabBar.ts` `useTabBarOnTop()`. On the Duo: the floating bottom bar, Log a visit button and Search circle, stretched across about 890 pt.
- Map park sheet: `app/(tabs)/map.tsx:746` uses `useTabBarOnTop()` for the side panel (`MAP_PANEL_W` 440). On the Duo: the phone's bottom sheet, which on a 626 pt tall screen leaves little map at half height.
- Park page photo width: `app/park/[id].tsx:988` follows the same side panel flag.
- Launch screen art: `components/LoadingScreen.tsx:96` picks phone or iPad layers. The phone art is a portrait composition.
- Passport pattern: `components/PassportBackdrop.tsx:95` (iPad uses screen height as the pattern width).
- Push registration used to skip iPads (`!Platform.isPad` in `app/_layout.tsx`), after asking them for permission, so iPads never got pushes. Fixed Dec 11 on `redesign-v3-launch-prep`; it ships with 2.1.0.

## Proposed layout for the inner display

The inner display is about as wide as an iPad mini in portrait but only about 626 pt tall, so the plan is the iPad layout with height saved wherever possible:

- **Navigation:** the iPad sidebar from PR #25 on the left, not a bottom bar. A bottom bar plus a status bar costs about 15% of a 626 pt screen.
- **Explore:** two columns. The Sixty-Four card and Picked for you on the left; Trending, collections and the rest on the right.
- **Map:** full-bleed map with the park sheet as a 440 pt column on the left, as on iPad (`MAP_PANEL_W`).
- **Park page:** photo and title on the left half, details scrolling on the right. A full-width hero would fill the whole screen.
- **Feed:** two-up, already handled by `useFeedColumns()`.
- **You:** passport card on the left and Stamps / Journal / Badges on the right, instead of stacked. Stacked, the passport alone is nearly a screen tall.
- **Log a visit and other sheets:** centered form sheets, as on iPad.
- **Folding and unfolding:** the screen changes size under a running app. Layout should follow the window width (`useWindowDimensions`), and switching must not remount the tab navigator, or folding would throw away scroll position and drafts. So one navigator whose bar adapts by width, not two navigators chosen by device.

In code this means one helper in `lib/responsive.ts`, for example `useWideLayout()` (true at 700 pt or wider), replacing the `Platform.isPad` checks that are really about layout. The checks that are about hardware (launch art) stay as they are.

## Order of work

1. **Dan:** install Xcode 27 with the iOS 27 runtime and its iPhone Duo simulator, and check which Xcode version the v2.1 Xcode Cloud workflow builds with. If Xcode Cloud already uses Xcode 27, the 2.1.0 build is built with the iOS 27 SDK, which may change how it runs on the Duo. Check that before submitting.
2. Run the 2.1.0 build on the Duo simulator, open and closed, and screenshot what iOS 27 does with a portrait-only iPhone app on the inner display.
3. If it's a tidy compatibility window, ship 2.1.0 as it is and do the Duo layout in 2.2. If it looks broken, decide between this plan and a small fix for 2.1.0.
4. Then: `useWideLayout()`, the sidebar on the Duo, and the screens above in the order Map, Park page, You, Explore. Allow landscape only on the Duo, which needs the iOS 27 way of asking for it (unknown until the SDK is here). Adding landscape to the iPhone `Info.plist` entries would also turn it on for every other iPhone.

## Questions for Dan

- Is the Duo a launch target for 2.1.0, or for after launch?
- Which Xcode does the v2.1 Xcode Cloud workflow use?
- Do you have a Duo to test on, or only the simulator?
