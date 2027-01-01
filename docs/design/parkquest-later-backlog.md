# ParkQuest: later / someday backlog

Ideas the owner wants remembered, outside the current v2.1 redesign scope. Add to this list over time.

Items picked for 2.2, the first release after the v2.1 redesign is live, move to [`../v2.2-plan.md`](../v2.2-plan.md).

## Recent decisions folded into the v2.1 redesign

- **Easy access to past trips / journal** (Nov 26, 2026):
  - Web: **Journal** is its own sidebar item under YOU, next to Passport, with the entry count shown. It opens Passport → Journal. Discover's right rail has a **"Your recent trips"** card (the last 3 visits plus "Open journal →").
  - Mobile: the merged design will mirror this. Journal is a tab on You, and Discover gets a "Your recent trips" row.
  - Ideas to consider: an "On this day" memory card, and a journal shortcut in the park page's "Your visits".
- **Drafts** stay for both the detailed log and Add past trips (one shared list via `lib/drafts.ts`). Mocked in Wanderer.
- **Comments** stay on posts: a one-line preview, an "Add a comment…" field and the full thread. Mocked in the web feed.
- **Bucket list from a friend's post:** every PostCard has an **Add to bucket list** action (it becomes "On your bucket list", or "You've been" if you've already visited). The save remembers its source, and Plans shows "Saved from Katherine's post". Mocked in the web feed.

## ⏰ REMINDER: "Best time to visit" algorithm  (owner request, Nov 26, 2026)

The v2.1 redesign's **BestTimeBar** (12 monthly scores from 0–3), "Good now" / "Peak in Nov" tags, the Winter-ready collection and Plans' "Go now / Book soon / Plan ahead" all depend on a **per-park, per-month score**. The mocks use made-up numbers. This needs a real method.

**Inputs to combine (per park, per month):**
1. **Climate normals:** average high and low temperature, precipitation and snowfall. Sources: NOAA climate normals for the nearest station, and the NPS "weather" narrative already shown on park Info.
2. **Access:** seasonal road and area closures (Going-to-the-Sun Road, Tioga Pass, Crater Lake rim), from NPS alerts and operating hours.
3. **Crowds:** NPS monthly visitation statistics (IRMA). Fewer visitors scores higher for "Fewer crowds" users and lower for "everyone".
4. **Daylight hours:** computed from latitude.
5. **Seasonal highlights** (hand-curated tags): wildflowers, fall color, elk rut, synchronous fireflies, dark-sky / new-moon windows, migrations, waterfalls at peak flow.
6. **ParkQuest's own data, later:** average star rating of logged visits by month. As the community grows, this crowdsourced signal can carry more weight.

**Scoring sketch:**
- Score each month 0–1 per input:
  - Comfort: temperatures in a 50–80°F band, low precipitation.
  - Access: open = 1, partly open = 0.5, mostly closed = 0.
  - Crowds: inverted visitation percentile.
  - Highlights: +bonus.
- Combine them with weights, then put the result into **0–3 buckets** (closed / shoulder / good / peak).
- **Personalize** with the user's interests: "Fewer crowds" weights the crowd input heavily, "Dark skies" adds new-moon and long-night months, "Big hikes" penalizes heat more.
- "Best months" label = the run of months that score 3 (e.g. "Best May–Jun, Sep–Oct").

**Rollout:**
- **Hand-curate the 64 first** (a reviewed table, editable in Admin → Parks). Use the algorithm for Park Areas, then use it to sanity-check the curated values over time.
- Store the result as `park_month_scores(park_code, month, score, reasons[])` so the UI can say *why* ("Peak: wildflowers + mild temps").

**Where it's used:** park page BestTimeBar and "now" line, map panel, Discover "Great in {month}", collections, Plans sorting and readiness labels, and trip-idea generation.

**Partly started (Dec 4, 2026):** the park page's guide card shows real NPS crowd data now. `/api/parks/:code/visitation` averages IRMA recreation visits over the last three full years, and the card's "When people visit" chart shows busy / shoulder / quiet by month. This covers input 3 only. The scored BestTimeBar still waits for this algorithm.

**Interim "Great in {month}" (Dec 5, 2026; owner approved as a stand-in):** Explore's "Great in early December" list ranks the 64 from two real inputs only: this week's National Weather Service forecast (comfort band 58–80°F, rain over 50% counts against, snow counts against unless the user picked Snow days) and this month's usual NPS crowds (a busy month means in season; Fewer crowds flips it). Labels say "Busy / Shoulder / Quiet season", never "Peak". Server: `/api/parks/great-now` (cached 3h); ranking: `rankGreatNow` in `apps/mobile/components/ExploreMore.tsx`. Replace both with the real `park_month_scores` once the curated table exists.

