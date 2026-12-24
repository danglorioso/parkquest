# ParkQuest: signature interactions and must-keep flows

Companion to `claude/parkquest-redesign-sync-spec.md`. These come from screen recordings and screenshots of the shipping iOS app (Nov 26, 2026). The v2.1 redesign must keep these flows. The visual refresh can restyle them but must not remove steps or options. Web should reach the same functionality.

## 1. Map → park half sheet → full park profile  ⭐ (owner is proud of this one)

> **Handoff rule (Nov 26): don't rebuild this animation. Keep the existing implementation.**
> - The half-sheet → full-screen motion already in the app took a lot of work and is the approved behavior: the map fly-to, the sheet rising, the snap points, the hero growing in one continuous view, the chevron turning into ✕, and drag down back to half and then to the map.
> - The v2.1 redesign changes **only the styling and content** inside the sheet: tokens, glass buttons, stats, and the guide block added to the half state.
> - Keep the timing curves, gesture handling and snap behavior exactly as they are.
> - **Keep the parallax.** As the sheet is dragged, the hero photo moves at a different rate from the content below it, giving a layered parallax feel. Preserve that relationship, including the photo's scroll offset and scale, and don't flatten it to a plain slide.
> - The prototype in Claude Design (Mobile v3) only approximates the motion. Where it differs from the app, **the app wins**.
> - Code lives in `apps/mobile/app/(tabs)/map.tsx` (the sheet and camera) and `apps/mobile/app/park/[id].tsx` (the full profile). See `parkquest-codebase-map.md`.

Source: `pq_mobile_mapselection.mov`

**Sequence**

1. **Map at rest.** Full-bleed map with the floating search bar ("Parks, states, or users…"), the designation picker ("63 ALL ▾"), the label toggle ("Aa"), zoom +/−, and home/recenter. Pins are colored by status (visited green, bucket list gold, not yet grey). The floating tab bar stays visible.
2. **Tap a pin, and the map flies to the park.** The camera zooms smoothly from the national view to the regional view around the park, and nearby park labels fade in as it zooms.
3. **Half sheet rises** (it rests at about 45% of the screen height, above the tab bar):
   - The hero photo, with a grabber pill on it.
   - Top left: a chevron-up button. Top right: three circular glass buttons (bucket list, visited check, share).
   - Over the hero: the state kicker and the park name in large bold type.
   - Below the hero: a horizontal photo strip (placeholder tiles first, then photos), then State · Status · Visits.
   - The map stays visible and interactive above the sheet.
4. **Swipe up, and the sheet expands to full screen in one continuous motion:**
   - The hero photo is the same view throughout and its frame grows to full width and height, with no crossfade. The status bar ends up over the photo.
   - The chevron-up turns into ✕. The action buttons stay pinned top-right.
   - The content under it fills in as it expands. A sticky **Log a visit** pill plus a bookmark button appears. In the v2.1 redesign they're anchored at the bottom of the screen, because the tab bar hides on the full park page (see §2).
5. **Dismiss:** ✕, or swipe down to go back to the half sheet and then back to the map.

**How it works today (keep it):** one sheet with snap points (collapsed / half / full) on an interactive pan, not a modal push. The camera fly-to and the sheet rising should overlap. Keep the glass buttons, the large white name over a bottom gradient, and the grabber on the photo.

**v2.1 redesign:** keep this flow exactly. Add match %, best time and top things to do to the half state, under the stats. **Web echo:** the map pin opens the right panel, and "Full guide →" expands that panel into the park page with the same grow-the-hero feel. It should not be a hard navigation.

## 2. Park profile: collapsing hero and section structure

Source: `pq_mobile_parkprofile1.mov`

