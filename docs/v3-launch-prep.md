# v3 launch prep

For Dan. Written Dec 11, 2026, during session 44 (final pass). It covers what the checks found, the decisions only you can make, feature ideas worth adding before release, a marketing plan and the App Store screenshot plan. Line numbers are from `redesign-v3` on Dec 11 and will drift.

## 1. Open pull requests, in merge order

| PR | Branch → base | What it does |
|---|---|---|
| #25 | `redesign-v3-ipad-design-sidebar` → `redesign-v3` | iPad sidebar from the design (logo, search, Log a visit, counts, Your passport, account footer) |
| #26 | `redesign-v3-version-2-1-0` → `redesign-v3` | Version 2.1.0 everywhere (session 53) |
| #27 | `redesign-v3-whats-new` → `redesign-v3-version-2-1-0` | "What's new" sheet after updating (stacked on #26; merge #26 first) |
| #28 | `redesign-v3-share-cards` → `redesign-v3` | Share cards, v3.1 web icons, sitemap (session 52) |
| #29 | `chore/crawler-files-public` → `main` | Live fix: robots.txt and sitemap.xml redirect search engines to the home page today |
| #30 | `redesign-v3-web-fixes` → `redesign-v3` | Signed-out web on phones, long names, wording (session 51) |
| #31 | `redesign-v3-sun-arc` → `redesign-v3` | Launch screen sun arc and sign-in lake ripples (sessions 54 and 55) |
| #32 | `redesign-v3-launch-prep` → `redesign-v3` | This document, one-line names in likes and companion search, trending stamp color fix |
| #33 | `chore/deps-dec` → `main` | Dependency refresh within current ranges (your call whether it goes live before launch) |

#29 and #33 are the only ones that change the live site. The rest wait for the v3 launch. #28 and #26 both touch the checklist near session 52/53; if GitHub shows a conflict on whichever merges second, it's only in `docs/redesign-v3-tasks.md`.

## 2. What the checks found

### Fixed (in the PRs above)

