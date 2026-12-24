# ParkQuest design v2.1.1

**Versioning:** v2.1 is the frozen Claude Design artifact ("ParkQuest Mobile v3 · Merged", iPad and Web Redesign pages) plus `parkquest-design-details.md`. The artifact isn't edited once the build has started (owner, Dec 2). Each later batch of design changes gets its own doc with the next number: `parkquest-design-v2.1.1.md`, `v2.1.2`, and so on. Each version takes priority over everything before it where they disagree. Copy each one into `docs/design/` in the repo. Each change names the checklist sessions that apply it.

---

## 2.1.1.1 Crowd and trail difficulty on visits and posts  (Dec 2)

**Why:** the live app asks for crowd level and trail difficulty when logging a visit and shows both on the post (as all-caps CROWD / DIFFICULTY bars). The v2.1 design kept the difficulty question in Log one visit but **dropped the crowd question by accident**, and its PostCard shows neither. Both stay: the admin Parks table also averages them per park (crowd and difficulty as 5-dot scales), and the best-time-to-visit work in the backlog will use crowd data.

**Log one visit (iPhone, iPad, web). Sessions 22 and 37.**
- Keep "How tough was the trail?" as designed: 5 segments with the label on the right.
- Add **"How crowded was it?"** directly under it, built the same way: 5 segments, label on the right, tap again to clear.
- Use the labels and stored values the live app already uses for both questions (don't rename data). Check `(modals)/log-visit.tsx` for the current scale. The design's placeholder difficulty labels (Easy … Strenuous) give way to the real ones.
- Both are optional and start empty. Segment color: trail uses the visited green (`status.visited`), crowd uses gold (`color.gold`), matching the live post.
- Add past trips doesn't ask either question (it's the quick path). They can be added later by editing the visit.

**PostCard (iPhone, iPad, web). Sessions 14 and 36.** Reference mock: `parkquest-v2.1.1-post-meters.png` (light, dark, and a post with only trail difficulty logged).
- **Order inside the card:** header → 📍 park link → photo card → Date + Visited / ★ Rating row with its divider (unchanged from v2.1) → caption → chips → meters → actions → comment preview.
- **Caption:** the visit title ("3 bears cabin"), 17px, weight 800.
- **Chips:** one row: weather ("☀ Clear") first, then activities (Hiking, Wildlife…). No rating chip, because the rating is already in the Date / Rating row. Chips stay on one line and scroll sideways, per the chip rule.
- **Meters:** one compact row under the chips instead of the two full-width bars:
  - "Crowds" + 5 small dots (7px, 3px apart) in gold + "Moderate"
  - "Trail" + 5 small dots in green + "Light"
  - 13px; the label is muted ink, weight 600; the value is in the meter's color, weight 700; unfilled dots use the line color. About 22px between the two meters.
  - Sentence case. No all-caps (the live "CROWD / DIFFICULTY" breaks the label rule).
  - If both don't fit on one line, the second wraps under the first, left-aligned. Never full-width bars.
- **Show only what was logged.** No crowd → no crowd meter; neither → no meter row; no caption, weather or activities → those are left out, and the next part moves up. Never show empty placeholders.
- The stamp watermark, First visit band, bucket-list action and the single right edge stay exactly as in `parkquest-design-details.md` → Feed post card.
- The footer date in the live post ("NOVEMBER 30, 2026", all caps) goes away; the post time is already in the header ("1d").