## Park guide card: "Top things to do" and "3-day starter plan"  (owner request, Dec 4, 2026)

The design's guide card has two more parts after the match line and the monthly chart. They're left out for now because they need data per park:

- **Top things to do:** a short list of the park's best activities (hikes, drives, viewpoints). Possible source: NPS `/thingstodo?parkCode=` (titles, short descriptions, images, durations; quality varies by park). Pick the top 3–5 per park by hand for the 64, or rank NPS items by type and duration, and show them only where there's enough.
- **3-day starter plan:** Day 1 / Day 2 / Day 3 with stops. No source covers this. It needs hand-written plans (the 64 first, editable in Admin → Parks), or plans drafted from the things-to-do list and reviewed before they ship. Fits with Plans and trip ideas.

Both should fall back gracefully: parks without curated content show just the match line and the chart.

## ⏰ REMINDER: check the collections that state facts, every spring

Nothing in the app updates these, so they can become wrong. NPS published its 2025 visit numbers in March 2026. Change the parks in the admin collections editor (session 43) or the admin API.

- **Under the radar** ("Fewer than 1M visits"):
  - Check each park's yearly total in NPS's statistics service, and make sure all 12 months are there: `https://irmaservices.nps.gov/v3/rest/stats/visitation?unitCodes=THRO&startMonth=1&startYear=2025&endMonth=12&endYear=2025&format=json`
  - In 2025, all 12 were under 1M. The highest was Theodore Roosevelt, at 729,893.
- **Most visited** ("The 10 busiest parks"):
  - The top 10 national parks by recreation visits in the latest full year. 2025, published March 2026: Great Smoky Mountains, Zion, Yellowstone, Grand Canyon, Yosemite, Rocky Mountain, Acadia, Grand Teton, Olympic, Glacier.
  - Pull every park's yearly total in one request: `https://irmaservices.nps.gov/v3/rest/stats/visitation?unitCodes=GRSM,ZION,...&startMonth=1&startYear=2025&endMonth=12&endYear=2025&format=json`. Your stats' "10 busiest" fun fact (`MOST_VISITED` in `app/(tabs)/profile/stats.tsx`) and Search's "Popular parks" use the same list.
- **Dark Sky Parks** ("Certified dark skies"):
  - Compare it with NPS's list, where * means certified (last updated July 2025 when we checked), and its newer announcements: https://www.nps.gov/subjects/nightskies/stargaze.htm
  - Badlands was certified after that update, in July 2026. Dan confirmed that Chiricahua is still certified.
  - Theodore Roosevelt was left out because NPS doesn't list it as certified.

## Park rankings: "My parks, ranked"  (owner request, Nov 26, 2026; "eventually")

**Goal:** let people rank every park they've visited and show off their **Top 5** on their profile and passport, like the Letterboxd "Top 4 films".

**A. Free ranking (Letterboxd / drag-to-order)**
- A drag-to-reorder list of every visited park, saved as you go; the Top 5 is the first five.
- Pros: full control, simple to build.
- Cons: tedious past about 20 parks, and new visits need a place to land.

**B. Comparative ranking (Beli-style)**
- After each new visit: "Which did you like more: Zion or Bryce?" Binary insertion places the park in about log₂(n) comparisons.
- An optional quick tier first ("Loved it / It was fine / Didn't love it").
- Produces a 0–10 score per park, which could feed Discover's match score.
- Pros: fun, quick and keeps itself fresh.
- Cons: more to build, and bad comparisons need manual fixes.

**Possible criteria:** scenery, hiking, wildlife, solitude / crowds, uniqueness, would go back.

**Recommendation to evaluate later: a hybrid.**
- **B** when logging a visit (2–4 "Which did you like more?" cards after "Stamped!").
- **A** for edits (a drag-to-reorder list on Passport).
- Pin the **Top 5** on the passport, profile and share card.
- Seed the order from existing star ratings.

**Open questions:**
- Rank only National Parks, or Park Areas too?
- Public by default?
- Compare with friends and the community?

**Where it lives:**
- A "Ranked" tab on Passport.
- A Top 5 strip on passports and profiles.
- A comparison prompt after logging a visit.
- Data: `park_rankings(user_id, park_code, position, score, updated_at)` plus a `comparisons` log. Write the SQL by hand, following the repo's CLAUDE.md.

## Seeing your Park Areas  (owner request, Nov 26, 2026; "another time")

**Built for 2.1.1 (Dec 27):** the Stamps tab shows every park you've visited, with an All · National Parks · Other areas filter, on your passport and other people's, in the app and on the web. Park areas have their own illustrated stamps. **Still to do:** the list view and the tappable passport stats.

