# Dependency audit (session 0b)

Branch `chore/deps`, audited 2026-11-28 at `58cefa8`.

## Summary

There are 124 advisories: 71 high, 38 moderate, 15 low, none critical. Only 5 are in code the web app runs in production. Most of the rest are in build tools (Expo CLI, Metro, Tailwind, ESLint) that never reach users.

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
