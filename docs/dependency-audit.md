# Dependency audit (session 0b)

Branch `chore/deps`, audited 2026-11-28 at `58cefa8`.

## Result

**124 advisories down to 15, and 71 high down to 5.** Web production dependencies went from 5 to 0. Nothing here is live until `chore/deps` is merged (web) and a new iOS build ships.

| | Before | After |
|---|---|---|
| All advisories | 124 | 15 |
| High | 71 | 5 |
| Web, production dependencies | 5 | 0 |
| Web, dev dependencies | 27 | 1 |
| Mobile, all dependencies | 119 | 14 |

## Summary of the original audit

There were 124 advisories: 71 high, 38 moderate, 15 low, none critical. Only 5 were in code the web app runs in production. Most of the rest were in build tools (Expo CLI, Metro, Tailwind, ESLint) that never reach users.

Source: `pnpm audit`, with each package traced back to its app through `pnpm-lock.yaml`. `pnpm audit` on its own lists only one route per package, so it misses some web exposure (`js-cookie`, for example). The totals match Dependabot's count of 124 (71 high). Its alert list wasn't read directly, because that needs a GitHub login.

| Where | Advisories | High |
|---|---|---|
| Web, production dependencies | 5 | 3 |
| Web, dev dependencies | 27 | 19 |
| Mobile, all dependencies (mostly build tools) | 119 | 69 |

An advisory that affects more than one place is counted in each, so the rows add up to more than 124. `pnpm audit` also prints a total of 128, because it counts some advisories once per installed version.

## Flagged before any updates

### In code that runs for users

| Package | App | Severity | Fixed in | Notes |
|---|---|---|---|---|
| `effect` 3.17.7 | Web | 2 high | 3.22.1 | Comes from `uploadthing`, which pins this exact version. One advisory lets `AsyncLocalStorage` data leak between requests under load. `/api/uploadthing` calls Clerk's `auth()` in that code. Neither app calls the route, but it's public. |
| `@effect/platform` 0.90.3 | Web | 1 moderate | 0.97.1 | Comes from `uploadthing` (exact pin). |
| `js-cookie` 3.0.5 | Both | 1 high | 3.0.7 | Comes from Clerk. |
| `fast-xml-parser` 5.7.3 | Web | 1 low | 5.12.0 | Comes from the AWS SDK. |
| `@clerk/clerk-expo` 2.19.31 | Mobile | 1 high | 2.19.36 | Authorization bypass when organization, billing or reverification checks are combined. A search of both apps found none of these checks. |
| `decode-uri-component` 0.2.2 | Mobile | 1 high, 1 moderate | 0.5.1 | Comes from `expo-router`, through `query-string`. |
| `nanoid` 3.3.12 | Mobile | 2 high | 3.3.18 | Comes from React Navigation and `expo-router`. Also used by PostCSS in both apps' build tools. |
| `stream-json` 1.9.1, `uuid` 8.3.2 | Mobile | 4 moderate | 3.6.0, 11.1.1 | Come from Clerk's Solana wallet dependencies. Not confirmed to be in the app bundle. |

### In build and development tools

| Package | App | Severity |
|---|---|---|
| `@xmldom/xmldom` 0.8.13, 0.9.10 | Mobile | 19 high, 4 moderate |
| `brace-expansion` 1.1.14, 2.1.0, 5.0.6 | Mobile, web dev | 15 high, 3 moderate |
| `node-forge` 1.4.0 | Mobile | 8 high, 7 moderate, 6 low |
| `js-yaml` 3.14.2, 4.1.1 | Mobile, web dev | 6 high, 2 moderate |
| `undici` 6.25.0 | Mobile | 5 high, 7 moderate, 3 low |
| `ws` 6.2.3, 7.5.10, 8.20.1 | Mobile | 3 high |
| `browserslist` 4.28.2 | Mobile, web dev | 2 high |
| `image-size` 1.2.1 | Mobile | 2 high |
| `postcss` 8.4.49, 8.5.15 | Mobile, web dev | 2 high, 2 moderate |
| `compression` 1.8.1 | Mobile | 1 high |
| `source-map-js` 1.2.1 | Mobile, web dev | 1 high |
| `fast-uri` 3.1.7 | Mobile | 3 moderate, 2 low |
| `esbuild` 0.18.20, 0.28.0 | Web dev, mobile | 1 moderate, 1 low |
| `postcss-selector-parser` 6.1.2 | Mobile | 1 moderate, 1 low |
| `glob` 13.0.6 | Mobile | 1 moderate |
| `minimatch` 9.0.9, 10.2.5 | Mobile, web dev | 1 moderate |
| `uuid` 7.0.3 | Mobile | 1 moderate (same advisory as `uuid` 8.3.2 above) |
| `@babel/core` 7.29.0 | Mobile, web dev | 1 low |

## What changed