- Search engines couldn't read `/robots.txt` or `/sitemap.xml` on the live site: the middleware sent signed-out visitors to `/` (PR #29, also in #28).
- Shared links to parks, profiles and collections showed the generic card; park titles read "Yellowstone National Park - ParkQuest | ParkQuest" (PR #28).
- Browsers without WebGL2 (older devices, some locked-down browsers) crashed the whole web park page and map, because maplibre threw inside a React effect. Both maps now stay blank instead (`components/ParkMiniMap.tsx`, `components/USAMapGL.tsx`, PR #30).
- Signed-out park page and parks list were squeezed on phones; Safari's toolbar covered the bottom of full-height pages; long @usernames overflowed (PR #30).
- The app's likes list and companion search let long names wrap onto extra lines; now one line with an ellipsis (this branch).
- Web, dark mode: the notification prompt ("Stay in the loop") had a fixed cream background under dark-mode text, so it was unreadable. It now uses the theme's surface color (`components/desktop/PushPermissionPrompt.tsx`, this branch).
- Web, phones: the Badges grid stayed six columns wide, so patches overlapped and names ran into each other ("Homecoming" over "Cross Country"). It now drops to three columns (`components/badges/BadgeGrid.tsx`, `app/badges/page.tsx`, this branch).
- Web, phones: the passport card's "National Parks" and "Park Areas" labels touched. Their letter spacing tightens below 520px (`components/passport/PassportCard.tsx`, this branch).

- Web: the sidebar's Journal and Badges counts were kept for the browser tab, not the account, so after signing out and in as someone else the sidebar showed the first account's counts until a new tab. They're kept per account now (`components/desktop/DesktopShell.tsx`, this branch).
- Web Explore never used the "One more for {badge}" greeting, which outranks the season in the design and which the app shows. It does now, from the sidebar's once-a-session badge check (`lib/nearBadge.client.ts`, this branch).
- "1 photos" in the journal header (app and web) and "1 parks remaining" on the web feed. The web journal's eyebrow said "COLLECTIONS" in tracked capitals; it says "Your passport" like the Passport and Badges pages (this branch).
- Web Feed had only All / Visits / Badges. The sync spec gives it the app's toggles: it now has Everyone / Friends and a Firsts filter, with the same rules as the app (`app/feed/page.tsx`, this branch).
- Empty states: your own web profile said "Tom hasn't stamped any National Parks yet" to you; it now says "You haven't…". The web journal's empty line now matches the app ("Each visit you log becomes an entry here."). The app's Settings group above Profile / Email / Sign-in was also titled "Profile"; it's "Account" now, as on the web (this branch).
- App: iPads were asked for notification permission but never registered for push, so they got none (`app/_layout.tsx`, this branch).

### Checked Dec 11, nothing wrong

- **Small iPhones, light and dark:** every main screen on an iPhone SE (375 × 667 pt, iOS 26.5): sign-in, Explore, Map, Feed, You, Badges, Visits, a park page, Add past trips, Your stats, Settings, Notifications, Share your passport. Nothing cut off or covered. This also stands in for the iPhone Duo's cover screen (`docs/design/iphone-duo.md`).
- **Drafts per account (session 46):** on iPhone and web, a second account sees none of the first account's drafts, and the first account gets them back on both platforms.
- **Web, dark mode, desktop and phone:** Explore, Feed, Friends, You, Journal, Badges, Settings and a profile. Apart from the three fixes above, nothing is cut off. The stamp pages stay cream in dark mode on purpose (they're passport paper, with their own ink colors).

### Still open

- **Canonical host.** `parkquest.me` redirects to `www.parkquest.me`, but `metadataBase` (`apps/web/src/app/layout.tsx:25`), the sitemap and `robots.ts` all say `parkquest.me`. Search engines prefer sitemap URLs on the sitemap's own host. Either make `parkquest.me` the primary domain in Vercel (no code change) or switch those three to `www`. Apple's link check follows the redirect, so universal links are fine either way.
- **The `redesign-v3` web preview is blank** because it runs the live Clerk keys, which only work on parkquest.me. To review web before launch: run it locally, or add a branch domain like `v3.parkquest.me` in Vercel.
- **iPad:** landscape and Split View are untested with the new sidebar. The map sits beside the sidebar; the design's full-bleed map under the glass is a follow-up (`docs/design/parkquest-later-backlog.md`).
- **Launch screen glow size:** v3.1 §3.1.9 says radius 16; the launch image uses 17 at 1.15×. The app keeps the launch image's size so the first frame matches. Say if you want 16 (it means re-rendering the native image too).
- **Not checked in a browser or device:** iPad in dark mode and landscape, Reduce Motion for the new animations, 120fps on a ProMotion phone.
- **Journal or Visits?** The app's journal list is titled "Visits" (your rename, Sept 15: `apps/mobile/app/(tabs)/profile/_layout.tsx:22`, `journal/index.tsx:100`), but the You tabs, the web page and the web sidebar all say "Journal". Pick one name.
- **Session 44's full design comparison** (every screen on iPhone, iPad and web against `parkquest-design-details.md`) hasn't been done end to end. The Dec 10 checks and this pass covered signed-out web, share links, names and the launch animations. A device pass with you on TestFlight is the fastest way to finish it.

## 3. Decisions waiting on you

1. **Parks in several states** show only the first one (Yellowstone reads "Idaho"): web `apps/web/src/app/parks/[park_code]/page.tsx:1042`, app `apps/mobile/components/ExploreTop.tsx:198`. Every state ("Wyoming, Montana and Idaho", as the share cards already do) or the main one?
2. **Park page section order and stat row** differ: web Hours, Directions, Location, Fees with a Photos stat; app Operating hours, Location, Entrance fees, Directions with Distance. Pick one.
3. **`/u/[username]` signed out** sends people to the older `/profile/[username]` (`apps/web/src/app/u/[username]/page.tsx:22`). Keep it (then that page needs v3's rules: no Bucket list or Friends counts, "Park Areas", the lock card) or show the v3 page signed out?
4. **`/planner`** (web) has no links to it. Leave it or remove it?
5. **Explore's "Just back" and "Trip soon" cards**, the **"N% match" pill** and the **Plans tab**: each needs data nothing builds yet (trips, per-park month scores). Build before launch or leave for 2.2?
6. **Web landing scene** (session 55): build the design's night scene with the lake, ripples and passport seal, or leave the web hero as it is for now?
7. **Demo account for screenshots** (section 6): it needs visits, posts and a friend in the production database, which the live app reads. OK to create it, and under what name?
8. **iPhone Duo**, Apple's foldable (Oct 2026): layout plan in `docs/design/iphone-duo.md`. The cover screen is fine (checked at iPhone SE size, which is smaller). The inner screen is landscape, about 890 × 626 pt, and can't be tested without Xcode 27. Some layout is width-based already, but the tab bar, map side panel and launch art key on `Platform.isPad`. Your calls: whether the Duo is a 2.1.0 target, and which Xcode the v3 Xcode Cloud workflow uses.

## 4. Feature ideas before release

Ranked by value to people against effort. Each builds on something the app already does.

1. **Your year in parks** (medium effort, high value). A shareable recap card: parks stamped this year, new states, badges earned, the first and last stamp, with the passport look. A January launch lands right when people share year-in-review posts and plan the coming year. Touches: a `next/og` image route like the share cards in PR #28, a share button on You, and one query over `visits`.
2. **Passport share image** (medium, high). Already in "Later". A card of your passport for Instagram stories and Messages; every share shows the app to new people. Same image route as idea 1, so do them together.
3. **Invite link that adds the friend** (medium, high). Today Settings shares a plain download link. A personal link (`parkquest.me/i/{handle}`) that opens the app and sends a friend request turns each invite into a connection, and the feed only works with friends in it. Touches: a web route, the universal-link paths in the app-site-association file, and the app's link handler.
4. **Find parks in your photos** (medium to large, high). Already planned (session 44). It fills a new passport in a minute from photo locations, the strongest first-run moment the app could have. Needs photo library access and a new TestFlight build. The checklist's session 44 entry has the groundwork: the photo library module needs a small native patch to read locations fast, so it rides on a TestFlight build.
5. **"On this day"** (small, medium). A card on Explore when you stamped a park on this date in an earlier year, with the photo. Brings people back without a push. Touches: Explore and one visits query.
6. **Fee-free day and season reminders** (small to medium, medium). Opt-in pushes before NPS fee-free days and when a park on your bucket list is in its quiet season. The push setup and crowd data already exist; the dates need a small admin list, checked each year against NPS's published days.
7. **Home screen widget** (large, medium). Your 64 dots and the count, or a countdown to a trip. Widgets keep the app visible, but they need a WidgetKit extension in the Xcode project and Xcode Cloud, so it's a 2.2 item.

## 5. Marketing plan

### The pitch

- **One line:** Stamp a passport for every National Park you visit.
- **Two lines:** ParkQuest is a passport for America's 64 National Parks and 300+ Park Areas. Log a visit, get the stamp, earn badges, and see where your friends have been.

### Who it's for

- People working toward all 64 National Parks, who already keep lists, spreadsheets or the paper NPS passport book.
- Road-trippers and families planning their next park, who want to know when to go and what's nearby.
- Friends who travel together and want to see each other's trips without posting to everyone.

### Timing

- **First push: early to mid January.** New Year trip planning and year-in-review sharing (idea 1 makes this much stronger). If MLK Day is on NPS's 2027 fee-free list, it's a natural date for a "plan your free park day" post; check the list before planning around it, since NPS changes it.
- **Second push: National Park Week** (usually in April, with a fee-free day). Plan the App Store promotional text, a social series and a Featuring Nomination around it.
- Submit an **App Store Featuring Nomination** in App Store Connect for the 2.1.0 release and again before National Park Week.

### App Store text

- **Name** (30 max): `ParkQuest: National Parks` (25)
- **Subtitle** (30 max): `Stamp every park you visit` (26). Alternative: `A passport for all 64 parks` (27).
- **Keywords** (100 max, commas with no space after them; don't repeat words from the name or subtitle, Apple already indexes those): `passport,stamps,hiking,travel,tracker,map,badges,journal,road trip,camping,trails,NPS,checklist` (95)
- **Promotional text** (170 max, can change without a review): "New look, same passport. Chase all 64 National Parks, collect a stamp for every visit, and see where your friends have been. Now with a fresh map and park guides."
- **What's New for 2.1.0:** reuse the five lines from the in-app What's new sheet (PR #27) so the two match.
- Don't use the NPS arrowhead or say "official"; ParkQuest isn't affiliated with the National Park Service. Say so once in the description.

### Social posts that show the app

Short screen recordings work better than screenshots. One feature per post:

- The launch screen's sun rising over the emblem (it loops nicely).
- Logging a visit and the Stamped moment.
- The 64 dots filling in on the Explore card.
- The map, switching between National Parks and every Park Area.
- A park page's "When people visit" chart: "When is Zion quiet?"
- Collections: Dark Sky Parks, Big hikes, Under the radar.
- Badges as embroidered patches.
- A friend's post with "Add to bucket list".

Where: Instagram Reels and TikTok (national parks content does well there), Threads, and a personal post from you about building it.

### Press kit outline

- One-paragraph description and the one-line pitch.
- Your story: why you built it (the About section on the site has a start).
- App icon (1024px), 6–8 screenshots, a 20-second video.
- Feature list, platforms (iPhone, iPad, web), price (free), links (App Store, parkquest.me).
- Contact email and a line on privacy (private profiles, report and block).

### Invites

- The invite link (idea 3), offered right after someone's first stamp and when they open Friends with nobody in it.
- A share card after each stamp (the Stamped moment already has the look) and after each badge.
- Ask early users to add one friend they travel with, not to share widely.

### Where to reach people

Follow each community's self-promotion rules; most allow a personal "I built this" post once, or ask you to take part first.

- Reddit: r/NationalPark, r/nationalparks, r/hiking, r/roadtrip, and park subreddits (r/yosemite, r/GrandCanyon, r/Zion and similar) when you have something useful for them.
- Facebook groups for people visiting all the National Parks, and for the paper passport stamp collectors (search "National Parks passport" and "all 63/64 parks").
- National parks creators on Instagram, TikTok and YouTube, with a personal message and no ask beyond trying it.
- Show HN on Hacker News: the repo is public and the build story (Expo, Next.js, Liquid Glass, an animated launch screen) suits it.
- Product Hunt, on a weekday morning (Pacific time), with the video.

## 6. App Store screenshots

Sizes: 6.9" iPhone at 1320×2868 and 13" iPad at 2064×2752. Use a demo account with demo data: no real people's names, photos or posts (decision 7). Captions are a headline plus a short subline above the screen.

| # | Screen and state | Headline / subline | Look |
|---|---|---|---|
| 1 | Passport card on You, about 20 parks stamped | Your National Parks passport / A stamp for every park you visit | Dark |
| 2 | Explore: dusk greeting and the 64 dots card | Chase all 64 / See how far you've come | Light |
| 3 | The Stamped moment, just after logging Zion | Log a visit, get the stamp / Photos, notes and who you went with | Dark |
| 4 | Map with visited, bucket list and unvisited pins | Where you've been, at a glance / And every Park Area too | Light |
| 5 | Zion's park page: photo, "When people visit" chart, forecast | Know when to go / Crowds, weather and hours for every park | Light |
| 6 | Badges tab, a few earned | Earn badges along the way / From your first stamp to all 64 | Dark |
| 7 | Feed with a friend's Arches post and "Add to bucket list" | See where your friends go / Save their trips to your bucket list | Light |
| 8 | Collection: Dark Sky Parks | Find your next park / Collections for every kind of trip | Dark |
| 9 | Journal entry with photos | Keep every trip / A journal that's yours | Light |
| 10 | iPad: sidebar, map and park panel (iPad set only) | Plan on the big screen | Light |

Lead with 1–3: most people only see the first three. For iPad, use 10 first, then 1, 4, 5, 2, 8.

**Preview video (optional, 20–25s):** launch screen sun rising (2s) → Explore and the 64 dots (3s) → Log a visit, pick a park, add a photo (5s) → Stamped moment (3s) → passport card tilting (3s) → map zoom (3s) → friend's post, Add to bucket list (3s) → end card with the icon and "Chase all 64" (2s). Record on the simulator at full size, no audio needed.

## 7. Launch week

Session 45 in `docs/redesign-v3-tasks.md` has the steps. Before it: merge the PRs above, take one TestFlight build from `redesign-v3`, do the device pass together (iPhone and iPad, light and dark), and settle the decisions in section 3.
