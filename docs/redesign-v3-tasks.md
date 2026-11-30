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
- [ ] **7. Emails**
  - [x] Rebuild the 5 templates (verification code, password reset, change-email confirm, change-email heads-up, welcome), each light and dark, as files in the repo
    - Clerk has no separate template for change-email codes. `verification_code` is the only one for codes other than password reset, and it can't tell why a code was requested. Write one version that works for sign-in, sign-up and changing an email, so this becomes 4 templates.
    - The heads-up is Clerk's `primary_email_address_changed`. Its variables are the app's details and `new_email_address`, with no time or place.
    - Both code templates can use `requested_from` and `requested_at`. Check a real email before using `requested_from`: the design never shows an IP address.
  - [ ] Send a test of each to Dan's address only
  - [x] Don't change the Clerk templates yet: Clerk sends to every live user immediately. Updating them in Clerk is a launch-day step (session 45).

## Phase 2: iPhone and iPad (on `redesign-v3`, tested on TestFlight internal)

- [ ] **8. Branch and builds**
  - [ ] Create `redesign-v3` from `groundwork` and push it
  - [ ] Set the version to 3.0.0 on `redesign-v3`, so every internal TestFlight build shows as 3.0.0 with build numbers counting up (`chore: set version to 3.0.0`). Leave the unreleased 2.1.0 on `main` alone.
    - Change both `MARKETING_VERSION` lines in the Xcode project and `version` in `app.json`.
    - Edit Profile (`apps/mobile/app/profile/edit.tsx`) reads its version and build from `app.json`, so it shows 1.0.3 (58) whatever the real version is. Read the installed app's real numbers from `expo-application` instead (it's already a dependency).
    - Let Xcode Cloud number the builds. Check that each new 3.0.0 build has a higher number than the last, and that TestFlight and Edit Profile show the same version and build.
  - [ ] Point v3 redesign builds at the `redesign-v3` Vercel branch URL for the API (an env var set in `ci_post_clone.sh` for this workflow only). Check the preview's Deployment Protection and Clerk setup let the app through.
  - [ ] Second Xcode Cloud workflow → TestFlight internal only, distinct build number. Check `ci_post_clone.sh` env vars (Clerk key). Dan does the Xcode Cloud UI steps; Claude writes the instructions.
- [ ] **9. Brand on device**
  - [ ] App icon 1c in `app.json` (all sizes)
  - [ ] Sunrise launch screen: static splash + animated overlay (sun rise and glow), center-out mask reveal exit kept
- [ ] **10. Shell**
  - [ ] Tab bar with real Liquid Glass, the orange + in the middle
  - [ ] Top fade, native sheets
  - [ ] Appearance moves to Settings only
- [ ] **11. You / Passport, part 1**
  - [ ] Passport card graphics, seal, microprint, foil stats
  - [ ] Remove the tilt only. **Don't touch the gyroscope effect.**
- [ ] **12. You / Passport, part 2**
  - [ ] Stamps grid
  - [ ] Stamp lightbox (date visited, journal entries, open park page)
- [ ] **13. Badges**
  - [ ] Badges as patches (level, color family, line icon)
  - [ ] Draw the 14 line icons that aren't in the design: `mesa`, `bridge`, `island`, `palm`, `flower`, `gator`, `volcano`, `lizard`, `bat`, `tree`, `car`, `house`, `ridge`, `medal`
  - [ ] Dan: check the grid, since 19 of the 32 badges are green
  - [ ] Badge lightbox
- [ ] **14. Feed**
  - [ ] PostCard fixes
  - [ ] Post menu restyle (Log a visit here / Add friend / Report post / Block user, red destructive items)
- [ ] **15. Other people's profiles**
  - [ ] Person screen from the profile endpoint
  - [ ] Hide the mutual-friends line when there are none
  - [ ] Profile menu (Share passport / Report user / Block user), private-profile state
- [ ] **16. Friends**
  - [ ] Friends screen, pull to refresh
  - [ ] Swipe to unfriend + confirm alert
- [ ] **17. Explore, part 1**
  - [ ] Sixty-Four card and context cards
  - [ ] Greeting rotating from the data endpoint
- [ ] **18. Explore, part 2**
  - [ ] Interests check-in
  - [ ] Picked for you
  - [ ] Collections row + collection page
- [ ] **19. Park page**
  - [ ] Forecast, friends +N, disclaimer
  - [ ] Bottom action bar
- [ ] **20. Map**
  - [ ] Designation menu, Map options, controls, decluttered labels
  - [ ] Offline pill (data from N hours/days ago)
  - [ ] **Don't rebuild the half sheet → full park animation or its parallax.**
