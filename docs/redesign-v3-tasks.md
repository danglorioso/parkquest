# v3 redesign build checklist

**Name:** this project is the **v3 redesign**. It covers iPhone, iPad and web, and the app ships as 3.0.0. ParkQuest has had other redesigns and may have more, so always include "v3". "Mobile v3" is just a Claude Design page name.

One numbered item is one Claude Code session, sized to fit comfortably inside a single usage window. Do them in order: each one assumes the ones above it are done. Tick the boxes as they land and commit this file with `docs: tick session N`.

**How to run a session.** Open Claude Code in the repo and say: *"Do session N from docs/redesign-v3-tasks.md."* Claude reads this file, `CLAUDE.md`, and the design docs, does the chunk, typechecks, commits each piece on its own (one-line prefixed messages, no AI credit), ticks the boxes, and stops. If a session runs long, stop at a ticked box. The next session picks up from the first unticked one.

**Release plan: one launch day, tested first.** Nothing in this plan reaches `main` (production) until launch week. Web and the iOS app go live on the same day.
- `main` stays exactly what's live today. Claude never commits to it.
- `groundwork`: Phase 1 (backend, data, tokens). Branched from `main`.
- `redesign-v3`: Phases 2 and 3 (every screen). Branched from `groundwork`, and `groundwork` is merged into it whenever it changes. Session branches (for example `redesign-v3-feed`) come off `redesign-v3` and merge back into it. Use a hyphen: Git can't have both `redesign-v3` and `redesign-v3/feed`.
- **Testing before launch:**
  - Web: Vercel builds a private preview URL for every pushed branch. `redesign-v3` gets a fixed branch URL to bookmark.
  - iPhone and iPad: a second Xcode Cloud workflow builds `redesign-v3` to TestFlight internal testing only, pointed at the `redesign-v3` preview API, so it never needs anything on `main`.
  - Both previews use the production database. That's why database changes are additive only: the live app ignores new tables and columns.
- **Launch week** (session 45) is the only time `main` changes. The backend goes first, so App Review can test against it, and the visible v3 redesign follows on launch day.

**Sources of truth** (in `docs/design/`, copied from the claude.ai Project "ParkQuest"):
- `parkquest-redesign-sync-spec.md`: what changes, rollout plan (§9), ground rules
- `parkquest-design-details.md`: exact visuals, copy, sizes, states
- `parkquest-interactions-to-keep.md`, `parkquest-gestures-inventory.md`, `parkquest-native-ios-patterns.md`: what must not regress
- `parkquest-codebase-map.md`: where things live
- Claude Design artifact (Mobile v3, iPad, Web Redesign, Web Admin, Launch screen, Emails, Brand): screenshot whichever screen the session is building

**Every session's guardrails:** never run `drizzle-kit generate`/`push`. `.env.local` is the production DB. API changes are additive only, because the live app (2.0.5) depends on them. Typecheck both apps before each commit.

---

## Phase 0: Safety net

- [x] **0. Setup** (short session)
  - [x] Commit the CLAUDE.md convention change (`docs: commit rules and redesign checklist`)
  - [x] Copy the project design docs into `docs/design/` (`docs: add redesign design docs`)
  - [x] `git tag pre-redesign-v3` (local only; Dan pushes it)
  - [x] Export the design assets into the repo: icon 1024, splash images (phone + iPad, both orientations), splash emblem (`add: redesign brand assets`). Don't wire them up yet.

