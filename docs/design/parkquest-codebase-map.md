# ParkQuest: codebase map for the v2.1 redesign handoff

Repo: `danglorioso/parkquest` (pnpm + turbo monorepo). Snapshot: `26d6092`, Nov 23, 2026. Read the repo's `CLAUDE.md` first. It covers typecheck commands, the production database warning, Liquid Glass gotchas, and the commit and push rules.

- `apps/web`: Next.js App Router on Vercel. Its API routes are also the mobile app's backend.
- `apps/mobile`: Expo / React Native on iOS (Xcode Cloud → TestFlight). Android comes later.
- `packages/types`: shared `@parkquest/types`.

## Screen → file map

| Screen | Mobile (`apps/mobile/app/…`) | Web (`apps/web/src/app/…`) |
|---|---|---|
| Landing / auth | `(auth)/login.tsx`, `sign-in.tsx`, `sign-up.tsx` | `page.tsx` (landing), `sign-in/[[...sign-in]]`, `sign-up/[[...sign-up]]`, `onboarding/username`; `components/AuthHeroLayout.tsx` |
| Feed | `(tabs)/feed/index.tsx`, `feed/post/[id].tsx` | `feed/` |
| Map | `(tabs)/map.tsx` (+ `components/MapDetailsSheet.tsx`, `ParkTypeMenu.tsx`) | `map/`; `components/desktop/MapLeftPanel.tsx`, `MapRightPanel.tsx`, `MapParkTypesControl.tsx`, `MapLabelsControl.tsx` |
| Parks list | `(tabs)/parks/index.tsx`, `parks/designation/[key].tsx` | `parks/` |
| Park profile | `park/[id].tsx` (3,300 lines: hero collapse, sections, community) | `parks/[park_code]/` |
| Log a visit | `(modals)/log-visit.tsx` (+ `MonthYearWheel.tsx`, `lib/drafts.ts`, `lib/gpx.ts`) | `components/LogVisitModal.tsx`, `visits/` |
| Profile / passport | `(tabs)/profile/index.tsx`, `badges.tsx`, `friends.tsx`, `journal/` | `passport/`, `profile/[username]/`, `badges/`, `journal/`, `friends/`, `bucket/` |
| Passport share | `passport-share.tsx` (+ `PassportExportCard.tsx`, `PassportFace.tsx`, `HolographicShine.tsx`) | (`components/desktop/HolographicShine.tsx` exists) |
| Other users | `u/[username].tsx`, `user/[id].tsx`, `p/[id].tsx` | `u/[username]/`, `p/[id]/` |
| Settings | `profile/edit.tsx`, `profile/security.tsx`, `profile/moderation.tsx` | `settings/`, `components/EditProfileDialog.tsx`, `delete-account/` |
| Planner (trips) | — | `planner/` (+ `components/PlannerMap.tsx`), which the v2.1 redesign's **Plans** builds on |
| Support / legal | — | `support/`, `privacy/`, `terms/` |
| **Admin** | `admin/index, reports, users, posts, visits, badges, parks` (+ `components/AdminMenu.tsx`). Entry: a button at the bottom of Profile, shown when `user.publicMetadata.role === 'admin'` (`(tabs)/profile/index.tsx` ~L1117) | `/admin`: `admin/page.tsx` (dashboard), `reports`, `users`, `posts`, `visits`, `badges`, `parks` (sync, editor, stamp glyphs), `notifications` (Broadcast), `activity`, `email-health`. Guarded by `requireAdmin()` (`lib/admin.ts`); API under `api/admin/*` |
| Moderation (user side) | `lib/blocking.ts`, `profile/moderation.tsx` | `api/blocks`, `api/reports`, `lib/blocks.ts`, `lib/reportedContent.ts` |

**v2.1 redesign scope for admin:** it stays functionally as is and gets a token and theme refresh only. Keep the "ADMIN" pill and the tab nav (Dashboard · Reports · Users · Posts · Visits · Badges · Parks · Broadcast), the red "N unaddressed reports" banner, and the report cards with Open / Dismissed / Actioned filters and Dismiss / Remove content / Ban user actions. On mobile, the entry stays at the bottom of You. (Superseded on web by the Nov 27 v2.1 admin redesign in `parkquest-design-details.md` → Web admin.)