**Signed-out posts:** crowd and trail meters may show (they're about the park, not the person), but the redaction rules for names and text still apply.

**Stamp lightbox and visit rows** (sessions 12 and 35): a visit card may show the two meters in the same compact style under the note.

---

## 2.1.1.2 Visit drafts belong to the account, not the device  (Dec 2, privacy fix)

**The problem (live today, iOS 2.0.5 and web):** drafts are saved on the device under one shared key with no owner (`pq-visit-drafts` in AsyncStorage, `apps/mobile/lib/drafts.ts`; the same idea in `localStorage` in `apps/web/src/components/LogVisitModal.tsx`). If one person saves a draft, signs out, and someone else signs in on the same phone or browser, the second person sees and can restore the first person's draft: park, dates, notes, companions, and any photos already uploaded. Drafts made while editing a visit also carry `editVisitId`, so restoring one could even try to update the other person's visit (the server should refuse, but it must be checked).

**Fix now, before the redesign** (a `fix/` branch off `main`, PR into `main`; ships in the next 2.1.x app update and goes live on web when merged):
1. **Tag every draft with its owner.** Store drafts under a key that includes the signed-in user's ID (for example `pq-visit-drafts:{userId}`), on both iOS and web. Only the signed-in user's drafts are ever read, counted (the tab-bar dot) or restored.
2. **Clear on sign-out.** Signing out and deleting the account remove that user's drafts from the device.
3. **Old drafts with no owner:** on first launch after the update, give the old shared drafts to the account that's signed in **only if** it's the same account the device remembers as last signed in (the existing `lastAccount` record). Otherwise delete them. Most people use one account per device, so almost nobody loses a draft, and nobody sees someone else's.
4. **Server check:** restoring or saving a draft that edits an existing visit must fail unless that visit belongs to the signed-in user. Confirm `PATCH`/`PUT` on visits and posts already enforce ownership; add the check if not.
5. **Photos in drafts:** photos uploaded for a draft that's deleted, cleared or discarded should be deleted from storage (the existing `/api/upload/delete`), so they don't linger.

**In the redesign (session 5 on `groundwork`, then sessions 22 and 37):** drafts move to the server, per account (`visit_drafts` table, one row per draft, owned by `user_id`), so they follow you across your iPhone, iPad and the web, and can never show up on someone else's account. The device keeps only a cache for the signed-in account, cleared on sign-out. "Saved drafts (N)" in the Log a visit sheet and dialog shows server drafts. Limit stays at 5 per account.

**Test:** sign in as account A, save a draft, sign out, sign in as account B → no drafts, no tab-bar dot, nothing to restore. Sign back in as A → the draft is there (after the fix: on the same device; after the redesign: on any device).

---

## 2.1.1.3 Verification codes: six digit boxes with Apple autofill  (Dec 2)

**The problem (live today, web):** the create-account Verify step shows one plain "Verification Code" field, and Safari treats it as a password field: it offers "Use Strong Password" instead of the code from Mail or Messages. That's usually the field missing `autocomplete="one-time-code"`, or the browser reading the form as a new-account password form.

**Every code entry uses the same component** (iPhone, iPad, web): create account → Verify, email sign-in code, Forgot password, Settings → Email change (step 2), and Delete account. Sessions 25 and 28 (iOS), 38 and 40 (web).

**Look** (matches the v2.1 Verify design):
- Six separate boxes for six digits, equal width, about 48×56pt (44×52 on the smallest iPhones), 8pt apart, centered. Large mono digits (24–26pt, weight 700). Input surface fill, thin border; the active box gets the primary-color ring; filled boxes keep a slightly stronger border.
- Under the boxes: "Didn't get it? Resend in 0:42" (a countdown, then a "Resend code" link) and "Use a different email".
- Errors: a wrong code shakes the row lightly, turns the borders red, and shows "That code didn't work. Check the latest email." The boxes clear and focus returns to the first one. An expired code says so and offers Resend.

**How it works (important for autofill):** the six boxes are only the display. Underneath is **one real text field** holding up to 6 digits, laid over the boxes and invisible (transparent text and caret). Autofill, paste and the keyboard all fill that one field, and the boxes show its digits. Building six separate inputs breaks iOS and Safari autofill, which fills a single field.
- **iOS** (`TextInput`): `textContentType="oneTimeCode"`, `autoComplete="one-time-code"`, `keyboardType="number-pad"`, `maxLength={6}`, `autoFocus`. iOS then offers the code from Messages **and Mail** above the keyboard (iOS 17+), and can delete the email after use if the person has that setting on.
- **Web** (`<input>`): `autocomplete="one-time-code"`, `inputmode="numeric"`, `pattern="[0-9]*"`, `maxlength="6"`, `name="code"` (never `password`, `new-password` or a password type), `autofocus`. Keep the code field outside the password form, or the browser keeps offering a strong password. Safari on Mac and iPhone then offers the code from Mail and Messages.
- Accept pasted text with spaces or dashes ("482 913", "482-913"): keep the digits only.
- Backspace deletes the last digit and moves the highlight back. Tapping any box focuses the field with the cursor at the end.
- **Submit automatically** when the sixth digit arrives (typed, pasted or autofilled). The Verify button stays as a fallback and is disabled until there are six digits.
- Accessibility: the field's label is "Verification code, 6 digits"; VoiceOver reads the digits entered so far.

**Emails:** keep the subject line leading with the code ("482913 is your ParkQuest code", per the Emails design). Apple's autofill finds the code in the subject and body. Don't put other 6-digit numbers in the email.

**Fix now?** The live web field offering "Use Strong Password" is a small, separate fix: add `autocomplete="one-time-code"`, `inputmode="numeric"` and `name="code"` to the current field on a `fix/` branch off `main`, without the six-box redesign. Check the live iOS field has `textContentType="oneTimeCode"` too.

---

## 2.1.1.4 Create account order, and a live username check  (Dec 2)

**Order (keep the live app's order; this replaces the v2.1 Create account form):** v2.1 put first name, last name and username on the Create account form, before the code. The live app asks for them **after** the email is verified, on a separate "One last thing." step, and that order stays:
1. **Email** → 2. **Password** → 3. **Verify** (six digit boxes, 2.1.1.3) → 4. **One last thing** (names and username) → 5. Onboarding (v2.1: Welcome, interests, past trips, passport reveal).
- The Create account form keeps only email, password (with Show and the strength meter) and the required Terms / Privacy / "I'm at least 13" checkbox.
- **Apple and Google sign-ups** skip steps 1–3 but still land on step 4 whenever the account has no username, with first and last name filled in from Apple or Google when they share them.
- Anyone who quits the app at step 4 lands back on it the next time they sign in. No account gets into the app without a username.

**Step 4, "One last thing."** (iPhone, iPad, web; sessions 25 and 40). Same title and subtitle as today ("Choose a username for your explorer profile."), restyled with v2.1 tokens:
- First name (optional) and Last name (optional), side by side. They fill the `First / Last` in the passport and profile; leaving both empty shows the @username instead.
- **Username** field with an "@" shown in muted ink at the start (not part of the value). The rule line below it: "Lowercase letters, numbers and underscores. At least 3 characters." (no "chars", no "·").
- Button: **Enter ParkQuest →**, disabled until the username is confirmed available.

**Live availability check:**
- **While typing:** turn capitals into lowercase and drop characters that aren't allowed, as they're typed (a pasted "@Dan.Hikes" becomes `danhikes`). Max 20 characters (use the current server limit if it's different).
- **Wait 400ms after the last keystroke**, then check. Show a small spinner at the right end of the field while it checks. Each new keystroke cancels the check in progress, and only the latest answer counts.
- **Available:** a green check in a circle at the right end of the field, the field border turns green, and the line under it reads "**@dan_hikes is available**" in green. The button turns on.
- **Taken:** a red ✕ in the field, red border, "**@dan is taken.**" followed by up to 3 tappable suggestions built from their name or the attempt ("dan_hikes", "dan_glorioso", "dan2026"), each already checked as available. Tapping one fills the field.
- **Not allowed yet** (under 3 characters): no icon, the rule line stays muted. Nothing is sent to the server.
- **Reserved:** names like `admin`, `parkquest`, `support`, `help`, `nps`, `root`, `settings`, `api` and the app's own page paths (`parks`, `map`, `feed`, `u`, …) show "That username is reserved."
- **Offline or check failed:** "Couldn't check right now" with a small Retry, and the button stays off.
- The check also runs once on screen load if a username is prefilled.

**Server** (session 6 on `groundwork`):
- `GET /api/username/check?u=dan_hikes` → `{ available, reason?: 'taken' | 'reserved' | 'invalid', suggestions?: [] }`. Signed-in only (the person is mid-signup), rate limited (about 30 requests per minute per user), and case-insensitive.
- Check against both the ParkQuest profiles and Clerk usernames, since a username has to be free in both.
- **Saving re-checks.** The check is a courtesy: two people can pick the same name at the same moment. The save must fail cleanly if the name was taken in between, and the screen then shows the Taken state with suggestions instead of a generic error.
- The response must say only whether a name is free, never who has it.

**Settings → Profile** (editing your username later) uses the same field and check, with your current username counting as available.

---

## 2.1.1.5 Your own private posts show in your feed  (Dec 2)

**Rule:** posts you set to **Private** ("Only you") appear in **your own** feed, mixed in by date like any other post, in both Everyone and Friends views and under every filter they match (All, Visits, Firsts, Badges). They also show on your You → Journal, on the park page's Community → **You** tab, and in the stamp lightbox. Nobody else ever sees them: not friends, not on your profile when others view it, not signed out, not in search, not in notifications.

**How a private post looks** (iPhone, iPad, web; sessions 14 and 36):
- The visibility icon in the header is a **lock** in place of the globe or friends icon, followed by "Only you" in muted text: "@dan · 2d · 🔒 Only you". Friends-only posts get the same treatment with the friends icon and "Friends". Public posts keep just the globe.
- No other styling change: same card, watermark and First visit band. It's your post, it just isn't shared.
- **Hidden on your private posts:** Share, and the like and comment rows (nobody else can see it, so there's nothing to like). The ⋯ menu keeps Edit visit, **Change visibility** (Public / Friends / Only you) and Delete.
- Changing a post from Private to Public or Friends from that menu shows it to others from then on. It goes into their feeds by its original date, so it doesn't jump to the top or send notifications.

**Check before building:** the web feed API already returns your own posts whatever their visibility (`apps/web/src/app/api/feed/route.ts`: "Own posts regardless of visibility"). So if private posts are missing in the app today, the cause is elsewhere: private visits may not create a post at all, or a client filter drops them. Find which and fix it there, keeping the server's privacy filter as it is for everyone else. Add a test: user A's private post shows in A's feed and never in B's, B's profile view of A, or the signed-out API.

---

## 2.1.1.6 Landing page: a passport security seal behind the sun  (Dec 2)

**Where:** the signed-out landing page `/` on web (session 32, with the landing meteors), in the hero scene on the left. Reference mocks: `parkquest-v2.1.1-landing-seal.png` and `parkquest-v2.1.1-landing-seal-closeup.png`. (Also tried and **rejected** by the owner: a microprint band along the top edge and passport code lines at the bottom. Don't add them.)

**What:** a faint guilloche seal centered on the sun, like the security seal on a passport page, in the same line family as the passport card's seal. Only its **top half** shows: a semicircle arching over the sun.

**Layering:** inside the hero SVG, directly after the sun glow and sun disc and **before the first mountain ridge**, so every ridge, the mist and the foreground sit in front of it. Where a peak crosses it, the peak hides it. It never draws over the mountains, the headline or the buttons.

**Construction** (hero SVG units: viewBox `0 0 960 880`, sun center `610, 395`). All strokes `#FFF3D6`, no fill:
1. **Concentric rings** from radius 44 to 330: 7 apart up to radius 120, then 11 apart. Stroke 0.5, opacity fading outward from 0.11 (inner) to 0.025 (outer).
2. **Two rosette rings:** 72 circles of radius 46 whose centers sit on a circle of radius 118 around the sun, stroke 0.55, opacity 0.06. A second set of 72 is rotated half a step (π/72), opacity 0.042.
3. **Woven band:** six closed sine rings at radius 206, amplitude 9, 36 waves around, each shifted 60° (π/3), stroke 0.6, opacity 0.065.
4. **Outer band:** two sine rings at radius 262, amplitude 5, 60 waves, shifted 180° from each other, stroke 0.6, opacity 0.07.
5. **Top half only:** a mask with a vertical gradient, fully visible down to 14 units above the sun's center (y 381) and fading to nothing 10 units below it (y 405). No hard edge.

**Easy to remove:** build it as its own small component (for example `LandingSeal`) rendered once inside the hero SVG, and add it in its own commit (`restyle: add passport seal behind the landing sun`). Nothing else depends on it, so removing it later is deleting that one line, or reverting that one commit.

**Behavior:** static, with no animation. It scales and crops with the hero (the SVG uses `xMidYMid slice`). The meteors keep passing in front of it. It isn't on the signed-in app or the iPhone and iPad sign-in hero (those keep the v2.1 scene) unless the owner asks for it there.

---

## 2.1.1.7 Landing page: wavy, moving sun reflection on the lake  (Dec 2)

**Where:** the same landing hero as 2.1.1.6 (web `/`, session 32), plus the iPhone and iPad sign-in hero, which uses the same scene (session 25). Reference: `parkquest-v2.1.1-lake-ripples.gif` (moving), `parkquest-v2.1.1-lake-ripples.png` (still), `parkquest-v2.1.1-landing-lake.png` (whole hero).

**What changes:** the seven straight, evenly spaced gold lines under the sun become **wavy, uneven ripples that drift slightly**, like the sun's reflection on moving water. The warm glow under them stays exactly as it is.

**Construction** (hero SVG units, viewBox `0 0 960 880`). Replace the group of seven `<line>`s with generated `<path>`s, built once from a **fixed random seed** so the pattern is the same on every load (no reshuffling, no layout shift):
- **Rows:** start at y 766 and step down by a random 4–8.5 until y 834 (about 10–12 rows). About a third of the rows split into two shorter pieces with a gap.
- **Column:** pieces center on x ≈ 626 (under the sun's glow) and scatter sideways within a column that widens toward the viewer: ±26 at the top row to ±70 at the bottom.
- **Length:** random, about 10–100, longer lower down.
- **Shape:** each piece is a gentle wave: amplitude 0.45–1.15, 0.7–1.8 waves along its length, random phase, flattening toward both ends so the tips taper. No sharp zigzags.
- **Stroke:** `#F6C27A`, round caps, width about 1.5 at the top thinning to about 0.7 at the bottom (±0.15 random). Opacity 0.14–0.58: brightest near the center of the column and near the top, dimmer toward the edges and the bottom.
- **Outer ripples:** 6 faint, longer, flatter ripples to the sides of the glow, outside the gold column, stroke `#C9D6CC`, width 0.6, opacity 0.06–0.11, so the whole lake surface reads as water, not just the reflection.

**Motion:** each ripple drifts sideways back and forth by 1.5–4.5px and brightens slightly at the middle of its swing (opacity 75% → 100%), ease-in-out, looping. Each has its own duration (3.4–7s) and a random negative start delay, so they never move together. CSS transform and opacity only. Off under `prefers-reduced-motion` (the ripples stay, still). On iOS, use Reanimated with the native driver, the same values.

**Easy to remove:** build it as its own small component (for example `LakeReflection`) that replaces the old line group, in its own commit (`restyle: wavy moving sun reflection on the landing lake`). Reverting that commit brings back the straight lines.

---

## 2.1.1.8 App icon: more padding around the ring  (Dec 2)

**What:** the v2.1 icon (1c) stays exactly as designed, but everything inside the background (the gold ring, ticks, sun, peaks, meadow and river) is **scaled down to 0.924 around the icon's center**, so the ring's outer edge spans about **80% of the icon's width**, the same as the previous app icon. The leather background and its rounded square don't change. More padding reads better at full size and on the home screen.

**Files:** `parkquest-icon-v2.1.1-1024.png` is the new 1024px master. `parkquest-v2.1.1-icon-compare.png` shows the previous icon, v2.1 and v2.1.1 side by side, large and at home-screen size.

**Build (session 9, before wiring the icon):** re-export the app icon from the generator with the content scaled to 0.924 (`icon(size, 'swap', content_scale=0.924)`: one group around the ring and scene with `translate(50 50) scale(0.924) translate(-50 -50)`), and replace the icon exported in session 0. If the tick fix from session 0's note has been applied, keep it; this only changes scale.

**Doesn't apply to:** the launch screen emblem (it's the ring without the background, sized by the launch-screen spec) or the in-app logo.

---

## 2.1.1.9 Launch screen: the sun travels a circular arc inside the emblem  (Dec 2)

**Replaces** the v2.1 Sunrise loop (the sun dipping straight down behind the peak and back up). Reference: `parkquest-v2.1.1-splash-sun-arc.mp4` (smooth 30fps video, full screen), `parkquest-v2.1.1-splash-sun-arc.gif` and `parkquest-v2.1.1-splash-sun-arc-frames.png` (close-ups: the path as a dotted line, then six moments of the loop). Session 9.

**The motion:** like a real sunrise and sunset, on a circle. The sun starts at its place in the icon (upper right, as in the static launch image), then climbs **up and to the left in an arch** and leaves through the top of the ring **while still rising**, so you never see it turn back down. Out of view, it goes around and **comes back up from below**: it rises from behind the right-hand peak, and you can see it curve up and to the left as it settles back in its place. Then it repeats.

**Only inside the emblem:** the sun is never drawn outside the ring. It stays in the emblem's scene, clipped to the inside of the inner gold ring and behind the peaks, meadow and river. It disappears as it passes under the ring's inner edge and reappears from behind the mountains. Nothing moves on the leather background or behind the wordmark.

**Path** (icon units, the emblem's 0–100 viewBox, so it scales with the emblem): a circle centered at **(5, 68)** with radius **72.8**, which passes through the sun's home at **(66.5, 29)**. Its top (y −4.8) is above the ring, so where the sun leaves the ring (around (45, 7), top center) it's still moving up and to the left. Its rightmost point (77.8, 68) sits just behind the right-hand peak, so the rise shows a visible curve. The sun moves counterclockwise on screen (up from home toward the upper left):
- It's fully out of view once it's more than 42.8 units from the emblem's center (50, 50), the inner ring radius 34.6 plus the sun's radius 8.2. That happens about 24° along the circle from home, at the top of the ring.
- It comes back into view about 45° before returning home, rising from behind the meadow and the right-hand peak.

**Timing** (3.2s loop):
1. **Hold** at home, 0.3s.
2. **Set:** up and left until it's out of view, 1.0s, easing in.
3. **Out of view:** 0.4s around the rest of the circle (the mountain light blends across, see below).
4. **Rise:** from behind the peaks back to home, 1.5s, easing out (slows as it settles).

**Glow:** a fixed size (radius 16 units), with only its brightness changing slightly with height: 80% near the horizon to 100% high up, following a smooth (ease-in-out) curve of the sun's height. Don't resize the glow. Clipped with the sun.

**Light on the mountains follows the sun** (owner, Dec 2). Each mountain has a shadow face (left, `shd` gradient) and a lit face (right, `lit` gradient). Add four overlay copies of those face shapes, same paths, drawn right on top of each face and under the snow caps, and change only their opacity as the sun moves:
- **Left face, warm light** `#FFF1CF`: brightens as the sun climbs and moves over the top or to the left of the main peak.
- **Left face, shadow** `#0E1A13`: darkens as the sun drops toward the horizon.
- **Right face, shadow** `#16241C`: darkens when the sun is to the left of the main peak, or low.
- **Right face, sunrise glow** `#F2A24A`: warms when the sun is low on the right (rising).

Formulas, with the sun at (x, y) in icon units: `sx = clamp((x − 44) / 30, −1, 1)` (left of the peak is negative), `h = clamp((69 − y) / 55, 0, 1)` (height above the horizon):
- leftLight = 0.42·h·max(0, −sx) + 0.2·h·(1 − |sx|)
- leftShadow = 0.24·(1 − h)
- rightShadow = 0.32·max(0, −sx)·h + 0.2·(1 − h)·(0.4 if sx ≥ 0, else 1)
- sunriseGlow = 0.32·max(0, sx)·(1 − h)

Use each value **minus its value with the sun at home**, floored at 0, as that overlay's opacity. That way the first frame (sun at home) looks exactly like the icon and the static launch image, and the shading only changes once the sun moves. While the sun is out of view, don't follow its hidden position: blend each value smoothly (ease-in-out) from where it was as the sun left to where it'll be as it reappears. That's why the out-of-view step is 0.4s.

**Timing with lighting:** hold 0.3s, set 1.0s, out of view 0.4s, rise 1.5s (3.2s loop).

**Smoothness:** drive the position every frame on the UI thread (Reanimated `useFrameCallback` or a `withRepeat` timing on a shared value, with the path computed in a worklet), never with JS-thread state updates. It must hold 60fps (120 on ProMotion) with no stepping.

**Unchanged:** the static launch image (sun at home, matching frame one), and the exit: a circular hole opens from the compass center while the emblem scales up and fades. When loading finishes, start the exit right away from wherever the sun is. Under Reduce Motion, the sun stays at home and the screen cross-fades, as before.

---

## 2.1.1.10 Passport card: one corner style, everything clipped to it  (Dec 4)

**Owner comment on the You passport (Mobile v3):** "fix the rounded corners here. either use them or don't." **Decision: use them.** The passport card has rounded corners, **radius 24 (pt on iPhone and iPad, px on the web)**, on all four corners, and **every layer inside the card is clipped to that same shape**: the holographic foil and its shimmer, the guilloche wave lines, the seal, the microprint band at the top, the dashed dividers and the MRZ band at the bottom. Nothing inside may show a square corner, run past the curve, or have its own different radius at the card's edge.

Applies everywhere the shared `PassportCard` appears: You, someone else's profile, the onboarding passport, the passport share image and the compact sticky header's avatar ring (which stays a circle). Sessions 11 (iPhone), 29 (iPad), 35 (web).

**How to build it so it holds:**
- **iOS:** two views. The outer view carries the drop shadow (no clipping). The inner view has `borderRadius: 24`, `overflow: 'hidden'` and holds every layer, including the gyroscope foil from `HolographicShine.tsx`. A shadow and `overflow: 'hidden'` on the same view cancels the shadow, which is why it's split. Any `GlassView` inside (the share button) sets its own radius, per CLAUDE.md.
- **Web:** `border-radius` plus `overflow: hidden` on the card isn't enough in Safari when children use masks, blend modes or transforms (the foil does): add `clip-path: inset(0 round 24px)` on the card as well, and keep `isolation: isolate`.
- **Check:** zoom into all four corners in light and dark mode, on iPhone and in Safari and Chrome, with the foil moving. No square tips, no lines crossing the curve, no gap between the card edge and its contents.

**Inside elements:** the share button stays a circle, and the avatar stays a circle with its foil ring. The dashed dividers and the microprint band run edge to edge and are simply cut by the card's curve.
