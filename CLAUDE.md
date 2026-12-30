# ParkQuest — guide for AI assistants

pnpm-workspaces monorepo:

- `apps/web` — Next.js App Router on Vercel. API routes double as the mobile app's backend.
- `apps/mobile` — Expo/React Native (iOS). TestFlight builds come from **Xcode Cloud**, not local archives; `ci_post_clone.sh` must provide env vars (a missing `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` once shipped a launch-crash build).
- `packages/types` — shared `@parkquest/types`.

## Commands

- Typecheck after every edit (the project's main verification loop):
  `cd apps/web && npx tsc --noEmit -p .` and `cd apps/mobile && npx tsc --noEmit -p .`
- Web dev server: `cd apps/web && pnpm dev` (port 3000).
- End-to-end API verification: use the `apps/web:verify` skill.

## Env & secrets

- Next.js reads **only `apps/web/.env.local`** — a root-level `.env.local` is ignored by the web app.
- Local Clerk keys must be the dev instance (`pk_test_`/`sk_test_`). Live keys (`pk_live_`/`sk_live_`) belong in Vercel only; the live secret key in a local env file is an incident waiting to happen (scripts here assume dev).
- Multiline PEM values in `.env.local` must be a quoted single line with `\n` escapes; code should normalize with `.replace(/\\n/g, '\n')` since Vercel's UI stores real newlines instead.
- Vercel CLI is linked at the **repo root** (`.vercel/`). Sensitive env vars cannot be pulled back out (`vercel env pull` returns them blank).

## Database (Neon Postgres + Drizzle)

- Schema: `apps/web/src/lib/db/schema.ts`.
- **Never run `drizzle-kit generate`/`push`** — migration journal is stale and push offers destructive TRUNCATEs. Hand-write SQL in `apps/web/scripts/*.mjs` (see `create-app-store-stats-table.mjs` for the pattern) and run with `node`.
- Local `apps/web/.env.local` DATABASE_URL **is the production Neon DB** — every local script/query runs against real user data; treat deletes/updates accordingly.
- **When SQL needs Dan's OK:**
  - **Can run once Dan has been shown the SQL, without waiting for an OK or making a backup:**
    - SQL that only creates new tables or adds nullable columns, with no changes to existing rows.
    - SQL that only adds rows to tables created during the v2.1 redesign that the live app doesn't read. Once the live app reads a table, this no longer applies to it.
  - **Must wait for Dan's OK:** anything that updates, deletes or fills in existing rows, including in any table the live app uses. First make a fresh Neon backup branch, then show Dan its name, the exact SQL and the row counts.
  - If it doesn't clearly fit the first group, treat it as the second.
  - Content Dan has asked to approve, such as the park lists for collections, still waits for an OK even when the SQL doesn't.
- The neon serverless driver returns `DATE` columns as full ISO timestamps. Any query whose day-keys a client compares as strings needs `to_char(..., 'YYYY-MM-DD')` — or better, zero-fill the series in SQL (`generate_series`) so the client never builds its own keys.
- User-facing timestamps/aggregations should use `America/New_York`, not raw UTC.

## Web gotchas

- Un-awaited async work is killed when Vercel freezes the response — wrap fire-and-forget calls (push sends, etc.) in `after()` from `next/server`.
- Never redirect `www.parkquest.me` in Vercel's domain settings. The iPhone app and Clerk's webhook call www, and the app loses its sign-in on a redirect (Dec 12–18, 2026: the app sat offline for a week). Page redirects to the apex live in `lib/canonicalHost.ts`; `lib/appHealth.ts` checks for this every 10 minutes and emails support@.
- Admin surface: `requireAdmin()` (Clerk role) guards `/admin` pages and `/api/admin/*`.
- `user_profiles` rows are created reactively by `ensureUserProfile()` and proactively by the Clerk `user.created` webhook (`/api/webhooks/clerk`, needs `CLERK_WEBHOOK_SECRET` + Clerk Dashboard registration). Orphans (Clerk user, no row): `scripts/backfill-orphan-profiles.mjs`.
- Badges are one unified model: every badge is a `custom_badges` row. No built-in/custom split.

## Mobile gotchas

- `expo install` fails in this pnpm monorepo — `pnpm add` directly, and add new `expo-*` packages to `metro.config.js` `extraNodeModules`.
- `react-native-worklets` is pinned to 0.5.1 as a direct dependency (Expo Go compatibility). Don't let it float.
- `DynamicColorIOS` tokens crash inside `Reanimated`/`Animated` view styles ("Invalid color value") — dynamic colors go on an inner plain `View`.
- Animations: `useNativeDriver: true` for anything driven per-scroll-frame (transforms/opacity only — animating a layout prop forces the JS driver and stutters). Mid-animation mounting doesn't attach to native-driver animations; keep elements always-mounted and drive visibility with animated opacity.
- Never put Clerk's `getToken` in a React dependency array — an unstable identity once caused a 3.6M-invocation Vercel blowout. Use a ref.
- After adding native deps: `cd apps/mobile/ios && pod install` before archiving.
- Liquid Glass: `GlassView`s only sample each other inside a shared `GlassContainer`; set `borderRadius` on the `GlassView` itself (ancestor clips are ignored); use `glassEffectStyle="clear"` over photos, `"regular"` over flat surfaces (see `components/GlassIconBg.tsx`).

## Conventions

- **Never commit to `main`.** Every push to `main` deploys to production (parkquest.me, and the API the live iOS app uses). Work on `v2.2`, website fixes and maintenance included (see below). Only Dan merges into `main`, or says to.
- New branches always start from the latest `origin/main` (run `git fetch` first), so they include the park image sync fix. Without it, preview builds run the sync too, which can change production data.
- At the start of every session, merge `origin/main` into the working branch (`v2.2`) and push, so the rules and fixes on `main` are current. Run `git fetch` first. If the merge changes CLAUDE.md or `docs/v2.2-plan.md`, reread them before starting.
- Commit on your own, without being asked: one commit per feature or fix as soon as it typechecks. Don't save everything for one large commit.
- Push the working branch after each commit, without asking, so Vercel builds a preview. Merging and pushing tags still wait for Dan.
- **2.2 work commits straight to `v2.2`**, the way v2.1 redesign work went straight to `redesign-v3` (Dan, Dec 11): session branches with PRs can't be tried, since TestFlight builds only the release branch. **Name each update's branch `v` plus its version** (`v2.1.1`, `v2.2`): the "ParkQuest Dev (internal)" Xcode Cloud workflow builds any branch starting with `v` that changes the app (Dan, Dec 26), so nothing else should start with `v`. `v2.2` isn't live until it merges into `main`. 2.1.1 (build 499) was released on Dec 30. Batch work into one push where you can, since each push can start a TestFlight build.
- **Everything goes on the current version branch, with one PR to `main` when the update is ready to ship** (Dan, Dec 30, to cut down on PRs). That includes website, API, and admin fixes: no `chore/...` branches or PRs of their own. They aren't live until the update merges, so say so. If something can't wait (the live site or app is broken, a security fix, or data at risk), say why and ask Dan before opening a separate PR.
- **When the update is ready to ship, open its PR for Dan to review** (`gh pr create`), without being asked. Never merge it yourself. Fill it in:
  - **Title:** one line in the commit style, with a prefix (e.g. `feat: friends screen with pull to refresh`).
  - **Description**, in this order: what it does and why (2–3 sentences); what changed (bullets); how it was tested, and what wasn't; what Dan should check before merging (the Vercel preview link, a TestFlight build, specific screens); anything that changes live behavior or the production database when merged; checklist sessions or boxes it completes.
  - **No AI credit:** no "Generated with Claude Code" line, no session links, no Claude mentions. Same rule as commits.
  - If `gh` isn't signed in, push the branch and give Dan the GitHub compare link plus the title and description to paste.
- Nothing that changes live behavior happens outside git either: no Clerk dashboard edits, no Xcode Cloud or App Store Connect changes, and no database scripts beyond additive ones from the checklist, unless Dan says so.
- Flag undeployed work — a fix isn't "live" until deployed (web) or shipped through TestFlight (mobile).
- Prefer editing existing patterns over introducing new dependencies.
- **Call the current redesign the "v2.1 redesign"** in docs, code comments, commits and PRs (Dan, Dec 18; it was the "v3 redesign" before, so older commits say v3). There have been others and may be more. It was built on `redesign-v3`, merged into `main` for 2.1.0 (Dec 24) and renamed `v2.1` on Dec 25. The remote `redesign-v3` stays until Xcode Cloud's v2.1 workflow and Vercel's branch settings stop using that name. The rollback tag is `pre-redesign-v2.1`.
- 2.1.1 and 2.2 work follows `docs/v2.2-plan.md`: tick its boxes as they're done and commit the ticked file with `docs:`. (The v2.1 redesign followed `docs/redesign-v2.1-tasks.md`.)
- Commit messages are a single line describing the change, prefixed with its type: `feat:` `add:` `restyle:` `fix:` `refactor:` `chore:` `docs:` (e.g. `restyle: passport card foil and microprint`).
- Never credit Claude or Claude Code in commits or PRs: no `Co-Authored-By` trailer, no "Generated with" line, no session links.