## Existing components the v2.1 redesign should reuse (don't rebuild)

- `PostCard.tsx` (both platforms) and `PassportWatermark.tsx` (both): the approved post card with the stamp watermark.
- `ParkStamp.tsx` (both): the illustrated stamp art. Parks with a full stamp show that instead (`park_stamps`, uploaded in Admin → Parks, `FullStamps.tsx`).
- `HolographicShine.tsx` (both), `PassportFace.tsx`, `PassportExportCard.tsx`: the holographic passport already has building blocks. Extend these for the redesigned passport instead of starting over.
- `MapDetailsSheet.tsx`: the half-sheet to full-screen park interaction (see `parkquest-interactions-to-keep.md` §1).
- `MonthYearWheel.tsx`, `lib/drafts.ts`: the rough-date picker and log drafts, which "Add past trips" builds on.
- `FloatingTabBar.tsx`, `GlassIconBg.tsx`, `GlassScrubTabs.tsx`, `GrowTouchable.tsx`, `HeaderBlurFade.tsx`, `lib/glass.ts`: the current Liquid Glass layer.
- `ParkTypeMenu.tsx` / `MapParkTypesControl.tsx`: the designation picker (shared DesignationPicker).
- Web desktop shell: `components/desktop/DesktopShell.tsx`, `DesktopHeader.tsx`, `GlobalSpotlight.tsx` (⌘K).
- Tokens today: mobile `lib/palette.tsx` (`STATIC`, `dyn`) and `lib/parkColors.ts`; web `components/ThemeProvider.tsx`. This is where the shared token file from the sync spec §4 would come from.

## Liquid Glass (iOS first, Android later)

Owner direction: **use Liquid Glass everywhere it fits, so the app feels native to iOS 26.**

What exists:
- `expo-glass-effect` (`GlassView`, `GlassContainer`, `isLiquidGlassAvailable()`), wrapped in `lib/glass.ts` with fallbacks for Expo Go and older dev clients.
- Used today in the tab bar (with a press-and-hold droplet bubble), park hero buttons, feed, profile, the lightbox and `GrowTouchable`.

Where the v2.1 redesign should use glass:
- **Tab bar:** match the iOS 26 system pattern. The tabs sit in one glass capsule, the selected tab is a raised glass lens, and **search is a separate circular glass button** to the right of the bar (like Apple Music). The orange + FAB stays as the one colored element.
- **Floating controls over maps and photos:** map search, designation picker, zoom, home and locate; the park hero's ✕, bookmark, check, share and ⋯; the passport's share and Lantern. Use `glassEffectStyle="clear"`.
- **Sheets and menus:** the park half sheet's header strip, the ⋯ popovers (Report / Block), the search and notifications sheets, and segmented controls (You / Everyone, Info / Community, All-time / 2026).
- **Sticky bars:** Log a visit + bookmark, and the collapsed park header (glass over the blurred hero).
- **Not glass:** content cards (PostCard, ParkCard, sections). They stay as solid surfaces so text stays readable and the glass layer reads as "controls float above content".

Rules (from the repo's CLAUDE.md):
- Sibling glass views only blend inside a shared `GlassContainer`.
- Set `borderRadius` on the `GlassView` itself.
- Use `"clear"` over photos and `"regular"` over flat surfaces.
- Don't put `DynamicColorIOS` inside Reanimated styles.

Fallbacks:
- **Android / older iOS:** `expo-blur` plus a translucent fill from the theme token, using the same shapes and radii.
- **Web:** `backdrop-filter: blur(20px) saturate(1.4)` with a 0.5px inner highlight border. Web echoes glass on its floating map controls, the sticky park header and popovers, but not on the sidebar.

## Things to verify before building

- Count constants: `/63` appears on other users' profiles, `/64` elsewhere, and `/323` on the web Quest widget. Grep for them and centralize.
- The park profile tab split (Info / Community) vs. the single scroll: both appear in recordings. Check `park/[id].tsx` for the current behavior.
