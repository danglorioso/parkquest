# v2.1 redesign: device pass (session 31)

Run this on the TestFlight build from `redesign-v3`, on an iPhone and an iPad, in light and dark mode. Report problems by number (for example "C4 fails on iPad") with a screenshot or screen recording. Claude fixes them on `redesign-v3`.

The simulator couldn't check any of this: taps, gestures, haptics, real Liquid Glass, the gyroscope, real sign-ins, push, rotation and real data.

> **Careful: this build writes to the live database.** The TestFlight build talks to the `redesign-v3` preview, which uses the production database and live Clerk. Visits, posts, likes, friend requests, reports and setting changes are real. Use a throwaway account for the destructive checks (marked ⚠︎): create account, onboarding, email change and delete account. Your own account is fine for everything else.

Tick a box when it works. Leave a note under it when it doesn't.

Dec 24, 2026: Dan confirmed every check passes on the release builds from `main`.

## A. Everywhere

- [x] A1. Liquid Glass looks real: the tab bar lens, the glass buttons over photos (park hero) and over plain pages.
- [x] A2. Light and dark: switch in Settings › Appearance (Light / Dark / Automatic) and walk B–K in both. Also try a second theme (Canyon, Glacier or Dusk).
- [x] A3. Dynamic Island and status bar: nothing important sits under the island on any page, including the full park page, You, the compact You header, Feed and Settings.
- [x] A4. Sheets: drag physics, swiping down to close, and the grabber on Log a visit, Settings, Interests, Notifications, Location and Report.
- [x] A5. Haptics: the + button, stamps landing (onboarding, Stamped moment), picking parks in onboarding, the segmented controls.

## B. Sign in and create account

- [x] B1. Welcome: shooting stars on the dusk scene. Continue with Apple, Continue with Google, Sign in with email, and "Create an account".
- [x] B2. Welcome back: after signing out, the last account shows with one-tap Continue. "Use another account" works.
- [x] B3. Sign in with email: Show password, Forgot password? (the code boxes fill from Mail), then the new password.
- [x] B4. ⚠︎ Create account: the username shows "Available" or "Taken" live. Create account stays off until everything is filled in. The code boxes fill from Mail.
- [x] B5. ⚠︎ A new Apple or Google account gets "One last thing." (username), then onboarding.

## C. Onboarding (⚠︎ new account only)

- [x] C1. Welcome: the passport tilts up into place, then Let's go.
- [x] C2. Interests: Continue stays off until one is picked. Back and Skip work.
- [x] C3. Parks: tap to tick, the count updates, Skip for now goes to the reveal.
- [x] C4. Roughly when?: the year chips scroll, and "Stamp N parks" saves them. Check later in You › Stamps that they show the year only ("2019").
- [x] C5. Reveal: the stamps slam on with haptics. "Write up Zion" opens the editor with "Share as a post" on. Start exploring shows any badges earned.
- [x] C6. Onboarding doesn't show again after closing and reopening the app.

## D. Explore and parks

- [x] D1. Explore: the Sixty-Four card, Picked for you, Collections, and a collection page.
- [x] D2. Interests sheet (Settings › Interests, or Edit under Picked for you): picks save, and Picked for you changes.
- [x] D3. Near you asks for location only when tapped (the primer sheet, then the iOS prompt). With location off, it shows "Location is off" and Open Settings.
- [x] D4. Park page: the hero auto-advances every 5s, and swiping changes the photo and restarts the timer. The thumbnail strip follows, tapping the hero opens the lightbox, and the glass buttons adapt to the photo.
- [x] D5. Park page: scrolling collapses the hero into the blurred header, and pulling down stretches it back. A left-edge swipe goes back. Weather and Friends who've been show.
- [x] D6. Park page bar: Log a visit plus bookmark, or for a visited park, Log another visit plus the pencil.

## E. Map

- [x] E1. Glass controls, Map options, labels, and Showing: park types.
- [x] E2. Tap a pin: the map flies to it and the half sheet rises. Swipe up to full in one motion (the hero grows, with parallax, and the chevron turns into ✕). Swipe down to half, then down again to close. ⭐ Must feel the same as 2.0.5.
- [x] E3. The offline pill shows in Airplane Mode ("Offline · parks saved …").
- [x] E4. Settings › Default map view: set Show to Visited. The map opens on Visited, and Home or a second tap on the Map tab returns to it.

