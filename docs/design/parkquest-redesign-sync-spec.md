# ParkQuest v2.1 redesign: web ↔ mobile sync spec and Claude Code handoff

Status: v4 · Nov 27, 2026. §9 is now the rollout plan (branch strategy, phases, build order). **Direction decided** (see the box below). §0 describes the live app (2.0.5), taken from real screenshots.

Design source: Claude Design canvas "National Parks Passport Redesign". Its pages:
- **ParkQuest Current** — an earlier recreation of the mobile app. Where it disagrees with §0, §0 wins.
- **ParkQuest Redesign** (mobile v1) — in-park focus (Today, Park Mode), plus the holographic passport on You
- **ParkQuest Redesign v2 · Wanderer** (mobile v2) — planning and looking back (Discover, park guides, past-trip backfill)
- **ParkQuest Mobile v3 · Merged** — ⭐ **the mobile target.** It is dark first, with a light toggle and the four themes in Tweaks
- **ParkQuest Web Redesign** (v2) — ⭐ **the web target**, matched to Mobile v3. It is dark first, with a sidebar moon/sun toggle

> **Decided (Nov 26):**
> - **Merge v1 and v2.**
> - **Mobile tabs:** Explore · Map · **+** · Feed · You. ("Discover" was renamed to **Explore** on Nov 26 so the label fits inside the tab bar's capsule highlight. Screens and docs that say "Discover" mean the Explore tab.) Search is a separate circular glass button to the right of the tab capsule, in the iOS 26 style.
>   - Parks is a **List** toggle inside Map.
>   - Plans (bucket list and trips) is a tab inside You.
>   - Settings is the gear on You.
> - **Dark first, with Light / Dark / System.**
> - **Matching screens on mobile and web.**
> - **In-park:** the "You're in Zion" card appears at the top of Discover when the user is inside a park.
> - **"+"** opens one sheet with two modes: **Add past trips** (multi-select with drafts) and **Log one visit**.
> - **Liquid Glass** for the tab bar (with a raised lens on the selected tab), floating map and photo controls, sheets and menus.

---

## 0. Mobile today (ground truth: the live app (2.0.5))

- **Shell:** floating tab bar with Feed · Map · + (orange FAB with a red dot) · Parks · Profile. The header has the logo plus bell, search and settings. The user runs it in **dark mode**: warm near-black background, green primary, orange FAB.
- **Feed "Out there":** filters All / Friends / Visits / Badges.
  - **Post card (keep: the user loves this):** avatar, name, handle · time · 🌐 visibility, then a green 📍 park link, then a photo card with the park name and state on it, then "May 1 / Visited" and "★ 5 / Rating", then like, comment and share.
  - **Stamp watermark:** the park's illustrated stamp sits large and faint in the top-right corner of the card, slightly rotated and cropped by the card edge.
- **Map:** dark basemap with numbered clusters, star markers for National Parks, and park name labels. Search for "Parks, states, or users…", a "Showing: All ▾" designation picker, a filter button, zoom, home and locate-me.
- **Search sheet:** Recently visited, then On your bucket list (gold dots).
- **Notifications sheet:** friend visited, liked your post, posted at… Footer shows "Push notifications: On · Manage".
- **Park detail:**
  - Hero photo with circular check / edit / share buttons, then a photo strip.
  - Stats: State · Status · Visits · **Distance (207 mi)**, then "2 friends and 3 other users have visited" with avatars.
  - Tabs **Info / Community (N)**. Community has a **You / Everyone** toggle and uses the same post cards with the watermark.
  - Info includes contact, NPS website, a 3-day NWS forecast, the climate narrative and the NPS/NWS disclaimer.
  - Sticky buttons: **Log another visit / Edit last visit**.
- **Log a visit (9 steps):**
  - Step 1 "Where & when": **Saved drafts (N)** with Restore and delete, a required park picker, and dates (start required, end optional).
  - The date picker has a **month + year wheel with "I know the exact date"**, plus a calendar with "I don't know the exact date". Rough dates are already supported.
  - Step 2 "How was it?": a 5-star rating.
  - Step 4 "How tough was the trail?": a slider plus **Upload a GPX file**.
  - Every step is optional and can be skipped, plus Skip & save.
- **Profile:** a dark passport card with guilloche lines, avatar, share button, "16 of 64 parks stamped" with a bar, and a code strip.
- **Settings:**
  - Profile fields (photo, first and last name, username, bio).
  - More settings: Email (change with a code), **Sign-in & security** (Google, Apple, set password) and **Privacy & moderation** (default post visibility Public / Friends / Private, location access for distance sorting, blocked users, reports).
  - **Appearance:** Light / Dark / System, plus Forest / Canyon / Glacier / Dusk.
  - **Default map view:** checkboxes for All, National Parks, Historical Parks, Monuments, Historic Sites, Preserves, Recreation Areas and Seashores.
  - **Offline data:** "323 parks downloaded · Update".
  - Sign out, Delete account, version string.

**What this changes in the v2.1 redesign:**
- **Dark mode comes first.** Every redesigned screen needs a dark version. The v2.1 redesign pages are light only so far.
- **Keep the feed post card**, with its stamp watermark, on both platforms. It's now the shared **PostCard** component (§5).
- **The backfill picker reuses the existing month/year wheel** and the "I know the exact date" toggle. Don't invent a new date UI. The year chips in the mocks are a shortcut for the same field.
- **Keep drafts, skippable steps, GPX, distance-from-you and offline data.** They already exist, so the v2.1 redesign must not drop them.
- **"Showing: All ▾" and Default map view already exist.** The v2.1 redesign's Designation selector on Parks and Map should be the same control.

## 1. Principles for keeping web and mobile in sync

1. **Same destinations, same names, same data.** Layouts differ (sidebar plus right rail on web, tabs on mobile). Labels, counts and features do not.
2. **One source of design tokens,** with light and dark values, shared by both apps.
3. **Ship features to both, or flag them as platform-only.** Platform-only is allowed only where the platform causes it: tilt, photo-library scan and in-park location on iOS; ⌘K and hover on web.
4. **Web shows more at once and mobile goes deeper.** Same modules, same order.

## 2. Navigation map

| Destination | Mobile today | Mobile (v2.1 redesign) | Web today | Web (v2.1 redesign) |
|---|---|---|---|---|
| Discover (home) | — (Feed is home) | Tab 1 (bell + avatar in header) | — (Feed is home) | Sidebar: Discover |
| Map | Map tab | Tab 2: status pills (All/Visited/Bucket/To go) + designation picker + glass zoom/home/locate; pin → half sheet → full park | Map | Sidebar: Map |
| Parks | Parks tab | Map tab → **List** toggle | Parks | Sidebar: Parks |
| Park guide | Pushed screen (Info / Community) | Pushed screen | /parks/:code | /parks/:code, two columns plus right rail |
| Log visits (+) | FAB → 9-step log | Center **+** → one sheet: **Add past trips** (drafts, photo scan, grid, rough year) / **Log one visit** (native date picker, rating, difficulty, photos, note, companions, visibility) | Log a visit | Sidebar button → same two choices |
| Plans (bucket list + trips) | Bucket list filter | You → Plans tab | Bucket list collection | Sidebar: Plans |
| Feed (posts, people, requests) | Feed tab | Tab 4: **Everyone / Friends** + All / Visits / Firsts / Badges; "People" button | Feed, Friends | Sidebar: **Feed** (same toggles) |
| Passport (stamps, journal, badges) | Profile tab | Tab 5: You (holo passport, then Stamps / Journal / Badges / Plans, then Support, Account and Admin groups) | Passport, My Profile, Badges, Journal, Visited | Sidebar: Passport (tabs) |
| Search | Header search sheet | Glass circle next to the tab bar → sheet | ⌘K | Same |
| Notifications | Header bell sheet | Bell on Discover/Feed → glass sheet with filters (All / Friends / Likes & comments / Badges) | Bell | Sidebar-footer bell → popover, same filters |
| Settings / Edit account | Header gear | Gear on You | Settings, Edit account modal | Account menu in the sidebar footer (Passport, Settings, Appearance, Send feedback, Invite a friend, Admin, Sign out) |
| Admin | Bottom of Profile (role = admin) | You → ADMIN group | /admin | Account menu → Admin |

## 3. Shared vocabulary (one term per concept)

| Concept | Use | Don't use |
|---|---|---|
| Saved-for-later parks | **Bucket list** (already on both apps) | "Want to go" (v2.1 redesign draft; rename it) |
| Headline progress | **The 64**: "16 of 64 parks stamped" (mobile already says this) | "Quest 16 / 323" as the headline (web sidebar) |
| Other NPS units | **Park Areas**: "+N Park Areas" | "NPS sites", or mixing 323 and 64 in the same widget |
| A logged park | **Stamp** (passport), **Visit** (the record) | — |
| Adding old trips | **Add past trips** | — |
| Park sets | **Collections** (Dark Sky Parks, Winter-ready…) | "Collections" for Visited / Bucket list |
| NPS unit types | **Designation**, via the "Showing: ▾" picker | Region and activity filters standing in for it |

**Data inconsistencies to fix:**
- Web passport States **9/32** vs. profile card **9/50**. Use **/50**.
- Web sidebar "Quest 16/323" vs. the passport's 16/64. The 64 is the headline.
- Parks status counts (Visited 16 / Bucket 1 / Not yet 306) count against all 323 sites. They should count against the selected designation, which defaults to National Parks.

## 4. Design tokens (shared, light and dark; dark is the default)

**In code:** `packages/types/src/tokens.ts` is the one source. Where it differs from this list, use the file:
- **Labels:** sentence case with no letter-spacing (owner decision, Nov 27). This replaces the uppercase, +1.2px labels below.
- **Accent, gold and the end of the passport gradient:** these use the values that the mobile and web prototypes share.

After editing the file, run `node apps/web/scripts/generate-design-tokens.mjs` to update the web CSS. iOS reads the file through `apps/mobile/lib/theme.ts`.

```
color.page         light #E7E0CE   dark #0B0A08   (web canvas behind the window)
color.bg            light #F2EBDB   dark #12110E
color.surface       light #FFFBF1   dark #1D1B17
color.surface-alt   light #F7F0DE   dark #211F1A
color.segment-track light #E9E1CD   dark #2A2721
color.sidebar       light #ECE4D1   dark #171612   (web only)
color.line          light rgba(27,26,22,.11)   dark rgba(255,251,241,.10)
color.ink           light #1B1A16   dark #F2EBDB
color.ink-soft      light #3C3A33   dark #C9C1AF
color.ink-mute      light #7A746A   dark #8E8676
color.primary       light / dark: Forest #2F6B4D / #3B815D · Canyon #8C4325 / #B4592F · Glacier #2D5F80 / #3D7AA2 · Dusk #4A3C7A / #6A5AA8   (fills)
color.primary-text  light / dark: Forest #2F6B4D / #7CC49A · Canyon #8C4325 / #DDAA92 · Glacier #2D5F80 / #94BAD2 · Dusk #4A3C7A / #B8AFDB   (text, links, icons)
status.visited      light #2F7A4A   dark #5DB582
glass               light rgba(255,251,241,.72) + blur 22 saturate 1.7 · dark rgba(255,255,255,.14→.05) + blur 22 · 0.5px inner highlight
                    (iOS: expo-glass-effect GlassView; web: backdrop-filter)
color.accent        #C56B3D   (FAB, "you're here", CTA highlights)
color.gold          #D89A3A   (bucket list, rating star, passport foil base)
status.visited      #2F7A4A · status.bucket #D89A3A · status.not-yet #A8A29A
tier.bronze #B27339 · silver #A8A39B · gold #D4A93F · platinum #6E97A3 · legendary #8B5DBF
passport.bg         linear-gradient(155deg,#2B5444,#1F3D2E 42%,#122419)
passport.holo       linear-gradient(115deg,#D89A3A,#F6DDA8,#A6DCC0,#86BFD3,#C1ABE8,#F2AE9E,…)
stamp.watermark     opacity 0.12 (light) / ~0.18 (dark) · rotate −14° · ~190px (web) / ~160px (mobile) · offset to crop the top-right corner
radius              chip 100 · input 10–12 · card 16–20 · hero 24
type                system / SF Pro; display 800 with tight tracking (−0.6 to −1.4px); labels 11–12px / 700 / +1.2px tracking, uppercase
```

- Themes swap `color.primary` (fills) and `color.primary-text` (text, links and icons) only. Status colors never change. Don't use the fill color as text on dark backgrounds.
- Appearance is Light / Dark / System on both platforms.
- **Keep the illustrated stamp artwork everywhere.** The circle stamps in the v2.1 redesign mocks are placeholders.

## 5. Shared components (build once, use on both platforms)

- **PostCard (keep from current mobile):**
  - Content: avatar, name, handle · time · visibility icon, ⋯ menu, a green 📍 park link, an optional caption, a photo card with park name and state, a Date + Visited row on the left and ★ rating on the right, then like, comment and share (plus "Add to bucket list" on web).
  - **Stamp watermark** of that park's illustrated stamp in the top-right corner (see the `stamp.watermark` token).
  - Used in: the Friends feed, park Community (You / Everyone), Profile and Passport activity, and the web park right rail.
  - Already applied in the v2.1 redesign mocks: the web Friends feed, the web park Community card and the mobile v1 Friends feed.
- **ParkCard:** photo, status chip, match %, state kicker, name, hook, season tag. Variants: rail, grid, row.
- **InterestChips:** six curated interests. They re-rank Discover and filter Parks. The raw NPS activity list stays on the park page.
- **DesignationPicker:** "Showing: All ▾" with the existing designation list. Shared by Map and Parks, with its default set in Settings → Default map view.
- **BestTimeBar:** 12 monthly bars (scored 0–3) with the current month outlined.
- **ThingsToDo item** and **StarterPlan** (3-day).
- **Sixty-Four card:** count, 64-dot grid, "+N Park Areas".
- **Icons:** inline line icons (SF Symbols style) on both platforms. No icon font or CDN. Interest chips use the same monochrome icons: boot, sparkles, bison, waves, car, person.
- **Holographic Passport:**
  - Mobile: portrait card. Web: landscape card.
  - Inputs: tilt or pointer, plus an idle shimmer.
  - Extras: Lantern mode; a share view with All-time / 2026 tabs; export at 1080×1350.
- **Backfill picker:**
  - Step 1: multi-select park tiles. Import: photo scan (iOS), GPX or photos (web).
  - Step 2: a date per park using the **existing month/year wheel** ("I know the exact date" toggle). Year chips are a quick-pick shortcut.
  - Result: stamps on the year timeline. Partial selections can be saved as **drafts**, the same as today.
- **YearTimeline:** stamps grouped by year, matching the web journal's grouping.
- **Public CTA:** the signed-out banner and the park-page "Been to X?" card.

## 6. Feature checklist

Key: ✅ exists · 🟡 partial or different · ❌ missing · ➕ new in v2.1 redesign

| Feature | Web today | Mobile today | v2.1 redesign (both) |
|---|---|---|---|
| Landing + sign-in/up (Apple, Google, email) | ✅ | ✅ | Redesigned on all platforms (Nov 27): Welcome / Returning / Email / Create / Verify. See design-details |
| Privacy, Terms, Support/Contact pages | ✅ | (links) | Restyled to the v2.1 redesign (Nov 27); same fields and legal text. See design-details → public web pages |
| Discover home | ❌ | ❌ | ➕ |
| Feed with All / Friends / Visits / Badges | 🟡 (no Friends filter) | ✅ | Keep. Same four filters on both. **PostCard with watermark** |
| People you may know, requests, friends list | ✅ | (unconfirmed) | Keep, under Friends |
| Search (parks, states, users; recents, bucket list) | ✅ ⌘K | ✅ sheet | Keep. Add "Recently visited / On your bucket list" to ⌘K |
| Notifications (visits, likes, posts; push setting) | ✅ | ✅ | Keep |
| Map: clusters, NP stars, designation picker, locate | 🟡 (status pills, no clusters) | ✅ | Unify: the same DesignationPicker and status legend. The web side panel adds match %, best time and top things |
| Parks grid: status, region, activity filters | ✅ | ✅ (+ topics) | 🟡 Defaults to the 64. DesignationPicker, six interest chips, sort by Best match / In season / A–Z |
| Park page: about, photos, activities, hours, contact, directions, NWS weather, fees | ✅ (7-day) | ✅ (3-day, Info tab) | 🟡 Reordered so match, best time, things to do and the 3-day plan come first. NPS reference data moves lower |
| Park page: distance from you | ❌ | ✅ | Add to web when location is allowed |
| Park page: friends who visited | 🟡 | ✅ | Keep on both |
| Park page: Community with You / Everyone | 🟡 (rail, signed-out teaser) | ✅ | Keep. Same toggle on web |
| Park page: Log another visit / Edit last visit | ✅ | ✅ (sticky) | Keep |
| Best time, things to do, 3-day plan | ❌ | ❌ | ➕ Needs a data source (§8) |
| Log a visit (detailed: dates, rating, difficulty, GPX, photos, notes, companions, visibility) | ✅ | ✅ (9 steps, drafts, skip) | 🟡 Keep as "Log one visit with details". Compress mobile toward one scrolling sheet; keep drafts |
| Add past trips (multi-select + rough date) | ❌ | 🟡 (rough date exists, one park at a time) | ➕ Built on the existing date picker |
| Photo-library scan for past visits | — | ❌ | ➕ iOS only |
| GPX import | ✅ | ✅ | Keep |
| Bucket list | ✅ (collection) | ✅ (filter, search) | 🟡 Lives in Plans, sorted by best season |
| Trips (shared itinerary, to-dos, crew) | ❌ | ❌ | ➕ Plans → trip card |
| Passport card | ✅ (landscape, static) | ✅ (dark, static) | 🟡 Holographic: tilt, Lantern, share/export, All-time / 2026 |
| Stamps (illustrated) | ✅ | ✅ (also as post watermarks) | Keep the art. Group by year |
| Journal (year groups, visibility labels, edit) | ✅ | ✅ | Keep. Passport → Journal tab |
| Badges (32, 5 tiers, emoji) | ✅ | ✅ | Keep. Passport → Badges tab, plus a "Next badge" bar |
| In-park mode | ❌ | ❌ (location permission exists) | ➕ Mobile only |
| Appearance: Light / Dark / System + 4 themes | 🟡 (dark toggle on/off) | ✅ (Light/Dark/System) | Use Light / Dark / System on both |
| Default post visibility, blocked users, reports | ✅ | ✅ (Privacy & moderation) | Keep |
| Sign-in & security (Google, Apple, password) | ✅ (in Edit account) | ✅ (own screen) | Keep. Fine to differ by platform |
| Change email with verification code | (unconfirmed) | ✅ | Match on web |
| Default map view (designations) | ❌ | ✅ | Add to web Settings |
| Offline park data | — | ✅ | iOS only |
| Delete account, Sign out | ✅ | ✅ | Keep |

## 7. Signed-out vs signed-in

| Screen | Signed out | Signed in |
|---|---|---|
| Landing | Marketing + sign-in panel | Redirects to Discover |
| Parks, Map, Park page | Public. Top nav, bottom sign-up banner, "Been to X?" card, anonymized community ("ParkQuest member"). No match %. Status filter shows All only | Full |
| Discover, Plans, Friends, Passport | Sign-in prompt ("Your passport lives here.") | Full |
| Privacy, Terms, Support | Public | Public |

## 7b. Interests (decided Nov 26)

- **Where interests are set:**
  - "What are you into?" is no longer a chip row on Discover.
  - **New users** pick interests in onboarding step 1 of 2. Step 2 is Add past trips.
  - Everyone can edit them in **Settings → Interests**, or from the "Based on … · Edit" line under Picked for you.
- **Existing users with journal history:** infer interests from their logged activities (hiking, camping, stargazing, and so on). The first time they open the redesigned app, show a **one-time, dismissible check-in card** on Discover: "We picked Big hikes and Dark skies from your journal. Look right?" with **Looks good** and **Edit**. If they ignore or dismiss it, the inferred interests stay.
- **Users with no history:** don't ask them. "Picked for you" falls back to in-season, popular parks until enough activity builds up to infer interests.
- **Collections** sit below Picked for you as a horizontal row of 8: Dark Sky Parks, Winter-ready, Big hikes, Wildlife, Water days, Scenic drives, Under the radar, Near you. Each shows "N of M stamped". The membership lists need curating, as part of open question 2. "Near you" uses the user's location.

## 8. Open questions

1. ~~Confirm the merged mobile direction.~~ Decided Nov 26.
2. **Data for best time, things to do and the 3-day plan:** curate it for the 64, or generate it from NPS "Things To Do" plus NWS climate normals. The climate narrative is already shown on park Info.
3. **Match score:** a weighted rule (interests × park tags + season + friends)? Do interests come from onboarding, or get inferred from journal activities (camping, hiking, stargazing… are already logged)?
4. ~~Should Friends be a tab?~~ Feed stays a tab (Discover · Map · + · Feed · You).
5. ~~Show other NPS units on the passport?~~ Yes, as "+N Park Areas". They are secondary to "N of 64".
6. ~~Dark-mode values.~~ See §4. The watermark is drawn in ink color at about 0.13 opacity on dark.
7. **Admin screens:** waiting for the user to describe what each admin screen shows. Placement is decided: You → Admin on mobile, the account menu → /admin on web.
8. **Later (not in this pass):** park rankings (Letterboxd top 5 or Beli-style comparisons), a best-months-to-visit algorithm, and custom stamp art per park. See `parkquest-later-backlog.md`.

## 9. Rollout plan and build order for Claude Code (decided Nov 27)

**Ground rules:**
- **Commit as you go, without being asked (Dan, Nov 27–28).** For the v2.1 redesign work, make one commit per finished feature or fix, on the working branch, as soon as it typechecks. Don't wait for Dan to say so, and don't save everything for one big commit at the end. The session-by-session checklist is `docs/redesign-v2.1-tasks.md` in the repo.
  - **One line only:** a lowercase prefix, then a short description of what changed, in present tense, with no period and no body.
  - **Prefixes:**
    - `feat:` new feature or screen
    - `add:` new asset, data, endpoint or component with no visible feature yet
    - `restyle:` visual change only
    - `fix:` bug fix
    - `refactor:` restructure without behavior change
    - `chore:` deps, config, tooling
    - `docs:` documentation
  - **Examples:**
    - `feat: add collection page with banner and park list`
    - `restyle: replace all-caps section labels with sentence case`
    - `fix: keep log a visit dialog at fixed height`
    - `add: interests table and inference script`
  - **No AI attribution anywhere:** no `Co-Authored-By` trailer, no Claude or Claude Code credit or session links in commit messages, and no "Generated with" lines in PR descriptions.
  - **Push the working branch after each commit, without asking (Dan, Nov 28).** When a branch is ready, open a filled-in PR for Dan to review (no AI credit); merging and pushing tags still wait for Dan (repo CLAUDE.md).
- **Database changes only add things:** new tables and new nullable columns, never renames or drops. Use hand-written SQL in `apps/web/scripts/*.mjs`, run with `node`. **Never run `drizzle-kit generate`/`push`.** Local `.env.local` and Vercel preview deployments both point at the **production** database.
- **The web API is also the backend for the live app (2.0.5).** Every API change must keep old clients working: add fields and endpoints, never change or remove existing response shapes.
- Typecheck after every edit: `cd apps/web && npx tsc --noEmit -p .` and `cd apps/mobile && npx tsc --noEmit -p .`

### Phase 0: Safety net (on `main`)
**Release model (Dan, Nov 28): one launch day for web and iOS, everything tested first.** Nothing reaches `main`, which is production, until launch week. Claude never commits to `main`. Branches: `groundwork` (Phase 1), `redesign-v3` (Phases 2 and 3, branched from `groundwork`), and `chore/...` for maintenance. Full checklist: `docs/redesign-v2.1-tasks.md`.

1. Tag the current state: `git tag pre-redesign-v2.1` on `main` (push the tag only when Dan approves).
2. Keep the current App Store / TestFlight build of the live app (2.0.5) available as the rollback for iOS. On web, the rollback is redeploying the `pre-redesign-v2.1` commit in Vercel.

### Phase 1: Shared groundwork (on the `groundwork` branch, no visible UI change)
Everything here is additive and invisible to current users. It stays on `groundwork` and is tested on its Vercel preview, then merges into `main` about a week before launch (Phase 4), so App Review can test the new app against the production API. Database scripts still run against production, but only add tables and nullable columns.
1. **API and data:**
   - Interests: stored per user, plus inference from journal activities.
   - Collections: curated membership lists, plus an admin-editable banner image and description.
   - Badge fields: level, color family and line icon, replacing tier names and emoji in the UI.
   - Log drafts on the server, if they aren't already.
   - Extend signed-out redaction (`lib/redactAnonPost.ts`) to the new public surfaces: no personal status, no names inside post text.
   - Dynamic greeting lines, stored as data with their conditions.
2. **`packages/types`:** shared types for everything above.
3. **Design tokens:** one source with light and dark values for colors, type, radii and the sentence-case label rule (no all-caps tracked labels; see `parkquest-design-details.md`). Web gets CSS variables mapped into the Tailwind/shadcn theme; iOS gets a theme module. Nothing consumes them yet.

### Phase 2: iPhone and iPad (on the `redesign-v3` branch)
- Create `redesign-v3` from `groundwork`. Each screen gets its own short branch into `redesign-v3`. Merge `groundwork` (and any `main` hotfixes) into `redesign-v3` whenever they change.
- Add a second **Xcode Cloud workflow** that builds `redesign-v3` to **TestFlight internal testing only**, with a distinct build number. These builds use the same bundle ID as the live app (2.0.5), so installing one replaces the App Store app on that device. That's expected: data is server-side, and reinstalling from the App Store goes back. Don't create a separate bundle ID. Point it at the `redesign-v3` Vercel branch URL for the API, so testing never needs anything on `main`. Make sure `ci_post_clone.sh` provides the same env vars (see CLAUDE.md: a missing Clerk key once shipped a crashing build).
- **Build order:**
  1. Shell: the tab bar with real Liquid Glass and the orange + kept in the middle, native sheets, the top fade, Appearance in Settings only
  2. You / Passport: the card graphics, seal, microprint and foil stats. **Don't touch the gyroscope effect**; remove the tilt only.
  3. Badges as patches
  4. Feed PostCard fixes
  5. Explore: the Sixty-Four and context cards, interests check-in, Picked for you, collections and the collection page
  6. Park page: forecast, friends +N, disclaimer, bottom action bar
  7. Map: designation menu, Map options, controls, decluttered labels. **Don't rebuild the half sheet → full park animation or its parallax.**
  8. Log a visit sheet: both modes, the searchable park picker, the draft prompt
  9. Search, notifications, sign-in and create account, onboarding
  10. iPad: sidebar layout at ≥700pt and all orientations (`app.json`)
- Test on real devices: Liquid Glass, sheet physics, light and dark, Dynamic Island clearance.

### Phase 3: Web (same `redesign-v3` branch, about 1–2 weeks behind mobile)
- Vercel builds a **preview URL** for `redesign-v3` automatically. Production parkquest.me stays on the current design.
- **Build with shadcn/ui,** which is already in the repo:
  - `CommandDialog` for ⌘K search
  - `Dialog` for Log a visit (fixed size), Interests and onboarding
  - `DropdownMenu` for the account menu opening above the profile row, and for the designation menu
  - `Popover` for notifications and Map options
  - `AlertDialog` for the draft prompt
- **Build order:**
  1. Shell: the sidebar with Passport / Journal / Badges, the account menu, ⌘K
  2. Explore and collection pages
  3. Park page and the map park panel
  4. Passport and badges
  5. Feed
  6. Log a visit dialog
  7. Public signed-out pages (park, parks list, map, contact, terms and privacy), with redaction checked against the API, not just the UI
  8. Sign-in and create account

### Phase 4: Launch
1. Final pass on both platforms against `parkquest-design-details.md` and `parkquest-interactions-to-keep.md`.
2. About a week before launch, merge `groundwork` into `main` (backend only; the live web and app look the same).
3. Submit the iOS build from `redesign-v3`, pointed at the production API, with **"Manually release this version"** selected.
4. On launch day: merge `redesign-v3` into `main` with a merge commit, not a squash, so the history stays readable (web goes live), then press Release in App Store Connect.
5. Keep `pre-redesign-v2.1` and the previous app build available for at least two weeks.

**Not chosen, and why:** a feature flag on `main` (a per-user Clerk metadata `redesign: true`) avoids one large merge at the end, but every screen would exist twice in the code until launch. For a mostly visual redesign that touches every screen, the integration branch is simpler. Flags are still the right tool for individual post-launch features.
