# v2.1 redesign: device pass (session 31)

Run this on the TestFlight build from `redesign-v3`, on an iPhone and an iPad, in light and dark mode. Report problems by number (for example "C4 fails on iPad") with a screenshot or screen recording. Claude fixes them on `redesign-v3`.

The simulator couldn't check any of this: taps, gestures, haptics, real Liquid Glass, the gyroscope, real sign-ins, push, rotation and real data.

> **Careful: this build writes to the live database.** The TestFlight build talks to the `redesign-v3` preview, which uses the production database and live Clerk. Visits, posts, likes, friend requests, reports and setting changes are real. Use a throwaway account for the destructive checks (marked ⚠︎): create account, onboarding, email change and delete account. Your own account is fine for everything else.

Tick a box when it works. Leave a note under it when it doesn't.

## A. Everywhere

- [ ] A1. Liquid Glass looks real: the tab bar lens, the glass buttons over photos (park hero) and over plain pages.
- [ ] A2. Light and dark: switch in Settings › Appearance (Light / Dark / Automatic) and walk B–K in both. Also try a second theme (Canyon, Glacier or Dusk).
- [ ] A3. Dynamic Island and status bar: nothing important sits under the island on any page, including the full park page, You, the compact You header, Feed and Settings.
- [ ] A4. Sheets: drag physics, swiping down to close, and the grabber on Log a visit, Settings, Interests, Notifications, Location and Report.
- [ ] A5. Haptics: the + button, stamps landing (onboarding, Stamped moment), picking parks in onboarding, the segmented controls.

## B. Sign in and create account

- [ ] B1. Welcome: shooting stars on the dusk scene. Continue with Apple, Continue with Google, Sign in with email, and "Create an account".
- [ ] B2. Welcome back: after signing out, the last account shows with one-tap Continue. "Use another account" works.
- [ ] B3. Sign in with email: Show password, Forgot password? (the code boxes fill from Mail), then the new password.
- [ ] B4. ⚠︎ Create account: the username shows "Available" or "Taken" live. Create account stays off until everything is filled in. The code boxes fill from Mail.
- [ ] B5. ⚠︎ A new Apple or Google account gets "One last thing." (username), then onboarding.

## C. Onboarding (⚠︎ new account only)

- [ ] C1. Welcome: the passport tilts up into place, then Let's go.
- [ ] C2. Interests: Continue stays off until one is picked. Back and Skip work.
- [ ] C3. Parks: tap to tick, the count updates, Skip for now goes to the reveal.
- [ ] C4. Roughly when?: the year chips scroll, and "Stamp N parks" saves them. Check later in You › Stamps that they show the year only ("2019").
- [ ] C5. Reveal: the stamps slam on with haptics. "Write up Zion" opens the editor with "Share as a post" on. Start exploring shows any badges earned.
- [ ] C6. Onboarding doesn't show again after closing and reopening the app.

## D. Explore and parks

- [ ] D1. Explore: the Sixty-Four card, Picked for you, Collections, and a collection page.
- [ ] D2. Interests sheet (Settings › Interests, or Edit under Picked for you): picks save, and Picked for you changes.
- [ ] D3. Near you asks for location only when tapped (the primer sheet, then the iOS prompt). With location off, it shows "Location is off" and Open Settings.
- [ ] D4. Park page: the hero auto-advances every 5s, and swiping changes the photo and restarts the timer. The thumbnail strip follows, tapping the hero opens the lightbox, and the glass buttons adapt to the photo.
- [ ] D5. Park page: scrolling collapses the hero into the blurred header, and pulling down stretches it back. A left-edge swipe goes back. Weather and Friends who've been show.
- [ ] D6. Park page bar: Log a visit plus bookmark, or for a visited park, Log another visit plus the pencil.

## E. Map

- [ ] E1. Glass controls, Map options, labels, and Showing: park types.
- [ ] E2. Tap a pin: the map flies to it and the half sheet rises. Swipe up to full in one motion (the hero grows, with parallax, and the chevron turns into ✕). Swipe down to half, then down again to close. ⭐ Must feel the same as 2.0.5.
- [ ] E3. The offline pill shows in Airplane Mode ("Offline · parks saved …").
- [ ] E4. Settings › Default map view: set Show to Visited. The map opens on Visited, and Home or a second tap on the Map tab returns to it.

