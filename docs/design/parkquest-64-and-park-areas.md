# ParkQuest: the 64 vs. Park Areas (product rule)

**The problem:** ParkQuest tracks two kinds of places.
- **The 64 National Parks:** the core quest and the app's identity.
- **Park Areas:** everything else the NPS manages that the app tracks (National Historical Parks, Monuments, Historic Sites, Preserves, Recreation Areas, Seashores). There are about 323 rows in the app's data in total.

People must be able to log **any** of them, but the app should be **about the 64**.

## What the code already has (commit `26d6092`)

- **Data:** each park row has `is_national_park` (boolean) and `designation` (string).
- **Types:** `packages/types/src/parkTypes.ts`. `PARK_TYPE_DEFS` defines 7 types: `national_park`, `historical_park`, `monument`, `historic_site`, `preserve`, `recreation_area`, `seashore`. `matchesParkType()` matches National Parks on `is_national_park` and everything else on the designation string. Shared by the mobile map, the parks list and the admin editor.
- **The 64 is already special in places:**
  - Map: every National Park gets its own dot and is never absorbed into a cluster.
  - Parks list: National Parks get an accent border.
  - Posts: the "★ First visit" band only appears for the 64.
  - Passport: the face and export card say "N of 64 parks stamped".
  - Profile: has a separate **AREAS** stat (`stats.parkScopes.all`).
- **Gaps:** the web sidebar "Quest 16 / 323" and the Parks status counts (Visited / Not yet against 323) lead with the total. Other users' profiles show "/63". These are the inconsistencies to fix.

## The rule: "The 64 first, everything counts"

**1. Two tiers, named consistently**
- **National Parks** (always "the 64" in casual copy): the main quest.
- **Park Areas**, the owner's term, used everywhere in the UI: every other NPS site. Show the specific designation as a chip on cards and pages ("National Monument", "Historic Site"…).
- Never call Park Areas "parks" in a count. "16 parks" always means National Parks.

**2. One headline number: "N of 64"**
- Passport, profile, sidebar / You, share card, other users' profiles: **"16 of 64"** is the hero number, with the 64-dot grid or tick bar.
- Park Areas get **one secondary line**: "+23 Park Areas". It can expand into a per-designation breakdown (4 Monuments · 3 Historic Sites · …).
- **"/323" never appears as a headline.** It's acceptable only inside the "All Park Areas" view.

**3. Defaults favor the 64; everything is one tap away**

| Surface | Default | One-tap expand |
|---|---|---|
| Map | "National Parks" designation picker preset; the 64 as large pins | Designation picker → All / per type; Park Areas show as smaller dots (they can cluster, the 64 never do) |
| Parks list | National Parks · 64 | Designation picker; an "All 323" option |
| Discover picks | The 64 only | A "Park Areas near your picks" collection row (e.g. "Near Zion: Cedar Breaks NM, Pipe Spring NM") |
| Search | Everything, results grouped **National Parks** first, then **Park Areas** | — |
| Log a visit / Add past trips | Search covers everything; the grid of suggested tiles is the 64 | "Add a Park Area" search field below the grid |
| Settings → Default map view | Existing designation checkboxes; recommended preset is National Parks only | — |

**4. Everything you log counts and is celebrated, at different volumes**
- **The 64:** the full illustrated stamp (custom art later, see the backlog), the "★ First visit" band on the post, the "Stamped! N of 64" celebration and the holographic passport tick.
- **Park Areas:**
  - A stamp in the designation's template style (a shared design per designation, with the park name on the arc).
  - A lighter "Stamped" moment: "+1 Park Area · 24 total".
  - Shown on the year timeline next to National Parks, but visually smaller or in a secondary style.
  - The post shows the designation chip instead of "First visit".
- **Badges** give Park Areas their own goals: per-designation side quests ("Monument Hunter: 10 National Monuments", "History Buff: 10 Historic Sites") and "Park Areas: 25 / 50 / 100". The 64 keep the headline badges (Halfway There, Fifty Club, The Sixty-Four).

**5. Explain it once, clearly**
- Add a "What counts toward the 64?" explainer sheet (from the v1 mock), linked from the passport's "+N Park Areas" line, the designation picker and the first time someone logs a Park Area.
- Copy: "Only the 64 sites officially named National Park count toward the 64. The NPS manages hundreds more, including monuments, historic sites and seashores. Log those too: they go in your passport and earn their own badges."

## Edge cases to settle

- **Combined units:** "Great Sand Dunes National Park **and Preserve**", "New River Gorge National Park and Preserve", "Redwood National **and State** Parks", and Gateway Arch National Park all count as the National Park. Treat each NPS unit code as one place; don't split the preserve.
- **Sequoia and Kings Canyon** are two of the 64, even though they share NPS code `SEKI`. Make sure they stay separate rows. They already appear as two stamps in the screenshots.
- **The count of 64 should come from the data,** never be typed into the code (fixes the stray "/63"). Use `count(is_national_park)` from the parks table, or one shared constant in `@parkquest/types` if it has to be static.
- **New designations or new National Parks** (Congress adds them): adding a row with `is_national_park = true` should update every count automatically.
- **Designations not in `PARK_TYPE_DEFS`** (Parkways, Battlefields, Memorials, Lakeshores, Rivers…): decide whether to add them as types or group them under "Other Park Areas" so they can still be logged and filtered.

## Where this shows up in the v2.1 redesign mocks

- The **v1 mobile Redesign** had a Tweaks exploration for exactly this ("The 64 vs. other NPS sites": hero64 / unified / sidequests). **This rule picks "hero64"**, with the side-quest badges taken from the "sidequests" variant.
- The **v2.1 web redesign** already leads with "16 of 64" and "+N other NPS sites". Rename that line to **"+N Park Areas"** for consistent vocabulary.