- [x] **0b. Dependency updates** (on a `chore/deps` branch; GitHub's Dependabot flagged 124 known vulnerabilities on `main`, 71 high)
  - [x] `pnpm audit` and the Dependabot list: write down what's flagged and which app it's in
  - [x] Web: patch and minor updates first (Next.js security releases especially), then `pnpm build` and typecheck (`chore: update web dependencies`)
  - [x] Mobile: patch and minor updates that stay inside the current Expo SDK. Keep `react-native-worklets` pinned at 0.5.1. Typecheck, `pod install`, run on the simulator (`chore: update mobile dependencies`)
  - [x] Shared and dev-only packages (`chore: update shared dependencies`)
  - [x] Anything needing a major upgrade (a new Expo SDK, React or Next.js major) goes on a list for Dan, not into this session
  - [x] Dan: check the branch's Vercel preview and one TestFlight build of the live app (2.0.5) + new deps, then merge `chore/deps` into `main`. This is the one change that goes live before launch day, because the vulnerabilities affect the live app today. Or hold it for launch day if you'd rather.

## Phase 1: Shared groundwork (on `groundwork`, not live until launch week)

- [x] **0c. Create `groundwork`** from `main` (after 0b is merged or set aside) and push it. Every Phase 1 session works here. Database scripts run against production but only add tables and nullable columns, so the live app is unaffected.

- [x] **1. Design tokens**
  - [x] One token source (light and dark): colors, type scale, radii, spacing, sentence-case label rule
  - [x] Web: CSS variables mapped into the Tailwind/shadcn theme, unused
  - [x] iOS: `theme` module, unused
- [x] **2. Badges data**
  - [x] Additive columns on `custom_badges`: level, color family, line icon (hand-written SQL script)
  - [x] Backfill script mapping current tiers and emoji to the new fields
  - [x] API returns the new fields alongside the old ones; types in `packages/types`
- [x] **3. Interests**
  - [x] Per-user interests table + GET/PUT endpoint
  - [x] Inference from journal activities (script, then an endpoint that returns suggestions)
- [x] **4. Collections**
  - [x] Tables: collections, membership, banner image, description
  - [x] Public read endpoints; admin CRUD endpoints behind `requireAdmin()`
  - [x] Seed the first collections from the design
- [x] **5. Server-side bits for new screens**
  - [x] Log drafts on the server (skip if already there)
  - [x] Greeting lines stored as data with conditions + endpoint
  - [x] Notification preferences (new: there are none today) table + endpoint
  - [x] Default map view preference, if it's not already stored per user
- [x] **6. Redaction and profiles API**
  - [x] Extend `lib/redactAnonPost.ts` to the new public surfaces
  - [x] Other-person profile endpoint: stamps, badges, mutual friends count (omit the field when 0), privacy-aware
  - [x] Change-email flow endpoints (start, verify code, confirm) if the current one is a single call (not needed: Clerk's app SDK already has separate steps, and the iPhone app uses them)
- [x] **7. Emails**
  - [x] Rebuild the 5 templates (verification code, password reset, change-email confirm, change-email heads-up, welcome), each light and dark, as files in the repo
    - Clerk has no separate template for change-email codes. `verification_code` is the only one for codes other than password reset, and it can't tell why a code was requested. Write one version that works for sign-in, sign-up and changing an email, so this becomes 4 templates.
    - The heads-up is Clerk's `primary_email_address_changed`. Its variables are the app's details and `new_email_address`, with no time or place.
    - Both code templates can use `requested_from` and `requested_at`. Check a real email before using `requested_from`: the design never shows an IP address.
  - [x] Send a test of each to Dan's address only (sent to support@parkquest.me, as Dan asked)
  - [x] Don't change the Clerk templates. Dan is staying on Clerk's free plan, which doesn't include custom templates, so Clerk's standard emails stay.
  - [x] Send the welcome email to new accounts

## Phase 2: iPhone and iPad (on `redesign-v3`, tested on TestFlight internal)

- [x] **8. Branch and builds**
  - [x] Create `redesign-v3` from `groundwork` and push it
  - [x] Set the version to 3.0.0 on `redesign-v3`, so every internal TestFlight build shows as 3.0.0 with build numbers counting up (`chore: set version to 3.0.0`). Leave the unreleased 2.1.0 on `main` alone.
    - Change both `MARKETING_VERSION` lines in the Xcode project and `version` in `app.json`.
    - Edit Profile (`apps/mobile/app/profile/edit.tsx`) reads its version and build from `app.json`, so it shows 1.0.3 (58) whatever the real version is. Read the installed app's real numbers from `expo-application` instead (it's already a dependency).
    - Let Xcode Cloud number the builds. Check that each new 3.0.0 build has a higher number than the last, and that TestFlight and Edit Profile show the same version and build.
    - Checked by Dan on Dec 2 with the first v3 TestFlight build: TestFlight and Edit Profile show the same 3.0.0 build.
  - [x] Point v3 redesign builds at the `redesign-v3` Vercel branch URL for the API (an env var set in `ci_post_clone.sh` for this workflow only). Check the preview's Deployment Protection and Clerk setup let the app through.
    - The branch URL is https://parkquest-git-redesign-v3-dangloriosos-projects.vercel.app. The workflow sets `EXPO_PUBLIC_API_URL` to it. `ci_post_clone.sh` only allows that URL in builds of `redesign-v3`, and requires the live Clerk key in every build.
    - Previews use the same Clerk keys as production, so the preview API accepts the app's sign-ins.
    - Done Dec 2: Dan added the branch URL as a Deployment Protection Exception in Vercel (free on every plan). Other previews still need a Vercel login. Never put a bypass secret in the app.
  - [x] Second Xcode Cloud workflow → TestFlight internal only, distinct build number. Check `ci_post_clone.sh` env vars (Clerk key). Dan does the Xcode Cloud UI steps; Claude writes the instructions.
- [x] **9. Brand on device**
  - [x] App icon 1c in `app.json` (all sizes)
  - [x] Sunrise launch screen: static splash + animated overlay (sun rise and glow), center-out mask reveal exit kept
    - `apps/mobile/scripts/splash/build.sh` renders the layers from the design and writes both the overlay's images and the native launch image, so they always match. Rerun it after changing the art.
    - Tested on the iPhone 15 Pro and iPad Pro 11" simulators. On the iPad simulator (iPadOS 26, apps open in windows), the system shows only the background color before the app starts, then the image. Dan: check both on a real iPhone and iPad with the next TestFlight build.
- [x] **10. Shell**
  - [x] Tab bar with real Liquid Glass, the orange + in the middle
    - Dan chose Apple's own tab bar on Dec 2 (Expo Router `NativeTabs`), for real Liquid Glass: the lens magnifies and morphs, which `GlassView` can't do. Explore · Map · Feed · You, plus a Search tab that iOS draws as its own circle. It shrinks while scrolling down.
    - The + left the bar (Dan's choice, so the tabs could be bigger). It's an orange circle floating just above the Search circle, sized from `lib/tabBar.ts`. The map's right-hand buttons sit above it.
    - Search opens as an overlay on whatever page is showing, never as a page (Dan, Dec 2). It's a tab only so iOS draws the circle: a transparent button over the circle opens the overlay, and selecting the tab another way opens it and goes back. Explore is the Parks tab: session 17 put its new top above the park list.
    - Dec 3 fix: the keyboard comes up with the overlay, which opens at its final height (just above the keyboard) instead of shrinking a second later. A quick double tap no longer closes it and flashes the keyboard.
    - The selected tab uses the theme's text color: green with Forest, in light and dark mode (Dan, Dec 2).
    - A second tap on Feed scrolls to the top and refreshes, and on Map it resets the view, as before. iOS turns those taps into a jump to the selected tab, which `useTabReselect` catches. Other tabs scroll to the top and return to their first screen.
  - [x] Top fade, native sheets
    - `components/TopFade.tsx` is on Explore, You (session 11) and Feed (session 14).
    - `lib/sheets.ts` has the medium, medium + large and large presets. Log a visit stays a page sheet for now: as a formSheet, its current header overlapped itself (session 22).
  - [x] Appearance moves to Settings only (it already was; "System" is now "Automatic")
- [x] **11. You / Passport, part 1**
  - [x] Replace the floating top bar with the in-page header and `TopFade`. When the compact header shows, it replaces the fade.
    - "Your passport / You" with the settings gear. Once the name on the card scrolls under the top, a compact header springs in: avatar, name, "@handle · N of 64 · N friends" (friends left out at zero) and the gear.
  - [x] Passport card graphics, seal, microprint, foil stats
    - `PassportFace`: a static microprint band (name, holder since, first stamp, N of 64) that bleeds off both edges, the foil avatar ring, name, @handle, a share button, foil stats for National Parks / Park Areas / Badges, the 64 ticks and the MRZ lines.
    - The seal's center is redrawn in `HolographicShine` (woven band, engraved mountain with snowcaps, spirograph sun with sky rings, water lines) and sits large and faint, partly off the card's right edge. The vertical ParkQuest logo on the right edge is off on the You card, since the seal is there now; the share image keeps it.
    - Checked in the simulator signed out (no stats or stamps) in light and dark mode. Dan: check with real data on a device, and tilt the phone to see the seal shimmer.
  - [x] Remove the tilt only. **Don't touch the gyroscope effect.**
    - The current build has no card rotation or 3D tilt, so there was nothing to remove. The gyroscope color shift (`HolographicShine`'s DeviceMotion code) is unchanged.
- [x] **12. You / Passport, part 2**
  - [x] Stamps grid
    - Under the passport, a Stamps · Journal · Badges switcher (`components/YouTabs.tsx`, on `GlassScrubTabs`) replaces Recent stamps, Recent badges, the Visited parks map and My collection (Dan, Dec 3). Support, Account and Admin stay below it. Plans waits for its own work (see session 44).
    - Stamps: one stamp per National Park from its first visit, grouped by year, newest year first. `/api/visits` rows now include `is_national_park`. Inks and tilts come from `stampSeed()` in `ParkStamp.tsx`, the same on the You page and in the opened passport.
    - Journal: the 20 newest entries as today's cards (now `components/JournalEntryCard.tsx`), then a link to the full journal for search, sort and the grid view.
    - Badges: today's grid, earned first (now `components/BadgeCell.tsx`), until session 13.
    - Friends is no longer on the You page itself. It's reachable from the opened passport until session 16 adds the Feed People button.
  - [x] Stamp lightbox (date visited, journal entries, open park page)
    - `components/StampLightbox.tsx`, opened from the Stamps tab and the opened passport. The stamp presses in, then "Visited N times", a card per visit (opens that journal entry), Log another visit (park filled in) and View park page. It replaces `StampDetailModal`.
    - Checked in the simulator with made-up visits and badges, in light and dark mode. Dan: check with your real data on a device, including the tab scrubbing and the lightbox's blur.
- [x] **13. Badges**
  - [x] Badges as patches (level, color family, line icon)
    - `components/BadgePatch.tsx`, ported from the design: the merrow edge, the chain stitch, running-stitch dots from level 2, and a foil rim on earned level 3 badges. Locked badges are plain with a muted icon. Badges without the design fields fall back to a level from their tier and their emoji.
    - Every place a badge shows uses it: the You page's Badges tab, the Badges screen, the opened passport, badge posts, profiles, the journal timeline and the share sheet. Tier names are gone everywhere ("Gold ·" on badge posts, "BADGE EARNED · GOLD" in the share sheet).
    - The You page's Badges tab and the Badges screen share `BadgesPanel` in `components/BadgeCell.tsx`: "N of M earned", Next up (the locked badge closest to done) and the grid, earned first.
  - [x] Draw the 14 line icons that aren't in the design: `mesa`, `bridge`, `island`, `palm`, `flower`, `gator`, `volcano`, `lizard`, `bat`, `tree`, `car`, `house`, `ridge`, `medal`
    - All 36 icons are in `components/badgeIcons.ts`: the design's 22 (its "orbit" is `heart_rays`), then these 14 in the same line style.
  - [ ] Dan: check the grid, since 19 of the 32 badges are green
  - [x] Badge lightbox
    - `components/BadgeLightbox.tsx`: the floating patch with a glow in its color, "Earned Aug 17, 2025" and Share badge, or "16 of 25" with "9 more to go". `/api/badges` now returns `what_counts` (one sentence per condition) and `earned_pct` (holders out of all members) for the "What counts" and "Earned by N% of members" lines.
    - Opened from the Badges tab, the Badges screen and the opened passport. Other people's profiles keep the old modal until session 15.
    - Checked in the simulator with made-up progress on the 32 real badges (their real icons, levels and colors), in light and dark mode. Not yet with real data, the float animation on a device, or Share badge.
- [x] **14. Feed**
  - [x] Replace the floating top bar with the in-page header and `TopFade`
    - "The feed / Out there" with a People button (opens Friends) and the bell. Then Everyone / Friends (`GlassScrubTabs`) and All · Visits · Firsts · Badges. Friends includes your own posts. Firsts are the posts with the First visit band. The wordmark and the settings gear left the Feed; a second tap on the Feed tab still refreshes.
  - [x] PostCard fixes
    - A solid "★ First visit" band across the top (National Parks only, as before), above the stamp watermark.
    - Every park post has the stamp watermark now, in one ink, cropped by the top-right corner (0.12 opacity light, 0.18 dark, −14°, 160pt), per the sync spec. It used to be on first visits only.
    - The photo sits 16pt in from both sides with rounded corners, and the card's text uses the same 16pt, so the photo, the rating and the bucket-list pill share one right edge.
    - The bucket list moved from the ⋯ menu to the end of the actions row: "+ Bucket list", "On your list" (gold) or "✓ You've been". Nothing on your own or badge posts.
    - Under the actions: the newest comment, "View all N comments" when there's more than one, and an "Add a comment…" row (34pt avatar and field) that opens the comments with the keyboard up. The comments sheet's own row is 34pt too.
    - Checked in the simulator with made-up posts, in light and dark mode. The comment line and badge names need the API, so they weren't visible in the test.
  - [x] Post menu restyle (Log a visit here / Add friend / Report post / Block user, red destructive items)
    - Someone else's post: Log a visit here · Add friend (not shown for friends) · Report post · Block user, the last two red. Your own: Edit visit · Log a visit here · Edit caption · Delete post. The ⋯ is a 32pt round target.
- [x] **15. Other people's profiles**
  - [x] Person screen from the profile endpoint
    - `app/user/[id].tsx` rebuilt: back, "Joined Mar 2025" and ···, their passport card (`components/PassportCard.tsx`, the shared card for anyone), the friend button (Add friend in green → Requested → Friends; Accept / Decline for a request to you), friends in common, "You and {name}" (your parks · in common · theirs, up to 4 shared stamps, and their parks you haven't been to with + for your bucket list), then Stamps · Journal · Badges.
    - `/api/profile/[userId]` now also returns `areas_visited`, `is_locked`, `mutual_friends` with up to 3 faces in `mutual_preview`, each park's image and National Park flag, and badge descriptions. The screen also loads your own visits and badges for the comparisons.
    - Stamps are their National Parks with "You've been" under shared ones. Journal is their posts. Badges show "You have it too" or "You don't have this yet". Your own profile shows the same page without the friend button, menu and "You and" card.
  - [x] Hide the mutual-friends line when there are none
  - [x] Profile menu (Share passport / Report user / Block user), private-profile state
    - Share passport shares `parkquest.me/u/{handle}` (`profileUrl()` in `packages/types`). A private profile you're not friends with shows the passport card, the friend button and a lock card; accepting a friend request reloads it.
  - Someone else's stamp and badge are variants of `StampLightbox` and `BadgeLightbox` now (`owner`). `BadgeDetailModal` and `JournalTimeline` are gone.
  - Checked in the simulator with a made-up person, in light and dark mode, including the lightboxes and the private state. Not yet with real people, or any of the taps (friend button, menu, + on the park tiles). The iPad two-column layout is sessions 29–30.
- [x] **16. Friends**
  - [x] Friends screen, pull to refresh
    - `app/(tabs)/profile/friends.tsx` rebuilt: back and Invite, "Your people / Friends" with "N friends · N requests", a search field that filters your friends and finds anyone by name or @handle, then Requests (with a reason: parks and friends in common, then Decline / Accept), People you may know (✕ hides one for this visit; "Sent · N waiting"), and Your friends sorted by latest activity ("23 of 64", "Logged Olympic · 2d", or "In Grand Teton now" in green while a trip is happening).
    - `/api/friends` adds `parks_visited`, `parks_total` and `latest` (the newest public or friends-only visit) to your own friends list, and `shared_parks`, `mutual_friends` and `mutual_friend` to your incoming requests.
    - Pull to refresh uses the native spinner with "Checking for new friends…" and ends with an "Up to date" toast. The design's little peak-and-sun indicator isn't possible on the native control, so it's left out.
    - The sent-requests list is gone (the design only shows the count). Cancel a request from that person's profile.
    - The Feed's People button still switches to the You tab and opens Friends there; the design pushes it over the Feed.
  - [x] Swipe to unfriend + confirm alert
    - Swipe a row left for a red Unfriend, or long-press it. Both, and a profile's Friends button, confirm with "Unfriend {name}? You'll stop seeing each other's friends-only posts. They won't be notified."
  - Checked in the simulator with made-up people, light and dark. Not yet with real friends or any taps.
- [x] **17. Explore, part 1**
  - [x] Land on Explore after sign-in. `app/index.tsx` and `AuthSync` send people to Feed, and the splash waits for the feed's first page (`SplashController`), so change all three.
    - Also the sign-in, sign-up and login screens. `lib/feedReady.ts` is now `lib/landingReady.ts`: the splash waits for Explore's greeting and top card instead of the Feed's first page.
  - [x] Sixty-Four card and context cards
    - `components/ExploreTop.tsx` sits above the park list on the Explore tab ("All parks" now; session 18 adds its sections in between). The date over the greeting, with the bell and your avatar beside the date: a 28-character greeting doesn't fit next to them at 31pt.
    - The Sixty-Four: "N to go", the big count, the 16×4 dots (stamped green, bucket list gold ring), "+ N Park Areas logged" and What counts?.
    - "You're in {park}": shows when location is already allowed and you're within 15 miles of a National Park's center (parks have no boundaries in our data). Weather from the park's forecast, "Stamp Zion" (Log a visit with the park filled in) or "Stamped today", and the park page.
    - Not built: "Just back" (it needs to notice an unlogged trip, from photos or location history) and "Trip soon" (it needs trips, which are part of Plans). See session 44.
  - [x] Greeting rotating from the data endpoint
    - `lib/greetingPick.ts` (pure, tested in Node against the seeded lines) and `lib/greeting.ts` (fetch, one pick per app open, not yesterday's line). Context: in a park, one park from a badge; then special dates and anniversaries, season, time of day, now and then a fun line, then the default.
  - Checked in the simulator with made-up visits and a made-up spot near Zion, light and dark. The old "Find parks near you" location prompt now pops over Explore at launch for anyone who hasn't decided; session 21 replaces it.
- [x] **18. Explore, part 2**
  - [x] Interests check-in
    - `components/ExploreSections.tsx`, between the top card and "All parks". It shows when you've never picked interests, haven't answered it, and your journal suggests some: "We picked Big hikes and Dark skies from your journal." Looks good saves them; ✕ dismisses it and keeps using the suggestions; Edit opens the Interests sheet with them ticked.
    - The Interests sheet is `app/interests.tsx`, the app's first native sheet (`SHEET.large`). Changes save when it closes, however it closes. On iOS a formSheet's content has no fixed height, so its root is a ScrollView and Done follows the tiles.
  - [x] Picked for you
    - Worked out on the device (`lib/picks.ts`). Parks have no interest tags or season data, so both come from the collections: `INTEREST_COLLECTIONS` in `packages/types` maps each interest to its collection (Big hikes → big-hikes, Dark skies → dark-sky-parks, and so on), and Winter-ready means in season from November to February. National Parks you haven't been to, ranked by how many of your interests they suit, then in season, then on your bucket list. Without interests: in season, then the parks in the most collections. Ties change daily.
    - Cards as designed (photo, state, name, bookmark for the bucket list, the description's first sentence, a chip for your matching interests and one for the season), without the "N% match" pill: there's no match score yet (see session 44). "Based on Big hikes · Dark skies · Edit" sits under the title, or "Tailor these to you · Pick interests". The design's "See all" links are left out: the park list is right below.
  - [x] Collections row + collection page
    - Tiles from `/api/collections` with "N of M" stamped and the progress bar. Near you is worked out on the device: National Parks within about 400 miles in a straight line (always at least the nearest three), and no count until location is allowed.
    - `app/collection/[slug].tsx`: the banner (the collection's image, or ridgelines in its colors until there's art), glass back and share, the name and description, "N of M stamped", All · To go · Stamped, and rows with the status line and a bucket-list button. On Near you without location, a card asks for it (the system prompt for now; see session 21).
    - Share sends `parkquest.me/collections/{slug}` (`collectionUrl()` in `packages/types`), a page session 33 builds.
  - Checked in the simulator with made-up visits, interests and a Denver location, light and dark: Explore, the sheet, Dark Sky Parks and Near you. Not yet signed in with real data, or any of the taps (Looks good, Edit, the bookmarks, filters, share).
- [x] **19. Park page**
  - [x] Forecast, friends +N, disclaimer
    - Forecast: a 7-day strip of 104pt cards that snaps card by card and runs to the screen edge (day, emoji, high in bold, low, condition), with the NPS climate text below. Each day's low now comes from the night right after it: pairing them by position put tonight's low under tomorrow whenever the forecast started at night. Long conditions wrap to two lines instead of being cut off.
    - Friends: up to 3 faces (friends first), then a "+N" circle on top, and "Maya & Jon and 3 others have visited" (only friends are named; "4 ParkQuest members have visited" without friends). `/api/parks/{code}/visitors` already follows the privacy rule (friends' non-private visits, others only with open profiles and public posts, blocks excluded both ways, and blocking ends a friendship), so +N never counts anyone hidden. Small faces' initials now fit (`Avatar` under 30pt).
    - Disclaimer: the copy was already exact; spacing matches the design.
  - [x] Bottom action bar
    - On the pushed park page: 34pt above the bottom edge (20pt without a home indicator), 20pt side margins, over a 130pt fade. One pill and one 52pt circle: Log a visit + bookmark, or for a visited park Log another visit + a pencil circle for Edit last visit (it was two half-width pills, which Liquid Glass wouldn't split evenly, and a visited park can't use the bookmark).
    - The map's full park sheet still shows Apple's tab bar: `NativeTabs` (expo-router 6.0) has no way to hide it, so the bar sits above it there. See session 20.
  - Checked in the simulator on Zion with made-up friends, light and dark, both states. Not yet signed in with real friends, or any taps.
- [x] **20. Map**
  - [x] Designation menu, Map options, controls, decluttered labels
    - "Showing: National Parks ▾" is a Liquid Glass pill. Its native menu lists All Park Areas and National Parks, a divider, then the other types. Counts stay in brackets: a native menu can't right-align them. "3 park types" when several are on.
    - National Parks is the default now, on the map and the parks list (`DEFAULT_PARK_TYPES` in `lib/settings.ts`). A default someone already saved in Settings is kept.
    - Map options (`components/MapDetailsSheet.tsx`) is a native page sheet: the title, Status with counts and a checkmark (All / Visited / Bucket list / To go, no more all caps), Park types with checkboxes and All Park Areas, and Labels (Show park names and the size slider). At least one type stays on; unticking All Park Areas goes back to National Parks.
    - Controls are Liquid Glass: Map options, the zoom capsule and Home on the right, My location alone at the bottom-left. They lift to sit above the park's half sheet while one is open.
    - Labels keep the existing declutter and clustering, unchanged.
    - Not built: the prototype's row of status pills and its Map/List switch at the top. The map's own search bar sits there, and Status lives in Map options.
  - The map's full park sheet keeps Apple's tab bar (`NativeTabs` can't hide it). Dan, Dec 3: leave it for now. It's in `parkquest-later-backlog.md` to reconsider.
  - [x] Offline pill (data from N hours/days ago)
    - `OfflineBanner` is now the design's glass pill, "Offline · parks saved 3 hours ago" with an amber cloud-off icon, so the map, park page, Feed and parks list all get it.
  - [x] **Don't rebuild the half sheet → full park animation or its parallax.** (Untouched.)
  - Checked in the simulator from the offline park cache with made-up visits, light and dark: the map, Map options, and Zion's half sheet with the controls lifted. Not yet signed in, or any taps (the menu, sheet rows, controls).
- [x] **21. Location primer**
  - [x] Primer before the system prompt: Parks "Nearest" sort and the map locate button
    - `ensureLocationPermission()` in `lib/locationPrimer.ts` resolves at once if location is allowed. Otherwise it opens `app/location.tsx`, a small native sheet sized to its content (`SHEET.fit`): a pin over the peaks, "See what's close", Allow location (then the iOS prompt) and Not now. A swipe down counts as Not now.
    - Used by the parks list's sort (now "Nearest"; it goes back to the previous sort if location stays off), the map's locate button and Near you's "Use my location".
    - Nothing asks on its own any more: the old "Find parks near you" card that popped over Explore at launch is gone (`LocationPermissionModal` and its "seen" flag are deleted). The parks list starts A to Z and switches to Nearest by itself once location is allowed.
  - [x] Denied state handled
    - If location was turned off, the same sheet reads "Location is off … Choose "While using the app"." with Open Settings.
  - Checked in the simulator, light and dark, both states, and that Explore no longer asks at launch. Not yet: the taps (Allow, the iOS prompt, Open Settings, Not now).
- [ ] **22. Log a visit**
  - [ ] Present it with `SHEET.large` from `lib/sheets.ts`
  - [ ] Sheet, both modes
  - [ ] Searchable park picker
  - [ ] Draft prompt
- [ ] **23. Logging moments**
  - [ ] Stamped moment after logging
  - [ ] Badge-earned moment (the new one, replacing the old)
- [ ] **24. Search and notifications**
  - [ ] Search stays an overlay over the current page, opened from the tab bar's circle (`SearchButton` in `app/(tabs)/_layout.tsx`), not a page. Notifications as a native sheet with `SHEET.mediumLarge`. The design also puts an unread dot on the You tab (`NativeTabs` has `Badge`).
  - [ ] Search screen
  - [ ] Notifications list
- [ ] **25. Sign-in and create account**
  - [ ] Modeled on the web sign-in: landing hero with meteors, "Start your quest."
  - [ ] Create account, verification code step
- [ ] **26. Onboarding**
  - [ ] Steps 1–4 (simple and fun), park picks, skip
  - [ ] Shows once per new account
- [ ] **27. Settings, part 1**
  - [ ] Settings root restyle
    - Add the Preferences → Interests row (subtitle: your interests). It opens the existing `/interests` sheet.
  - [ ] Sign-in & security
  - [ ] Privacy & moderation
    - Dan: first decide whether to keep private accounts or only a default with per-post changes (see "Decide: private accounts" in `parkquest-later-backlog.md`). If they stay, the switch must say that only friends will see Public posts.
    - The Private profile switch saves `privacy.private_profile` with `PUT /api/preferences`. "Suggest me to others" and "Show friends my activity" still need a saved setting and code that follows it.
- [ ] **28. Settings, part 2**
  - [ ] Notifications (new)
  - [ ] Change email (multi-step)
    - Clerk's "Primary email address changed" email is on in the test instance. Change a test account's email there and check that the old address gets it. If it doesn't, add a server step that sends the heads-up through Resend with `emailChangedEmail()`. Hide part of the new address, as in the design.
    - Clerk can ask people to confirm it's them before changing an email. Handle that step.
  - [ ] Offline data
  - [ ] Default map view
- [ ] **29. iPad, part 1**
  - [ ] Check Apple's tab bar on iPad first (it moves to the top on iPadOS 18 and later) and decide how it fits with the sidebar. The floating + is placed for the iPhone bar.
  - [ ] Sidebar layout at ≥700pt, all orientations in `app.json`
  - [ ] You, Feed, Explore, Park page in the sidebar layout
- [ ] **30. iPad, part 2**
  - [ ] Map, Log a visit, moments (centered), lightboxes, profiles, Friends, Settings sheets
  - [ ] iPad splash
- [ ] **31. Device pass** (Dan on real devices, Claude fixes)
  - [ ] Liquid Glass, sheet physics, light and dark, Dynamic Island clearance
  - [ ] Walk `parkquest-interactions-to-keep.md` and `parkquest-gestures-inventory.md`
  - [ ] TestFlight internal build out

## Phase 3: Web (same `redesign-v3` branch, tested on the Vercel preview)

- [ ] **32. Shell**
  - [ ] Sidebar with Passport / Journal / Badges
  - [ ] Account menu opening above the profile row (`DropdownMenu`)
  - [ ] ⌘K search (`CommandDialog`)
  - [ ] Landing meteors (varied, fade without stopping)
- [ ] **33. Explore and collections**
  - The collection page must live at `/collections/{slug}`: the app's share button already sends that link (`collectionUrl()`). Picked for you should rank the same way as the app's `apps/mobile/lib/picks.ts` (move it into `packages/types` so both use it).
- [ ] **34. Park page and map park panel**
  - [ ] Notifications (`Popover`), Map options (`Popover`)
- [ ] **35. Passport and badges**
  - [ ] Passport, badge lightbox, stamp lightbox
  - The web needs the patch too: port the geometry in `apps/mobile/components/BadgePatch.tsx` and the icons in `badgeIcons.ts` (or move both into `packages/types` so the apps share them).
- [ ] **36. Feed and profiles**
  - [ ] Feed, post menu
  - [ ] `/u/{handle}` person page, private state
- [ ] **37. Log a visit**
  - [ ] Fixed-size `Dialog`, `AlertDialog` draft prompt, moments
- [ ] **38. Friends and Settings full pages**
- [ ] **39. Public signed-out pages**
  - [ ] Park, parks list, map, contact, terms, privacy
  - [ ] Redaction checked against the API, not just the UI
    - Show "Sign up to see all N posts" with `community_total` from `/api/parks/[park_code]/posts`
    - Once the new landing page replaces the old one, remove `/api/public/showcase`
- [ ] **40. Sign-in, create account, onboarding** (`Dialog`)
- [ ] **41. Admin, part 1**
  - [ ] Admin shell: gold admin accent, sticky "Admin mode" bar, Exit admin
  - [ ] Dashboard: tiles with comparisons, Needs attention, funnel, heatmap, 12-month calendar, top parks, new people, latest activity
- [ ] **42. Admin, part 2**
  - [ ] Activity (god-view log), Users, Posts, Reports
- [ ] **43. Admin, part 3**
  - [ ] Parks, Badges, Visits, Broadcast, Email, collections editor
  - The badge editor needs an icon picker from the badge icon set in place of the emoji field, plus level and color family (the design).

## Phase 4: Launch

- [ ] **44. Final pass**
  - [ ] Both platforms against `parkquest-design-details.md` and `parkquest-interactions-to-keep.md`
  - [ ] Reminder: App Store screenshots (from `parkquest-up-next.md`)
  - [ ] Dan: decide on Explore's "Just back" and "Trip soon" cards. They need trip detection and trips, which nothing in the plan builds yet.
  - [ ] Dan: decide on Picked for you's "N% match" pill (open question 3 in the sync spec). Today the cards show which of your interests a park suits instead, because parks have no tags or season data of their own: interests come from collection membership and "in season" only from Winter-ready. A real score and "Peak in Dec" / "Best Jun–Sep" need per-park data (the month score in `parkquest-later-backlog.md`).
  - [ ] Dan: decide on the You page's Plans tab (bucket list and trips). It has no session yet, and its "best season" sorting needs the per-park month score in `parkquest-later-backlog.md`. Build it here or leave it for after launch.
- [ ] **45. Launch week** (Dan-led; Claude writes the steps and checks each one)
  - [ ] **Before the backend merge:** update dependencies on a `chore/deps` branch from the latest `main`, like session 0b. GitHub's Dependabot showed 17 alerts on `main` on Dec 2 (6 high, 11 moderate). Dan decides whether it goes live before launch.
  - [ ] **About a week before:** merge `groundwork` into `main` (backend only: new endpoints, data and tokens; the live web and app look the same). Check parkquest.me and the live app (2.0.5) still work.
    - This also starts the welcome email. Before merging:
      - Set the privacy policy's effective date to the merge date. Dan has approved the welcome email wording.
      - Done Nov 29: Dan registered our senders with Apple's private email relay. They're the domains `parkquest.me` and `send.parkquest.me`, and the address `notifications@parkquest.me`. If the sender changes, register the new one, or Apple blocks the email for people using Hide My Email.
    - After merging: check that https://www.parkquest.me/email/app-icon.png loads. Then create a test account and check that it gets one welcome email.
    - Also after merging, check account deletion again on parkquest.me, never on a preview (previews use the production database). Make a throwaway account, log a visit with a photo, then delete the account. Check that its profile is gone and the photo's link stops working (a cached copy may still load briefly).
  - [ ] Before 3.0.0, clean up the nine old posts (June 8–11) that have no profile and can show as by "Explorer". Recheck the count, then make a fresh Neon backup. Show Dan its name, the exact SQL and the row counts, and wait for an OK. This also removes any likes and comments on those posts. Leave the photos, visits and other data alone.
  - [ ] Build the release from `redesign-v3` pointed at the production API, and submit it for App Review with **"Manually release this version"** selected, so approval doesn't publish it
  - [ ] Once approved, pick the launch date
  - [ ] **Launch day:** merge `redesign-v3` into `main` with a merge commit (web goes live), then press Release in App Store Connect
  - [ ] Check web and a fresh App Store install; keep `pre-redesign-v3` and the build of the live app (2.0.5) for two weeks as the rollback
  - [ ] After launch, delete the backup-before-badges Neon branch (`backup-before-badges-2026-11-28`). Keep it until then.
  - [ ] After launch, delete the backup-before-post-links Neon branch (`backup-before-post-links-2026-11-29`). Keep it until then.
  - [ ] After launch, remove the Vercel Deployment Protection Exception for the `redesign-v3` branch URL, and turn off the v3 redesign's Xcode Cloud workflow.
  - [ ] Once most people have 3.0.0 (check App Store Connect), Dan says when to start sharing random post links. Set `SHARE_RANDOM_LINKS` to `true` in `apps/web/src/lib/postLinks.ts` and deploy. It doesn't need an app update. Version 2.0.5 shows "Post not found" for these links.

---

**Later, not in this plan:** first-run empty states, edit/delete visit, shared post page, passport share image, OG previews (see `parkquest-up-next.md`). Design these before building.