- **Web:** Next.js 16.4.6, React 19.2.9, Clerk 6.39.9, plus patch and minor updates to the other web packages.
- **UploadThing removed:** the `/api/uploadthing` route, its config, an unused copy of the route in the root `src/`, both packages and their two `turbo.json` variables. This removes `effect` and `@effect/platform`, so there's no override. No iOS release point checked from 1.0.3 to 2.1.0, nor the current code, uses it. The only mention ever found in the mobile code was a TODO comment, removed before 1.0.3. Photos go through `/api/upload`.
- **`@hookform/resolvers` removed:** web never imported it.
- **Park image sync:** `postbuild` now updates `parks.image_url` only when `VERCEL_ENV` is `production`. Preview and local builds skip it, and running the script by hand works as before. `turbo.json` includes `VERCEL_ENV` in the build cache key, so a production build can't reuse a cached preview build and skip the sync.
- **React types:** limited to 19.2.x in the root override and web. With 19.3, web and mobile used different versions, which broke the web typecheck and build. The 19.2 types also match the React version web runs.
- **Mobile:** Expo 54.0.38 and Clerk 2.20.0, plus NativeWind, React Query and Babel. Only four pods changed: Expo, EXConstants, ExpoAsset and ExpoFileSystem. React (19.1.0), React Native (0.81.5), worklets (0.5.1) and the three patched packages didn't change.
- **Indirect packages:** vulnerable ones were updated within the ranges their parent packages allow.
- **Shared:** Turbo 2.11.13.
- **Release age:** installs used a 7-day minimum release age (`--config.minimum-release-age=10080`), a per-command setting that isn't saved in the repo.

## Checks

| Check | Result |
|---|---|
| Typecheck, both apps | Pass |
| `pnpm install --frozen-lockfile` | Pass |
| Web build (`pnpm build`) | Pass. The only route missing compared with before is `/api/uploadthing`. The park image sync was skipped. |
| Park image sync check | Skips when `VERCEL_ENV` is unset, `preview` or `development`. Continues for `production` and for runs by hand. Tested with no database available. |
| Built web app, signed out (all changes) | The pages and API routes tried respond. `/api/uploadthing` returns 404, and a signed-out upload to `/api/upload` returns 401. Signed-in uploads weren't tested. |
| iOS Debug build, iPhone Air simulator (iOS 26.5) | Builds and launches to the signed-out landing screen, with no crash. Signed-in screens weren't tested. |
| iOS Release build | **Not tested.** The project blocks local Release builds that use a `pk_test_` Clerk key, so this needs Xcode Cloud. |
| ESLint (web) | 57 errors and 59 warnings, the same as before the updates. |

## Still flagged (15)

| Package | App | Severity | What's blocking the fix |
|---|---|---|---|
| `postcss` 8.4.49 | Mobile build tools | 2 high, 2 moderate | Expo SDK 54's Metro config holds it at 8.4.x |
| `image-size` 1.2.1 | Mobile build tools | 2 high | Metro 0.83 needs 1.x; the fix is in 2.x |
| `decode-uri-component` 0.2.2 | **Mobile, runs in the app** | 1 high, 1 moderate | `query-string` 7 needs 0.2.x; the fix is in 0.5.1 |
| `stream-json` 1.9.1, `uuid` 8.3.2 | Mobile | 4 moderate | Clerk's Solana dependencies (`jayson`) need these majors. Not confirmed to be in the app bundle. |
| `glob` 13, `minimatch` 9 and 10 | Mobile build tools | 2 moderate | The fixes are new majors; Expo's tools need the current ones |
| `esbuild` 0.18.20 | Web dev tools | 1 moderate | An old dependency of `drizzle-kit` |

## For Dan

### To do

1. **After merging:** check the production build log for `Updated N parks`. If it says `Skipping park image sync (VERCEL_ENV=unset)`, turn on "Automatically expose System Environment Variables" in the Vercel project settings. Otherwise the sync won't run in production.
2. **After the merge is live:** delete `UPLOADTHING_TOKEN` and `NEXT_PUBLIC_UPLOADTHING_APP_ID` from Vercel if they're there, and revoke the token in UploadThing.
3. **Check which iOS version is live.** The checklist says 1.0.3, which matches `app.json`, but the Xcode project says 2.1.0. The code at the 1.0.3 version bump uploads photos through `/api/upload/presign`, which isn't in the web app now and wasn't before this branch either. Newer versions use `/api/upload`.

### Major upgrades

| Upgrade | Notes |
|---|---|
| Expo SDK 54 to 58 | Includes React Native 0.81 to 0.88 and matching versions of React, Reanimated, worklets, Gesture Handler, Screens and the other native modules. Best chance of clearing the Metro and Expo advisories; run the audit again afterwards. The three patches need to be redone or dropped. |
| Clerk Core 3 | `@clerk/clerk-expo` is deprecated and replaced by `@clerk/expo`. Web goes from `@clerk/nextjs` 6 to 7. Plan the two together. |
| TypeScript 5 to 7, ESLint 9 to 10, `@types/node` 20 to 26, `@babel/core` 7 to 8 | Development tools. The installed ESLint 9 is marked deprecated. |
| `lucide-react` 0.562 to 1.x, `react-day-picker` 9 to 10 | Web UI, so check the affected screens. |
| `svix` 1 to 2, `web-push` 3 to 4, `dotenv` 17 to 18, `@vercel/analytics` 1 to 2 | `svix` verifies Clerk webhooks, so test sign-ups after updating it. |
| Mobile Tailwind 3 to 4 | Check that NativeWind supports it first. |

### Smaller updates held back

- **React 19.3 (web):** a minor update, but its types are what broke the web build. Plan it with the Expo upgrade.
- **Native modules:** `react-native-maps`, `@react-native-menu/menu`, the slider, the segmented control and Sentry have newer versions. The current ones are exact pins or match SDK 54, and none of these packages is flagged itself. Test them on a device when updating.
- **Less than 7 days old on 2026-11-28:** `maplibre-gl` 6.20.0 (check the maps in a browser after updating), `sharp` 0.35.6, `tar` 7.5.24, and the newest AWS SDK and Resend releases.