## F. Log a visit

- [x] F1. + opens Add past trips: tick parks, pick years or dates, then "Stamp N into my passport". The Stamped moment shows the passport page, the slam, the ticks and Share / Done.
- [x] F2. Log one visit: everything on one scroll, dates (including year-only), photos, journal, caption and visibility. Save, then the Stamped moment, and any Badge earned moments.
- [x] F3. Drafts: closing mid-way asks Save as draft? and the draft can be resumed. Swipe-to-close is off while past-trip parks are ticked.
- [x] F4. Edit a stamp with no post (You › Stamps › the stamp › Share as a post): the switch, caption, then Save and share. The post shows in the feed with "Visited 2019" after the time.

## G. Feed and posts

- [x] G1. Everyone / Friends, the filter chips, and pull to refresh. Second-tap Feed scrolls to the top and refreshes.
- [x] G2. PostCard: like, long-press the like count (who liked it), comment preview, the comment sheet (swipe down only when scrolled to the top), + Bucket list.
- [x] G3. ⋯ menu on someone else's post: Report post (sheet, Submit stays off until a reason is picked, the post disappears) and Block user (confirm, their posts vanish).
- [x] G4. Image lightbox: pinch, pan, double-tap, swipe down to dismiss, tap for the controls.

## H. You

- [x] H1. ⭐ Passport: the tilt or holographic shine moves with the phone, exactly as in 2.0.5. Tap to expand, and a left-edge swipe closes it.
- [x] H2. The compact header slides in when the card scrolls away. The gear opens Settings.
- [x] H3. Stamps (by year, with the lightbox), Journal, Badges (Next up, the badge lightbox, Share badge).
- [x] H4. Friends: requests (Accept / Decline), People you may know, swipe left to unfriend, pull to refresh, "In Zion now" lines.
- [x] H5. Someone else's profile: their passport (tilt still works), Add friend, the ⋯ menu (block / report), and a private profile's locked state.
- [x] H6. Notifications (bell): the filter chips, unread dots, Mark all read, swipe a row left, and the You tab's red dot.

## I. Search

- [x] I1. The Search circle opens the overlay over the current page: Cancel, the scope pills, grouped results, People, and the Visited / Bucket list tags.

## J. Settings

- [x] J1. Hub: the Appearance switches apply right away. Each row's subtitle shows its current state.
- [x] J2. Profile: change a field, then Save. Swiping the sheet away is blocked while it's unsaved, and Back asks first.
- [x] J3. ⚠︎ Email: new address, the code, Email updated. "Confirm it's you" if Clerk asks. The old address gets Clerk's notice.
- [x] J4. Sign-in & security: Connect or Disconnect Google or Apple, Change password, the list of where you're signed in, and "Sign out of other devices".
- [x] J5. Privacy & moderation: the default visibility, Private profile (asks first; Public then reads "only your friends"), Suggest me to others, Show friends my activity, Location, Unblock, and Withdraw a report.
- [x] J6. Notifications: the push switch dims the others. Turning Likes off stops like pushes (ask a friend to like a post).
- [x] J7. Offline data: Update now shows the progress bar. Include park photos saves them (the bar counts up). Airplane Mode, then a park page still loads.
- [x] J8. ⚠︎ Delete account (throwaway account only): type DELETE, and you're back at Welcome.

## K. iPad

- [x] K1. Apple's tab bar sits at the top. Pages start below it, and + is in the bottom-right corner. Known: the selected tab is blue, not green (backlog).
- [x] K2. Rotate to landscape and back on Explore, Map, Feed, You and a park page. Nothing is cut off or stretched, and You stays a centered column.
- [x] K3. Map: a park opens as a column on the left. It can be dragged between half and full, and the park sits to its right.
- [x] K4. Log a visit, Settings, Interests and Notifications are centered sheets. Friends and profiles are centered columns. Moments are centered.
- [x] K5. Split View or a small Stage Manager window: the tab bar moves to the bottom, and pages still fit.
- [x] K6. The launch screen looks right in portrait and landscape.

## L. Push (needs a second account or a friend)

- [x] L1. Friend request, like, comment and new badge pushes arrive. Tapping one opens the right place.