- [ ] **21. Location primer**
  - [ ] Primer before the system prompt: Parks "Nearest" sort and the map locate button
  - [ ] Denied state handled
- [ ] **22. Log a visit**
  - [ ] Sheet, both modes
  - [ ] Searchable park picker
  - [ ] Draft prompt
- [ ] **23. Logging moments**
  - [ ] Stamped moment after logging
  - [ ] Badge-earned moment (the new one, replacing the old)
- [ ] **24. Search and notifications**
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
  - [ ] Sign-in & security
  - [ ] Privacy & moderation
    - Dan: first decide whether to keep private accounts or only a default with per-post changes (see "Decide: private accounts" in `parkquest-later-backlog.md`). If they stay, the switch must say that only friends will see Public posts.
    - The Private profile switch saves `privacy.private_profile` with `PUT /api/preferences`. "Suggest me to others" and "Show friends my activity" still need a saved setting and code that follows it.
- [ ] **28. Settings, part 2**
  - [ ] Notifications (new)
  - [ ] Change email (multi-step)
    - Clerk's "Primary email address changed" email is on in the test instance. Change a test account's email there and check that the old address gets it. If it doesn't, add a server step that sends the heads-up.
    - Clerk can ask people to confirm it's them before changing an email. Handle that step.
  - [ ] Offline data
  - [ ] Default map view
- [ ] **29. iPad, part 1**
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
- [ ] **34. Park page and map park panel**
  - [ ] Notifications (`Popover`), Map options (`Popover`)
- [ ] **35. Passport and badges**
  - [ ] Passport, badge lightbox, stamp lightbox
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
  - Nothing sends the welcome email yet. Decide when it should go out, then send it once per new account with `welcomeEmail()` and the real counts.
- [ ] **41. Admin, part 1**
  - [ ] Admin shell: gold admin accent, sticky "Admin mode" bar, Exit admin
  - [ ] Dashboard: tiles with comparisons, Needs attention, funnel, heatmap, 12-month calendar, top parks, new people, latest activity
- [ ] **42. Admin, part 2**
  - [ ] Activity (god-view log), Users, Posts, Reports
- [ ] **43. Admin, part 3**
  - [ ] Parks, Badges, Visits, Broadcast, Email, collections editor

## Phase 4: Launch

- [ ] **44. Final pass**
  - [ ] Both platforms against `parkquest-design-details.md` and `parkquest-interactions-to-keep.md`
  - [ ] Reminder: App Store screenshots (from `parkquest-up-next.md`)
- [ ] **45. Launch week** (Dan-led; Claude writes the steps and checks each one)
  - [ ] **About a week before:** merge `groundwork` into `main` (backend only: new endpoints, data and tokens; the live web and app look the same). Check parkquest.me and the live app (2.0.5) still work.
  - [ ] Build the release from `redesign-v3` pointed at the production API, and submit it for App Review with **"Manually release this version"** selected, so approval doesn't publish it
  - [ ] Once approved, pick the launch date
  - [ ] **Launch day:** merge `redesign-v3` into `main` with a merge commit (web goes live), update the email templates in Clerk, then press Release in App Store Connect
    - Custom email templates need Clerk Pro. Check the plan well before launch day.
    - First check that https://www.parkquest.me/email/app-icon.png loads, and save a copy of each current template.
    - Update each one through Clerk's API with its file in `apps/web/emails/clerk/`. The files are regular HTML, and Clerk's docs don't say the dashboard editor accepts that. Claude writes the exact commands, and Dan runs them.
    - Check that each sender is right and that replies go to support@parkquest.me. Then request a sign-in code and a password reset code on Dan's account, and check that each arrives and works. If one doesn't, put its saved copy back.
  - [ ] Check web and a fresh App Store install; keep `pre-redesign-v3` and the build of the live app (2.0.5) for two weeks as the rollback
  - [ ] After launch, delete the backup-before-badges Neon branch (`backup-before-badges-2026-11-28`). Keep it until then.
  - [ ] After launch, delete the backup-before-post-links Neon branch (`backup-before-post-links-2026-11-29`). Keep it until then.
  - [ ] Once most people have 3.0.0 (check App Store Connect), Dan says when to start sharing random post links. Set `SHARE_RANDOM_LINKS` to `true` in `apps/web/src/lib/postLinks.ts` and deploy. It doesn't need an app update. Version 2.0.5 shows "Post not found" for these links.

---

**Later, not in this plan:** first-run empty states, edit/delete visit, shared post page, passport share image, OG previews (see `parkquest-up-next.md`). Design these before building.