- **Hero:** full-bleed photo with ✕ at top left and bookmark / check / share at top right; the state kicker and large name sit at the bottom of the photo.
- **Scrolling up** collapses the hero into a blurred sticky header made from the same photo. It holds ✕, a smaller park name and ⋯ (the action buttons move into ⋯). **Scrolling back to the top** expands the hero again with a stretchy overscroll.
- The sticky **Log a visit + bookmark** bar stays put the whole time.
- **v2.1 redesign change (Nov 26):** on the full park page the **tab bar hides**, and Log a visit + bookmark sit at the **bottom of the screen**, just above the home indicator with the 20px side margins, over a short fade into the background. The half sheet on Map still shows the tab bar.
- **"Who's been" row (privacy rule):**
  - Show stacked faces (up to 3, then a "+N" circle) only for **friends** and **public profiles** whose visit to this park is logged **and visible to the viewer**.
  - Exclude private profiles, private or friends-only visits the viewer can't see, and blocked users in either direction. Exclude them from the +N count too.
  - The text line follows the same rule, for example "Maya & Jon and 3 others have visited".
- - **Section order:**
  - Photo strip → stats (State · Status · Visits [· Distance]) → "N users have visited"
  - About → Activities (chips, "+10 more") → Topics (chips, "+3 more") → Operating Hours → Location (map snapshot, "View on full map →") → Entrance Fees (cards) → Directions ("Open directions") → Contact → Weather (7-day cards scrolling sideways, then the climate narrative) → Community (N)
  - Every section header can collapse.
- **v2.1 redesign:** keep all of the above. Insert the guide block (match, BestTimeBar, things to do, 3-day plan) between the stats and About. The current dark-mode build splits **Info / Community** into tabs; recommended: keep the tabs, with the guide block at the top of Info. **Web:** same section order and collapsible headers, with Community in the right rail.

## 3. Feed PostCard with stamp watermark

See the sync spec §0 and §5. Keep it on both platforms.

What the recordings add:
- A **"★ FIRST VISIT" header band** across the top of the card (tinted orange) for first-visit posts.
- A **comment preview** under the actions ("Caleb Hughes Nice one, Cliff!").
- **Visit tags** (e.g. "Empty") as small chips under the photo.
- The ⋯ menu on someone else's post opens **Report post** and **Block user** (see §6).

## 4. Auth: sign in / create account (mobile)

Source: `terms_acceptance.mov`

- **Entry screen:**
  - Top half: a dark forest hero with the logo and "Every park. One journal." (mountains, wavy lines, sun glow), matching the web landing page.
  - Bottom half: a cream panel with the "DIGITAL NATIONAL PARK JOURNAL" kicker and "Your parks await." under it.
  - Buttons: **Continue with Apple**, **Continue with Google**, "or", then **Sign In** (primary) and **Create Account** (outline).
  - A terms line: "By continuing, you agree to the Terms and Privacy Policy."
- **Create account is three steps,** each with Back and a "CREATE ACCOUNT" kicker:
  1. "Start your quest." / "Free, ad-free, your data stays yours." Email, then **Continue**, plus "Already have an account? Sign in".
  2. "Create a password." / "Creating account for {email}". Password field with **Show**, then **Create Account** (spinner while working), plus Back.
  3. "Check your email." / "We sent a code to {email}". Verification code field, then **Verify Email**, plus Back.
- Big bold titles, a small spaced-out kicker, and filled cream inputs with small uppercase labels. Primary buttons look disabled (muted green) until the input is valid.
- **Web:** the same three steps inside the "Start your quest." panel (the right column of the landing page). Today web shows the email step there, so keep the copy identical on both platforms.
- **v2.1 redesign:** restyle with tokens only. Keep the steps, copy and terms acceptance. Add a dark-mode version.

## 5. Other users' profiles

Source: the block-user recording

- Reached by tapping a name or avatar on a post.
- Header: Back, the name, ⋯ menu.
- Body: avatar, name, @handle, "Joined July 2026"; a stat card ("13/63 PARKS", "0 FRIENDS"); **Add friend** (primary); **VISITED PARKS** (a map snapshot with pins); **BADGES EARNED** (chips: Wishful Thinker, Cross Country…).
- **v2.1 redesign:** this is the public version of Passport. Show their holographic passport card (view only; tilt still works) instead of the plain stat card, then the visited map, badges and their recent posts. Keep Add friend and the ⋯ menu. **Web:** the same page at /u/{handle}.
- **Data fix:** this screen shows **/63**, while other places show /64. Use one constant everywhere (64).