**Problem:** the passport shows "Park Areas 7", but nowhere lists *which* Park Areas you've visited. The Stamps tab shows National Parks only, and the Map's "All Park Areas" list shows every unit, not just yours.

**Proposal (approved in principle, not built):**
- **Filter on the Stamps tab:** All · National Parks · Park Areas, with counts. Defaults to All, so the year timeline stays complete.
- **A different stamp shape for Park Areas:** oval or rectangular, versus round for National Parks, like real passport cancellation stamps. Print the designation on the stamp ("NATIONAL MONUMENT", "HISTORIC SITE").
- **Grid ↔ list toggle:** a compact list grouped by year, showing name, designation, state and date.
- **Tappable passport stats:** "National Parks 16/64" and "Park Areas 7" open Stamps with that filter applied.
- **Web:** the same filter on Passport → Stamps.

## Custom stamp art for every park  (owner request, Nov 26, 2026; "way later")

- **Goal:** hand-made illustrated stamp art for each park, built around one signature feature (Acadia's lighthouse, Arches' Delicate Arch, Yellowstone's bison, Zion's Angels Landing, Pinnacles' condor…).
- **What exists today:**
  - Full stamps for all 64 National Parks (Dec 17, 2026), uploaded in Admin → Parks (`FullStamps.tsx`, `park_stamps`). They replaced the per-park center glyphs. Park Areas still use the standard drawn stamp.
  - Rendering lives in `ParkStamp.tsx`.
  - Stamps are also used as the PostCard watermark (`PassportWatermark.tsx`).
- **The art must work at every size and use:** hero stamp, grid (about 84pt), faint cropped watermark (about 12%), single color and full color, light and dark mode, and the holographic foil.
- **Format:** one SVG per park on a shared template, uploaded through the existing admin flow so it can roll out without app releases.
- **Order:** the 64 first, then Park Areas (designation-template stamps until then).
- **Extras:** an unlock "press" animation; a stamp detail story (`StampDetailModal.tsx` exists).

## Private visits in profile totals  (owner idea, Nov 29, 2026; "way later", after the v2.1 redesign)

- **Idea:** other people can see how many parks you've visited, or how many visits you've logged, including visits only you can see. It's like private contributions on GitHub's graph: the number shows, but not which parks or when.
- **Today:** the parks, areas and states totals already count every visit. Profiles don't show a total number of visits, so that would be new.
- **To decide:**
  - Whether people can choose to leave private visits out of their totals, and which way it starts. GitHub makes this a choice.
  - Whether a private profile shows the same totals.
- **Keep in mind:** totals higher than the stamps someone can see show that some visits are hidden, and a total that goes up shows there's a new one.

## Decide: private accounts, or just private by default?  (owner question, Nov 29, 2026; decided Dec 4: keep Private profile, built in session 27)

- **What the v2.1 design has:** a **Private profile** switch. It hides someone's stamps, journal, badges and posts from anyone who isn't a friend, **including their Public posts** (owner decision, Nov 29). Everyone else only sees their passport card. The server already follows it, but nothing in the app turns it on yet.
- **The other option:** no private accounts. People choose who sees new visits and posts by default (Public, Friends or Private) and can change it on any one. That default already exists in Settings.
- **What to compare:**
  - With a private profile, a post set to Public only reaches friends, so the labels and captions have to say so. With just a default, Public always means public.
  - A private profile covers everything already logged at once. A new default only covers new visits and posts, so older ones would need a "change all past posts" option.
  - With just a default, stamps and badges need their own rule. Today stamps follow each visit's setting, and badges show to everyone.
- **When:** before the Private profile switch is built (session 27).

## Hide the tab bar on the map's full park sheet  (owner decision, Dec 3, 2026: "leave it for now")

- **The design:** the tab bar hides on the full park page, and Log a visit + bookmark sit at the bottom of the screen.
- **Today:** the pushed park page (from Explore, Feed and You) has no tab bar. The map's park sheet is drawn inside the Map tab, so at full height Apple's tab bar stays, and the action bar sits above it.
- **Why:** `NativeTabs` (expo-router 6.0, react-native-screens 4.16) has no way to hide the tab bar, only single tabs.
- **To consider later:** check newer expo-router releases for a tab-bar-hidden option, then hide it while the sheet is full. Don't rebuild the half sheet → full park animation to get there.

## Notification switches waiting for their features  (owner decision, Dec 4, 2026)

- **Today:** Settings › Notifications lists only Push, Friend requests, Likes, Comments and Badges, the kinds that send a push.
- **Waiting:** Friends' visits (they make in-app notifications but no push; `notifyFriendsOfVisit` in `api/visits/route.ts`), Seasonal picks, Fee-free days, Monthly recap email and ParkQuest news. Their saved settings already exist (`NotificationPreferences` in `packages/types`, with defaults), so each one only needs its sender plus a row in `app/settings/notifications.tsx`.

## iPad sidebar  (owner decision, Dec 4, 2026: "top bar now, sidebar later"; Dec 10: Apple's sidebar; Dec 11: the design's)

- **The design:** at ≥700pt a floating 244pt Liquid Glass sidebar (272pt in the app since Dec 11, Dan: a bit wider) replaces the tab bar: logo + bell, Search, Log a visit, Explore / Map / Feed / You, a Your passport group (Journal, Badges, Plans with counts), and the avatar + settings.
- **Dec 10 (PR #24):** Apple's own sidebar, with the tabs only. Dan, Dec 11: it left out most of the design's parts.
- **Done (Dec 11, branch `redesign-v3-ipad-design-sidebar`):** the design's sidebar, `components/PadSidebar.tsx`. iPad uses the JavaScript tab navigator (expo-router `Tabs`) with the sidebar as its tab bar, because Apple's sidebar can't hold Search, Log a visit, Your passport or you, and NativeTabs can't hide its bar. iPhone keeps NativeTabs. Below 700pt (Split View, Slide Over) the sidebar is an icon rail. Counts come from `lib/sidebarCounts.ts` (the You page updates them too). The bell and avatar leave the page headers on iPad, and the floating + is gone there.
- **Plans** isn't in the sidebar yet: the Plans tab has no screen (session 44 decision). The web sidebar leaves it out too.
- **Layout:** `components/TabInsets.tsx` gives each tab page the sidebar's space on the left; `useContentWidth()` is what's left. The map runs full-bleed under the glass sidebar (Dec 11, `TabInsets fullBleed`): its `mapPadding` makes MapKit set, report and center regions in the part right of the sidebar (and keeps Apple's logo and Legal link clear of it), and the search bar, controls and park panel sit in a layer starting at the sidebar's edge. The map's park sheet is the left column only when the map has 760pt beside the sidebar (landscape, 13" portrait); otherwise it's the iPhone half sheet.
- **Explore's right rail (Dec 11):** when the page beside the sidebar is at least 860pt (11" and 13" in landscape), Your recent trips (four, two across), Great in {month} and Trending (three, stacked) move into a 330pt rail on the right, as on the web, starting level with the Sixty-Four card. The main column gets the rest (`ColumnWidthContext` in `lib/tabBar.ts` makes `useContentWidth()` return it), and Fill in your passport stays there. Narrower keeps one column.
- **You and profiles in two columns (Dec 11):** You, when the page beside the sidebar is at least 860pt: the passport card (460pt, wider than the design's 380 so it's at least a phone's width; `usePassportCardRect` in `PassportBackdrop.tsx`, which the hole and the cover both read) with See your stats, Support, Account and Admin on the left, and Stamps · Journal · Badges on the right with three to five stamps a row, as the width allows. Someone's profile, when the window is at least 1052pt: a centered 1020pt column, the back / Joined / ··· bar across it, the passport, friend button, mutual friends and You and {name} on the left (460pt), the tabs (or the private note) on the right, five across. Narrower keeps the single column. Checked on the 13" in landscape only.
- **Gone:** iOS's own glass lens and magnification on the selected tab (the sidebar is glass, the selection is a plain capsule), and iPadOS's sidebar toggle. `patches/expo-router@6.0.24.patch` (`sidebarAdaptable`) and the sidebar tint in `patches/react-native-screens@4.17.1.patch` are now unused; react-native-screens stays at 4.17.1.
- **Not tested here:** landscape and real Split View resizing (the simulator can't be rotated or resized from Claude's tools; the rail was checked by raising the breakpoint). Check both on a real iPad.

## Scan photos for past trips  (owner decision, Dec 5, 2026: "wait on that", needs doing later)

- **The design:** Explore's "Fill in your passport" card has a second button, **Scan photos**, next to "+ Add past trips". It's left off the card until this exists.
- **The idea:** pick photos (or allow photo-library access), read each photo's location and date from its metadata, match the locations to parks (the 64 first, then Park Areas with boundaries or a radius), and open Add past trips with those parks ticked and their dates filled in, for the user to confirm.
- **Needs:** photo-library permission and its Info.plist string (hand-applied, since app.json plugins don't reach the committed `ios/`), a way to match coordinates to parks (park boundaries, or a distance check like ExploreTop's "in a park" test), and handling for photos with no location.

## Where to get the paper passport stamp  (Dan, Jan 1, 2027; moved out of 2.2)

NPS lists 1,083 places with the paper passport book stamp, covering nearly every park. If it's added, make it a small line on each visitor center ("Passport book stamp here"), not a section of its own, so it isn't confused with ParkQuest's stamps.