## F. Log a visit

- [ ] F1. + opens Add past trips: tick parks, pick years or dates, then "Stamp N into my passport". The Stamped moment shows the passport page, the slam, the ticks and Share / Done.
- [ ] F2. Log one visit: everything on one scroll, dates (including year-only), photos, journal, caption and visibility. Save, then the Stamped moment, and any Badge earned moments.
- [ ] F3. Drafts: closing mid-way asks Save as draft? and the draft can be resumed. Swipe-to-close is off while past-trip parks are ticked.
- [ ] F4. Edit a stamp with no post (You › Stamps › the stamp › Share as a post): the switch, caption, then Save and share. The post shows in the feed with "Visited 2019" after the time.

## G. Feed and posts

- [ ] G1. Everyone / Friends, the filter chips, and pull to refresh. Second-tap Feed scrolls to the top and refreshes.
- [ ] G2. PostCard: like, long-press the like count (who liked it), comment preview, the comment sheet (swipe down only when scrolled to the top), + Bucket list.
- [ ] G3. ⋯ menu on someone else's post: Report post (sheet, Submit stays off until a reason is picked, the post disappears) and Block user (confirm, their posts vanish).
- [ ] G4. Image lightbox: pinch, pan, double-tap, swipe down to dismiss, tap for the controls.

## H. You

- [ ] H1. ⭐ Passport: the tilt or holographic shine moves with the phone, exactly as in 2.0.5. Tap to expand, and a left-edge swipe closes it.
- [ ] H2. The compact header slides in when the card scrolls away. The gear opens Settings.
- [ ] H3. Stamps (by year, with the lightbox), Journal, Badges (Next up, the badge lightbox, Share badge).
- [ ] H4. Friends: requests (Accept / Decline), People you may know, swipe left to unfriend, pull to refresh, "In Zion now" lines.
- [ ] H5. Someone else's profile: their passport (tilt still works), Add friend, the ⋯ menu (block / report), and a private profile's locked state.
- [ ] H6. Notifications (bell): the filter chips, unread dots, Mark all read, swipe a row left, and the You tab's red dot.

## I. Search

- [ ] I1. The Search circle opens the overlay over the current page: Cancel, the scope pills, grouped results, People, and the Visited / Bucket list tags.

## J. Settings

- [ ] J1. Hub: the Appearance switches apply right away. Each row's subtitle shows its current state.
- [ ] J2. Profile: change a field, then Save. Swiping the sheet away is blocked while it's unsaved, and Back asks first.
- [ ] J3. ⚠︎ Email: new address, the code, Email updated. "Confirm it's you" if Clerk asks. The old address gets Clerk's notice.
- [ ] J4. Sign-in & security: Connect or Disconnect Google or Apple, Change password, the list of where you're signed in, and "Sign out of other devices".
- [ ] J5. Privacy & moderation: the default visibility, Private profile (asks first; Public then reads "only your friends"), Suggest me to others, Show friends my activity, Location, Unblock, and Withdraw a report.
- [ ] J6. Notifications: the push switch dims the others. Turning Likes off stops like pushes (ask a friend to like a post).
- [ ] J7. Offline data: Update now shows the progress bar. Include park photos saves them (the bar counts up). Airplane Mode, then a park page still loads.
- [ ] J8. ⚠︎ Delete account (throwaway account only): type DELETE, and you're back at Welcome.

## K. iPad

- [ ] K1. Apple's tab bar sits at the top. Pages start below it, and + is in the bottom-right corner. Known: the selected tab is blue, not green (backlog).
- [ ] K2. Rotate to landscape and back on Explore, Map, Feed, You and a park page. Nothing is cut off or stretched, and You stays a centered column.
- [ ] K3. Map: a park opens as a column on the left. It can be dragged between half and full, and the park sits to its right.
- [ ] K4. Log a visit, Settings, Interests and Notifications are centered sheets. Friends and profiles are centered columns. Moments are centered.
- [ ] K5. Split View or a small Stage Manager window: the tab bar moves to the bottom, and pages still fit.
- [ ] K6. The launch screen looks right in portrait and landscape.

## L. Push (needs a second account or a friend)

- [ ] L1. Friend request, like, comment and new badge pushes arrive. Tapping one opens the right place.