## 6. Trust and safety: block and report  (required: App Store guideline 1.2 for user-generated content)

Sources: the block-user and `report_post.mov` recordings

**Report post**
- Post ⋯ opens a popover with **Report post** and **Block user** (both in red text).
- Report post opens a bottom sheet titled "REPORT POST" with radio options: Spam · Harassment or bullying · Inappropriate content · Other.
- Below that: an "Additional details (optional)" field and **Submit report**, which is disabled until an option is picked.
- Submitting shows an alert: "Report submitted — Thanks — we'll review this." with an OK button.
- The post disappears from the reporter's feed after reporting (the recording shows the feed reflowing).

**Block user**
- Reachable from post ⋯ and from the profile ⋯.
- Confirmation alert: "Block user — {Name} won't be able to see your posts or contact you, and you won't see theirs. This also flags them for review." with **Cancel** and **Block** (destructive).
- After blocking, their posts vanish from the feed immediately.

**Management**
- Settings → Privacy & moderation → **Blocked users** (with unblock) and **Reports you've sent**. Both already exist on mobile and web.

**v2.1 redesign:** keep every entry point, all the copy and the confirmation steps. The redesigned PostCard keeps the ⋯ menu in its top-right corner; it sits over the stamp watermark, so make sure the button stays tappable and readable on top of it. **Web:** the same menu, the report options as a centered modal, block confirmation as a dialog, and the same Settings pages.

## 7. Holographic passport: keep the gyroscope effect  ⭐

> **Handoff rule (Nov 26): don't touch the passport's existing gyroscope holographic effect.** It took a long time to develop and tune.
> - Keep the motion-driven color shift, its sensitivity, smoothing and highlight behavior exactly as they are. The current code is `HolographicShine.tsx` and `PassportFace.tsx`; see `parkquest-codebase-map.md`.
> - The Claude Design mockup fakes this with pointer tilt and an idle shimmer. That's only a stand-in, so don't port it.
> - What the v2.1 redesign may change: the **graphics** under and on the card, meaning layout, type, guilloche, the stamp watermark and the microprint band.

**Card content (v2.1 redesign):**
- **Top band:** a static microprint line personalized to the holder, e.g. "DAN GLORIOSO ✦ HOLDER SINCE AUG 2014 ✦ FIRST STAMP ACADIA ✦ 16 OF 64 ✦ 9 STATES". It replaces the scrolling park-code ticker; nothing scrolls.
- **Watermark:** keep the app's existing guilloche seal from `HolographicShine.tsx`: the compass-ring mountain and sun seal, two interleaved 72-circle rosette rings, the crossing string-art web band and the frame rings. It sits large and faint, partly off the right edge. Keep the **wavy line background** across the card as well. Park stamps are reserved for posts and the stamp timeline.
- **Body:** avatar, name, @handle, a share button, the stats (National Parks N/64 · Park Areas N · Badges), the 64-tick progress bar and the MRZ code lines. **No friend count and no state count.** Not every state has a park, so a state count isn't meaningful.
- **The card never moves.** No rotation or 3D tilt; it stays fixed on the page. Tilting the phone only shifts the foil colors. If the current build also rotates the card, remove the rotation and keep the color shift exactly as it is.

**You page header:** the name and photo appear once, on the passport. The page top shows only "You" and the settings gear. Once the passport scrolls off screen, a compact sticky header fades in with the avatar, name, "@dan · 16 of 64 · 11 friends" and the gear, so the identity is never shown twice at the same time.

## 8. Light and dark

The recordings are in light mode and the static screenshots are in dark mode. Both appearances are in daily use. Check every flow above in both: glass buttons on the hero, the blurred sticky header, sheet backgrounds, the auth panels, and the report sheet and alerts.
