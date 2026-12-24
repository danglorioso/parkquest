# ParkQuest v2.1 redesign: design details to match exactly

Companion to `parkquest-redesign-sync-spec.md` and `parkquest-interactions-to-keep.md`.

## How to use this doc

- **The visual target** is the "ParkQuest Mobile v3 · Merged" page in the Claude Design artifact. Its source holds the exact values for sizes, spacing, colors and type.
- **Read values from the source, not from screenshots.** Open the `.dc.html` file and copy the numbers.
- **Expect small rendering differences** between the web prototype and React Native, because text metrics differ. Compare screenshots of each screen against the prototype and correct any drift.
- **The list below records fine details the owner explicitly asked for.** Treat them as requirements, not suggestions. Where this list and the prototype disagree, this list wins.
- **Except for the gyroscope effect and the map sheet animation:** the existing app code is the source of truth there, not the prototype. See `parkquest-interactions-to-keep.md`.

## Global
- **Margins:** Discover uses a single 20px left margin. Section labels, chip rows, the first card of every horizontal row and full-width cards all align to it. Horizontal rows snap back to the same 20px edge.
- **Dynamic Island:**
  - Screen headers start at 72px from the top.
  - **Top fade (✅ owner wants this, Nov 26):** on Discover, Feed and You, a fixed 64px overlay sits at the very top of the screen, above the scrolling content but below the status bar text. It's solid background color for the top 62%, then fades to transparent, so content scrolling up dissolves into the background before it reaches the Dynamic Island.
    - On iOS: a non-interactive `LinearGradient` (bg → transparent) layered over the scroll view, using the theme background color for both light and dark.
    - Map and the full-screen park photo don't get it, since their imagery runs edge to edge. When the You page's compact header is showing, the header replaces the fade.
- **Tab bar (✅ owner decision, Nov 26): keep the orange + in the middle.** Layout: **Explore** · Map · **+** · Feed · You, plus Search as a separate glass circle. A floating "Log a visit" pill was tried and **rejected**.
  - **Constraint:** the iOS system tab bar (Expo Router Native Tabs / UITabBar) can't draw a custom raised orange button. So:
    - **Default build:** keep the custom `FloatingTabBar.tsx`, but make every surface Apple's **real** glass material, not a styled imitation.
      - The bar, the selected-tab lens and the Search circle are `GlassView`s inside one shared `GlassContainer` (`expo-glass-effect`, which wraps UIKit's `UIGlassEffect`), so the lens and the bar merge and refract natively.
      - The lens slides with a spring.
      - The + is a solid orange button in the middle slot.
    - **Alternative if the owner prefers full system behavior:** Native Tabs, with + as a middle tab item using an SF Symbol (`plus.circle.fill`) that opens the log sheet. You'd get the exact system lens physics, but not the large orange disc.
  - Sizes from the prototype: 60px bar and search circle, 10.5px labels. The bar has **7px inner padding at each end** and the selected-tab lens is inset **5px top and bottom**, so the first and last tabs (Explore, You) sit clear of the bar's rounded ends, like the current app. The outer side margins are 8px. Labels are **10px semibold with −0.25 tracking** and icons 21px. The lens is a **full capsule**. The owner rejected a boxier rounded rectangle. The **+ is 44px in a 56px slot**, which leaves about 6px between the + and a selected Map or Feed lens. That keeps Map and Feed close to the + without the lens touching it.
- **Sheets: use native iOS sheets, not hand-built ones (✅ owner decision, Nov 26).**
  - Present Notifications, Search, Settings, Interests, Report post, Log a visit, Add past trips and the date picker as native sheets, using Expo Router / react-native-screens `presentation: 'formSheet'` (or `'modal'`). Native sheets are backed by `UISheetPresentationController`, so drag physics, rubber-banding, detent snapping and dimming all come from iOS. On iOS 26, partial-height sheets get Liquid Glass automatically.
  - **Detents:**
    - Report and the date picker: `[medium]`.
    - Notifications and Search: `[medium, large]`.
    - Log a visit, Add past trips, Settings and Interests: `[large]`.
    - Show the grabber (`sheetGrabberVisible`).
  - Menus (the post ⋯ menu, the designation picker) use native context menus. Alerts (Block, Report submitted) use the native `Alert`.
  - **Exception:** the Map park half sheet → full park page keeps its **existing custom implementation** and parallax (see `parkquest-interactions-to-keep.md` §1). Full-screen moments (onboarding, the stamped celebration) use `fullScreenModal`.
- **Appearance (✅ owner, Nov 27, all platforms):** there is no light/dark toggle in the app chrome (not next to the profile, not in headers). Light / Dark / Automatic lives only in settings: on iOS and iPad, Settings → Appearance; on web, the account menu → Appearance. Next to the profile, the web sidebar shows only the avatar, name, @handle and the bell, so longer names fit; the name and handle truncate with "…" and never wrap.
- **No all-caps labels (✅ owner, Nov 27, design-system rule, all platforms):** the owner found tracked all-caps headers "corny, AI-generated". Every label uses sentence case with no letter-spacing.
  - **Section headers** ("Picked for you", "Collections", "Top things to do", "Weather"): primary ink color, 20–21px, weight 800, −0.5 tracking. They're a smaller version of the screen title.
  - **Card titles** ("The Sixty-Four", "Best time to go", "Your visits", "Friends are planning"): ink, 15–17px, weight 800.
  - **Eyebrows above page titles** ("Thursday, Nov 26", "The feed", "Your passport"): muted, 15px, weight 600.
  - **Form-group and meta labels** (Settings groups, Map options groups, stat labels like "State" / "Visits", "Utah · Day 1", "First visit"): sentence case, 12.5–14px, weight 600–700, muted or as styled.
  - State names on photos are "Arizona", not "ARIZONA". Dates read "Jun 27, 2026".
  - **Exceptions:** the passport card keeps its document-style caps (passport labels, microprint, MRZ) on purpose. Airport codes and the MAR calendar chip also stay in caps.
- **Icons:** inline line icons only. No emoji in the UI chrome, chips or badges. Weather emoji are the one exception.
- **Chips** never wrap. They stay on one line and the row scrolls sideways.

## Discover (tab label: **Explore**)
- The tab and the web sidebar item are labeled **Explore**. "Discover" was too wide for the capsule highlight. The screen content is unchanged.
- **Header:** the date ("THURSDAY, NOV 26") over "Where to next?". No "to go" count in the header.
- **Dynamic greeting (✅ owner, Nov 27, all platforms):** "Where to next?" is the default, not a fixed title. It should change with time of day, season and other context, and can be playful. The rules:
  - **Priority:** an active context card's situation (in a park, just back, trip soon), then a special date, then season, then time of day, then the default.
  - **Time of day:** morning "Good morning, Dan", "Early start?"; evening "Planning tonight?"; late night "Still dreaming of Zion?".
  - **Season and weather:** "Peak leaf season out east", "Winter-ready parks are calling", "Wildflowers are up in the desert", "Summer roads are open".
  - **Context:** in a park "Welcome to Zion"; just back "How was Olympic?"; trip soon "12 days to Channel Islands"; one park from a milestone "One more for Halfway There".
  - **Special dates:** NPS fee-free days ("Free entry today"), the National Park Service birthday (Aug 25), your ParkQuest anniversary, and your first-stamp anniversary.
  - **Fun, rotated sparingly:** "Bison spotted? Log it", "48 to go, no pressure", "The mountains are calling".
  - **Build note (owner, Nov 28):** rotate the greeting in the real app only. The prototype keeps the default.
  - **Guardrails:** one line, under about 28 characters on iPhone so it never wraps. Keep the date line above it. Use the first name only on web, where there's room. Never guilt or nag. Pick at most one new greeting per app open and don't repeat the same one two days running. Lines are copywritten and stored as data with conditions, not AI-generated live.
- **Top card (default):** the flat **Sixty-Four** card. Surface background, thin border, no glow or gradient.
  - "THE SIXTY-FOUR" label with "N to go" in accent orange on the right.
  - A big number followed by "of 64 National Parks".
  - A 16×4 dot grid. Stamped parks are solid green, bucket-list parks have a gold ring, and the rest are thin outlines.
  - Footer: "+ N Park Areas logged" and a "What counts?" link.
- **Context cards that replace the top card when they apply.** Priority: In a park > Just back (7 days, unlogged) > Trip soon (14 days) > Sixty-Four.
- **Interests check-in:** a one-time card for existing users, showing interests inferred from their journal, with **Looks good** and **Edit**.
- **No interest chips on Discover.** Instead, a "Based on X · Y · Edit" line sits under Picked for you.
- **Collections:** a horizontal row directly under Picked for you. Tiles are 150×136, show "N of M" stamped, and have a thin progress bar.
- **Collection page (✅ owner, Nov 27, all platforms):** tapping a tile opens a page styled like an App Store featured story.
  - **Banner image:** the collection's photo, editable per collection in admin. Until there's art, use the park-color mountain placeholder tinted with the tile's color. It's full width and fades into the page; on iPhone it runs under the status bar, with glass back and share buttons.
  - **Text block:** a "Collection" label with the tile's icon, the collection name (32pt iPhone / 38pt iPad / 44px web), and a 1–2 sentence description, which should be an admin-editable field.
  - **Progress card:** "N of M stamped" and "N to go" with a bar (signed in only).
  - **Filter pills:** All · To go · Stamped.
  - **Park list:**
    - **iPhone and iPad:** rows with a 64pt photo, name, full state name, and a status line (Stamped / On your bucket list / Peak season now / Best Jul–Sep). A round button on the right adds the park to your bucket list, or shows a check if stamped. Tapping a row opens the park page on top.
    - **iPad:** the text and list sit in a centered 760pt column under a full-width banner.
    - **Web:** the existing park card grid sits under the banner. The progress card sits to the right of the title, and the normal Parks search and filters are hidden on a collection page.

## Map
- **Designation picker:** keep the current app's single-select menu, restyled as a native glass menu.
  - The button reads **"Showing: National Parks ▾"**. The default is National Parks, which differs from today's "All". Settings → Default map view can change it.
  - Options, each with its count right-aligned: All Park Areas (323) · National Parks (64) · *divider* · National Historical Parks (64) · National Monuments (82) · National Historic Sites (78) · National Preserves (9) · National Recreation Areas (16) · National Seashores (10).
  - A checkmark marks the current choice.
  - The status pills (All / Visited / Bucket / To go) count against the selected designation.
- Keep the existing clustering, star markers for National Parks and park name labels from the current app.
- **The map shows only concrete data, never recommendations (✅ owner, Nov 26).** Pins are colored by status only: visited green, bucket list gold, not yet gray. There are no "top pick" or match rings or highlights on the map. Recommendations live on Explore.
- **The map in the prototype is a placeholder drawing. The build keeps the real map:**
  - **iOS:** keep `react-native-maps` with `PROVIDER_DEFAULT`, which is **Apple Maps (MapKit)**, in `app/(tabs)/map.tsx`. It follows light and dark mode, and the existing clustering, markers and labels stay.
  - **Web:** keep the existing MapLibre / Leaflet map.
  - Only the overlay controls, pins and sheets get restyled.
- **Map options sheet (keep from the current app):** a glass button with a sliders icon sits at the top of the right-hand control stack and opens a native sheet titled **Map options**:
  - **Status:** single choice of All / Visited / Bucket / To go, each with its count and a checkmark.
  - **Park types:** multi-select checkboxes with counts. "All Park Areas" toggles every type, and at least one type stays selected.
  - **Labels:** a Show park names switch plus a label-size slider (small A to large A).
  - The **"Showing: … ▾"** quick menu is a shortcut that sets a single type or All, and its label reflects the sheet ("National Parks", "All", or "3 park types").
- **Control placement matches the current app.** The **My location** button sits alone at the **bottom-left**. Zoom +/− and Home stack on the **bottom-right**. All controls are glass circles and move up together when the park half sheet is open.

## Park page
- **Photo strip:** the selected thumbnail's ring must not be clipped. The strip needs vertical padding.
- **Action bar:** on the full page, Log a visit and the bookmark are anchored at the bottom with 20px side margins, 34px above the bottom edge, over a fade. The tab bar is hidden.
- **Friends row:**
  - Up to 3 overlapping faces, then a "+N" circle on top.
  - It only counts friends and public profiles with a visible logged visit. Private profiles, hidden visits and blocked users are excluded, including from +N.
- **Weather:** a horizontal, snapping 7-day forecast. Each card shows the day, an emoji, the high (bold), the low and the condition. The NPS climate text sits below.
- **Disclaimer:** use the exact current copy, with NPS and NWS underlined, set off by a divider above it.

## Log a visit / Add past trips: closing with unsaved work
- **Keep the current app's behavior** (`app/(modals)/log-visit.tsx`): closing a log that has input shows an alert, **"Save as draft?" / "Pick up where you left off next time."**, with **Save draft**, **Discard** (destructive) and **Keep editing** (cancel). This covers the ✕ button, swipe-down (`beforeRemove`) and hardware back.
- **Editing an existing visit:** **"Discard changes?" / "Your edits won't be saved."** with Keep editing and Discard.
- **Add past trips** uses the same prompt. It no longer saves a draft silently.
- **An empty log closes without asking.**
- Drafts appear under "Saved drafts (N)" at the top of the sheet, with Restore and delete.

## Feed post card
- **Who sees likes and comments (owner decision, Nov 29):** everyone who can see the post sees all its likes and comments, whoever made them, like on Venmo or Instagram. That includes people who aren't friends with each other, and people with private profiles. If a post's visibility changes, its likes and comments follow it. People who've blocked each other don't see each other's, and anyone not signed in only sees the counts. Only people with accounts can post, like or comment.
- **Links (owner decision, Nov 29):** `/p/` plus a random ID, like `/p/8f2ITOpmU5uU`. The link never changes who can see the post. Older number links still work, but their previews don't show who posted. Share links with `postUrl(post)`.
- **"★ FIRST VISIT" band:** solid (opaque) tinted color, sitting above the stamp watermark. The watermark tucks under the band cleanly, with no see-through overlap.
- **Bucket-list action:** right-aligned in the actions row. It has three states:
  - Not saved: **"+ Bucket list"** pill with a plus icon.
  - Saved: **"On your list"** with a filled bookmark, tinted gold.
  - Already visited: **"✓ You've been"** in muted text, with no pill background or padding, so its right edge lines up with the card's other right-aligned content (the photo, the rating).
- **Comments:**
  - A muted **"View all N comments"** link sits **under** the displayed comment and opens the full thread. It only shows when there's more than one comment.
- **One right edge:** the post photo uses the same 16px inset as the text, so the photo, the rating and the bucket-list button all end on the same line.
  - The "Add a comment…" row: your avatar is **34px**, the same height as the 34px input field.

## Notifications sheet
- **"Mark all read":** on its own line under the title, with a check icon. The title and ✕ stay where they are.
- **Filter chips:** one line, no wrapping.

## You / passport
- **Header:** the name and photo appear only once.
  - The top of the page shows "YOUR PASSPORT / You" plus the gear.
  - A compact sticky header (avatar, name, "@handle · N of 64") **slides down from the top** at the moment the passport's name scrolls up behind the status bar, and slides back up when the name comes back into view. Trigger it on the name's position (`onLayout` + scroll offset), not a fixed scroll distance. Animate translateY from −100% to 0 with a spring (about 0.3s) plus a fade, using the native driver.
- **Passport card:**
  - **Fixed in place:** no tilt or rotation. Only the foil colors shift with the gyroscope, using the existing effect untouched.
  - **Top band:** a static personalized microprint line. It bleeds off both the left and right edges, starting mid-phrase on the left and cut off on the right.
  - **Watermark** (✅ approved by owner, Nov 26): the guilloche rosette seal, large and faint, partly off the right edge. Keep the wavy line background.
    - Outer rings: the existing rosette rings and string-art web band.
    - **Center (redesigned):**
      - The clock-style ticks are replaced by a woven band of six phase-shifted sine rings.
      - The logo mountain is engraved: an outline with fine wavy hatching inside and snowcap contour lines under the peaks.
      - The sun is a small spirograph (hypotrochoid) rosette, with fine concentric rings radiating from it across the sky.
      - Wavy engraved water lines sit below the mountain.
  - **Label:** "PARKQUEST PASSPORT" on one line (about 8.5px, 0.7 tracking), in place of "PASSPORT · PASSEPORT · PASAPORTE" (Dan, Dec 11).
  - **Name:** solid cream, 28px, weight 800, the most prominent text on the card. Below it, "@handle" only: no friend count.
  - **Stats:** National Parks N/64, Park Areas N, Badges N. No state count. The numbers use the holographic foil gradient at 24px.
  - **"/64":** smaller and muted, with the **same gap on both sides of the slash** (16 / 64), a thin gap rather than a full space.
  - **Spacing:** generous vertical spacing between the band, the identity block, the stats, the progress ticks and the MRZ lines.

## Badges  ✅ approved by owner (Nov 26)
- **Design:** round embroidered patches with line icons. Color follows the series: green for parks, blue for states, gold for bucket list, orange for yearly streaks and Park Areas, purple for the top achievements.
- **Border:** a twisted **merrow-stitch edge**: about 96 short slanted satin stitches around the rim in alternating thread tones, over a band in the darker shade of the badge color. Inside it sits a **chain-stitch ring** of small loops.
- **No tier names shown to users.** Difficulty is only implied by the finish:
  - Easier badges have the merrow edge and chain stitch.
  - Mid-level badges add an inner ring of tiny running-stitch dots.
  - The hardest badges add a holographic foil rim outside the merrow edge.
- **Park Obsessed** uses a heart with rays, not an orbit; the orbit icon read as an eye.
- **Locked badges:** dark, with a muted icon and "have / goal" progress.
- **Tab layout:** a "N of M earned" header, a Next up card, then a 3-column grid with earned badges first.
- **Admin editor:** the badge editor needs an icon picker from this line-icon set in place of the emoji field.

## iPad (page: "ParkQuest iPad")
- Not a stretched iPhone: at ≥700pt width (`lib/responsive.ts`) the tab bar is replaced by a floating Liquid Glass **sidebar** (244pt in the design, 272pt in the app since Dec 11; 12pt inset): logo + bell, Search, orange "Log a visit", Explore / Map / Feed / You, then a YOUR PASSPORT group (Journal, Badges, Plans with counts), and the avatar + settings at the bottom. No duplicate Sixty-Four card or bell/avatar in page headers.
- Explore: two columns (main + 330pt rail with Recent trips, Seasonal, Trending). Feed: 2-column post grid. You: passport + groups in a 380pt left column, tabs + 5-column stamp grid on the right.
- Map is full-bleed behind the sidebar. Tapping a park opens a 440pt floating panel (16pt inset, below the status bar) instead of the half-sheet; the map pans so the selected park stays visible to the right of the panel. The iPhone half-sheet → full parallax stays iPhone-only.
- Full park page (from Explore/Feed): hero full width, body in a centered 760pt reading column; bottom action bar matches that column.
- Sheets (log, settings, interests) are centered 560pt form sheets; notifications is a popover from the sidebar bell.
- `app.json`: enable all orientations on iPad (`ios.requireFullScreen: false`, `supportsTablet: true`); iPhone stays portrait.

## Web (page: "ParkQuest Web Redesign", synced with Mobile v3 on Nov 27)
Web carries every mobile decision above, laid out for desktop with shadcn/ui (Dialog, Popover, DropdownMenu, Switch, Slider, Checkbox) in place of native sheets.
- **Sidebar:** the orange "Log a visit" button matches mobile. The mini Sixty-Four card is gone, because Explore now leads with it.
- **Explore:** the context card (Sixty-Four / just back / trip soon / in a park) sits at the top of the main column, with the number on the left and the 16×4 dots on the right. Below it come the interests check-in, Picked for you with "Based on … · Edit", and 8 collections in a 4-column grid. The right rail keeps seasonal picks, recent trips and friends' plans.
- **Interests:** a Dialog opened from Edit, the check-in, and the account menu's **Interests** row. Onboarding uses the same Dialog in "Step 1 of 2" mode.
- **Feed post:** the solid First Visit band, "+ Bucket list" / "On your list" / "✓ You've been" (no pill on that last one), "View all N comments" under the comment, and a 34px avatar matched to the input.
- **Notifications popover:** "Mark all read" sits on its own line under the title. Chips never wrap.
- **Passport page:** header "YOUR PASSPORT / You". The landscape card matches mobile: no tilt (foil colors follow the pointer only), a static microprint that bleeds off both edges, the guilloche seal on the right, a 32px cream name, and foil stats for National Parks / Park Areas / Badges. The old scrolling codes, US route map and Lantern UV mode are removed. The right column shows only stats not already on the card (This year, Bucket list, Journal entries, Photos) plus the Next up badge.
- **Badges tab:** the same embroidered patches, in a 6-column grid. No tier names.
- **Search (⌘K):** the sidebar search, the public header search and the map's "Find a park" all open the same centered palette (shadcn `CommandDialog`). It's the desktop version of the mobile Search sheet.
  - Empty query, signed in: Recently visited, On your bucket list, People.
  - Empty query, signed out: Popular parks, with no People.
  - While typing: grouped National Parks (5), Park Areas (4) and People. Each word must match the name, state or designation.
  - Scope pills: All · National Parks · Park Areas · People.
  - Rows show Visited or Bucket list tags (signed in only).
  - The first result is highlighted; ↑↓ moves, ↵ opens, esc closes, and ⌘K works anywhere.
- **Map park panel (400px, right side):**
  - Keeps everything the current panel has: a photo carousel with arrows and dots, the status chip, the name and state, and "Full guide →".
  - **About this park** shows the NPS description clamped to 4 lines, with "Read more".
  - **Best time** and **Top things to do** come next.
  - **Activities** shows 8 chips, with "+N more" to expand.
  - **Entrance fees** come from the NPS fees list.
  - **Hours and directions.**
  - **Your visits** shows each visit as an expandable row (date, trip title; expanded: photos, rating, difficulty, visibility, note). Signed in only.
  - Footer: **Edit visit** (visited) or **Bucket list** (not visited), then **Log a visit / Log another**, then a → button that opens the full park page.
  - The match % row shows only when signed in and the park is unvisited.
- **Map:** the "Showing: … ▾" DropdownMenu with all 8 designations and counts. The Map options Popover sits above the right-hand control stack (sliders, zoom, home). The locate button is alone at the bottom-left, and the legend is beside it. Pins show status only. Park-name labels use collision detection (MapLibre `text-allow-overlap: false`).
- **Park page:** a horizontal emoji forecast that snaps as it scrolls, the friends row with up to 3 faces plus a "+N" circle, and the exact NPS/NWS disclaimer below a divider.
- **Log a visit dialog:** "Saved drafts (N)" at the top. Closing with picks asks to Save draft / Discard / Keep editing (an AlertDialog).

## Sign-in (all platforms) and public web pages (✅ added Nov 27)
**Sign-in flow** (same steps everywhere; Clerk underneath, as today):
- **Welcome:** Continue with Apple (white), Continue with Google, "or", Sign in with email (primary), "New to ParkQuest? Create an account", and the Terms/Privacy line.
- **Returning:** a card showing the last account used (avatar, name, "Last signed in with Apple"), one-tap Continue with that provider, and "Use another account". This mirrors today's `lastAccount` logic in `app/(auth)/sign-in.tsx`.
- **Email sign-in:** email or username, password with a Show toggle, "Forgot password?" (reset code, then new password).
- **Create account:** Apple / Google side by side, then optional first and last name, username with a live "Available" check, email, and password with a strength meter. A required Terms/Privacy checkbox includes "I'm at least 13". The button stays disabled until it's ticked.
- **Verify:** 6 code boxes, Resend, then onboarding (interests, step 1 of 2).
- **Layouts:**
  - **iPhone (✅ updated Nov 28 to match the web landing):** the hero is the same illustrated dusk scene as the web homepage (night-to-amber sky, stars, the occasional shooting star, a low sun with glow, layered ridgelines, pines), not a photo. It has the ParkQuest logo at the top and "Every park. One journal." at the bottom, and fades into the page. Below sits the web's sign-in column: "Start your quest. / Free, no ads, and your data stays yours.", then Continue with Apple (white), Continue with Google, or, Sign in with email (green), "New to ParkQuest? Create an account" and the Terms line. Returning users see "Welcome back" with the last-account card, one-tap Continue with Apple, and Use another account. Form steps get a glass back button.
  - **iPad:** the same scene on the left half and the same column on the right.
  - **iPad and web:** a split screen, with the photo hero on the left and a 380–400pt form column on the right. The web hero also links to "Browse parks without an account" and Map.
- Sign out lands on the Returning step.

**Landing page `/` (signed out, ✅ Nov 27):** a variation on today's landing, rebuilt in the v2.1 redesign's sign-in styling.
- **Above the fold:** a split screen.
  - **Left (wide):** an illustrated night scene (dark green sky, stars, shooting stars that dart across the sky at staggered intervals: six of them, each with its own brightness, head size, speed, streak length and direction (shallow, steep, left-to-right and right-to-left). Each one moves at constant speed and fades to nothing while still moving, never stopping, and its streak grows in behind the head. Pure CSS transform/opacity, disabled under `prefers-reduced-motion`, a warm sun glow behind layered mountains, faint guilloche wave lines). On it: the logo, glass "Browse parks" and "Map" pills, "Every park. One journal." at about 72px with the existing subtitle, a cream "Download on the App Store" pill, and "Learn more ⌄", which smooth-scrolls down.
  - **Right:** "Start your quest." / "Free, no ads, and your data stays yours.", then Continue with Apple / Continue with Google / or / Sign in with email / "New to ParkQuest? Create an account" and the Terms line. This replaces today's Sign In | Create Account tabs plus email field.
- **Below the fold:**
  - a stat line: 64 National Parks · 300+ Park Areas · 22 badges
  - "Your national parks, in one place."
  - four feature cards with live mini visuals: a passport card with foil 16/64, best-time bars, a friends face stack, embroidered badges
  - a green "Been to parks before?" call to action with the guilloche seal
  - the footer
- **Footer (landing page only):** a full-width deep-green band that keeps today's landing footer behavior. A wavy guilloche line pattern drifts slowly downward in a loop (about 18s per tile); disable it under `prefers-reduced-motion`. It contains:
  - "64 parks. One quest."
  - a line about the iPhone and iPad app
  - the official black **Download on the App Store** badge
  - links: Parks · Map · Privacy · Terms · Contact
  - a divider, the small logo, and **"Designed & built by Dan Glorioso"**, which links to https://danglorioso.com (keep this credit; homepage only)
  - © 2026 ParkQuest · Not affiliated with the National Park Service
- When signed in, `/` goes to Explore.

**Public (signed-out) web.** The real app already strips identity server-side in `lib/redactAnonPost.ts`. Keep that, and extend the same principle:
- **Header:** logo, search, Parks · Map · Get the app · Contact, a Sign in pill, and an orange "Create free account". A green sign-up banner sits at the bottom of every public page except sign-in, contact and terms. It sits in the page flow, so it never covers content.
- **Park page:** all NPS content (photos, best time, facts, things to do, weather, activities, disclaimer) is public. These are hidden when signed out:
  - match %, your status chip, "Your visits", and friends' names or faces
  - instead: "N ParkQuest members have visited. Sign up to see if your friends have."
  - Log a visit and Bucket list are shown but open Create account ("Free account needed").
  - The right rail shows a "Been to {park}?" card with Create free account / Sign in.
- **Community posts when signed out:**
  - shown as "ParkQuest member · Sign up to see who posted"
  - no avatar, name or date, and no names inside the text
  - text cut to about 140 characters with "…", and only the first photo
  - "Sign up to see all N posts"
  - This matches `redactAnonPost`. The redaction must happen in the API response, not just in the UI.
- **Parks list and map:** no personal status anywhere (no Visited / Bucket chips, borders or counts). The summary reads "64 National Parks · 300+ Park Areas". Map pins are all one color, with a legend link "Sign up to color in your visits". The status filters collapse to "All".
- **Contact (`/support`):** the same fields as today:
  - first and last name, email, optional phone, optional company
  - inquiry type as pills: General question, Bug report, Feature request, Partnership or business, Press or media, Other
  - subject, message, and optional "How did you hear about ParkQuest?"
  - A success state replaces the form.
  - A side rail holds Quick answers (FAQ), a "Problem with a post or person? Use Report/Block" card, and a Get the app card.
  - When signed in, it's reachable from the account menu as "Contact & feedback".
- **Terms / Privacy (`/terms`, `/privacy`):** two separate pages (no switcher between them; Privacy is reached from footer, sign-in and account-menu links), each with a sticky "On this page" section list, sentence-case section titles without numbers, and the existing legal text unchanged. A footer links Terms · Privacy · Contact. When signed in, it's reachable from the account menu.

## App icon  ✅ chosen by owner (Nov 27): option "1c · Peaks swapped" on the Brand page
- **Background:** the owner's smooth green leather image (`uploads/leather-bg.jpg` in the design artifact), with only a very faint lift in the middle. No generated grain or noise. The owner rejected both pebbled grain ("static") and the earlier blurry mottling. Keep it a deep forest green, not bright.
- **Compass bezel:** a thick, beveled gold ring with a dark inner band, a soft drop shadow, a thin top highlight, a heavier inner gold ring and 24 thick ticks. It has to read as a solid ring at 29–60pt, not a hairline. No stitching or edge trim.
- **Scene:** the tall snowcapped peak on the **left** with a smaller peak behind it on the right, and the sun at **upper right in open sky, not covered by any peak**. Light comes from the sun, so the right faces are lit. The light and shadow sides meet along a broken, stepped edge like v1.2, never a straight line. There's a meadow and a river with the original v1 winding shape and length, shifted right so its bends straddle the icon's vertical center line (don't reshape it). The river is **sunlit gold to cream**, not blue: the owner found blue added a color that clashed with the icon's palette.
- **No trees.** They were too busy at home-screen size.
- **Mountain size:** about 7% larger than the original composition. Bigger than that was rejected as too big.
- **Source:** generated by `icon(size, 'swap')` in the design session's `brand/icon.py`. The reference render is the 1024px export the owner was sent.

## Logo and wordmark  (owner decision, Nov 27)
- **Keep the current ParkQuest wordmark for now.** The three explorations on the Brand page (A: Q as a trail, B: stamp, C: trail profile) are parked for later. The owner likes the ideas but isn't changing the wordmark in this v2.1 redesign. Don't swap the logo while building.

## Web admin (page: "Web Admin", ✅ redesigned Nov 27)
- **Shell:** the top tab row is replaced by a left sidebar (236px), grouped Dashboard · Activity / Content (Parks, Posts, Users, Badges, Visits, with counts) / Outreach and safety (Broadcast, Email, Reports). It also has ⌘K search across users, parks and posts, and "Back to ParkQuest". It uses the app's dark and light tokens, so it follows the account's appearance setting. Labels are sentence case, never all-caps.
- **Every section opens with a stats strip** of 4–6 tiles. Each tile has a value plus a comparison against the previous period of the same length (↑/↓ colored by whether the change is good, e.g. "↑ +21 vs +17 prior 30 days"). A range control (7 days / 30 days / 90 days / All time) drives every number on the page.
- **Dashboard:**
  - "Active users" hero: 30-day number + comparison, Now / Today / 7 days / stickiness, and daily columns with a 7-day average line.
  - "Needs attention": actionable checks with status icon + label. These must be computed, e.g. DB size not reporting, App Store page views reading 0, report queue, data lag.
  - "From App Store to active" funnel: impressions → downloads → accounts → first visit → back in week 2, with step conversion %, plus a downloads-by-device bar. The last two steps are new metrics to add.
  - Six engagement tiles with sparklines and comparisons.
  - Day × hour activity heatmap (Eastern) with busiest/quietest callouts, replacing the hour-of-day line chart and the day-of-week bars.
  - 12-month calendar with active days and streaks.
  - Most-visited parks with ratings.
  - Downloads and sign-ups as small multiples. They're two separate charts, never a dual axis.
  - Latest activity, and usage-and-limits meters.
- **Activity (god view):** an events-per-day chart, type filter chips with counts, and a live log grouped by day. Each row has a type icon, one readable sentence, the park, and a link. **Fold the paired notification/friendship rows into the event they came from** ("@zack sent friend requests to @a and @b · notified"), instead of 4 rows. Export CSV.
- **Parks:**
  - The accordions are removed:
    - NPS sync becomes a banner ("3 updates waiting · Review changes").
    - Add park and Change log become header buttons.
    - Stamp glyph moves into the per-park editor, with a "Custom / Default" column.
  - Table: thumbnail, name, designation + state (fixes "National Park · National Park"), visits bar, posts, rating, crowd and difficulty as 5-dot scales, and would-go-back as a meter.
- **Posts:** a 4-column photo grid. Open / hide / delete appear on hover. Filters for With comments, Reported and Hidden.
- **Users:** a sign-in method split bar; status chips (New / Active / Dormant / Private / Suspended); a table with parks bar, last active and a status pill. Clicking a row opens the person.
- **Badges:** a card grid. Each card has the patch, tier, criteria, earned count and % of users as a bar. Stats include most earned and never earned. "New badge" opens the editor with the line-icon picker.
- **Visits:** a visibility split bar (Private / Friends / Public). **Batches of past trips logged in one sitting are grouped into one expandable row** ("@lemon13 added 9 past trips in 8 minutes").
- **Broadcast:** the composer sits beside a live iPhone lock-screen preview, with an audience estimate ("88 in-app, 54 push"), send-to-myself-first and Schedule. History shows sent and opened counts.
- **Email:** health checks as a pass list (key set, key works, domain verified with SPF/DKIM/DMARC, last alert delivered), a recent-emails log, and run-checks / send-test buttons.
- **Reports:** Open / Dismissed / Actioned chips. The empty state reads "All clear". It also shows recently resolved items and time-to-resolve.

## Launch screen (page: "Launch screen", ✅ Sunrise chosen Nov 28)
- **Look:** the owner's leather background (`uploads/leather-bg.jpg`) with a soft center glow and faint stars. The centered emblem is the app icon's gold compass ring with the peaks, the gold river and the flat sun (no beveled 3D ball), about 230pt at y≈320. Below it sit the current wordmark and the sentence-case tagline "Every park. One journal." The tracked all-caps tagline and the copyright line are removed.
- **Loading animation options:**
  - **A, Sunrise:** the sun rises from behind the peaks and sinks, looping.
  - **B, Trail to the summit:** a gold switchback trail draws up the peak and a flag pops at the top.
  - **C, Compass bezel (recommended):** the 24 ring ticks light up in a chase, acting as a progress ring. This replaces spinning the whole compass.
  - All three can show rotating status lines underneath ("Unfolding the map…", "Checking the weather…", "Finding your passport…").
- **Chosen: A · Sunrise.** The loop starts from the static frame with the sun fully up. The sun dips behind the smaller peak while its glow shrinks and dims, then climbs back with the glow swelling (about 2.6s per loop, ease-in-out). Loop it until fonts and the session are ready, then run the exit. Assets exported: `parkquest-splash-1290x2796.png` (full screen, `resizeMode: cover`) and `parkquest-splash-emblem.png` (transparent, 900px). iPad: `parkquest-splash-ipad-2048x2732.png` (portrait) and `parkquest-splash-ipad-2732x2048.png` (landscape); same layout with a 300pt (portrait) or 280pt (landscape) emblem. In expo-splash-screen set `ios.tabletImage` to the portrait file; if the landscape cover-crop looks off, use the emblem file on a solid #1F3D2E background for tablets.
- **Exit (keep from today):** a circular hole opens at the compass center and grows past the screen edges (about 0.5s, ease-out). The emblem scales up about 2.2× and fades, so it feels like flying through the ring into Explore. Under Reduce Motion, cross-fade instead and stop the loop animations.
- **Build:** the static iOS launch image (expo-splash-screen) must match frame one exactly, with the sun fully risen and no lit ticks. A React Native overlay then redraws the same layout, runs the loading animation, and plays the exit once fonts and the session are ready.

## Someone else's profile (iPhone, page "ParkQuest Mobile v3", ✅ added Nov 28)
- **Opens from** tapping a person's avatar or name on any post (and from search, notifications and friends lists). It pushes over the current tab.
- **Top bar:**
  - glass back button
  - "Joined Mar 2026" in the middle
  - glass ··· menu: Share passport · Report {name} · Block {name}
- **Their passport card:** the same holographic passport component as You, with the same layout, foil, seal, microprint and MRZ, filled with their name, @handle, avatar (or initials), National Parks /64, Park Areas and Badges. Build it as one shared `PassportCard` component that takes a person.
- **Friend button:** full width under the card. Add friend (green, user-plus icon) → Requested → Friends ✓ (neutral). Below it, mutual friend faces with "Friends with Maya R. and 1 other". With no mutual friends, that line is omitted entirely, with no placeholder text. The old "NP VISITED / AREAS / BADGES" stats box, the progress bar and "0 Friends" are removed, since the passport card carries those numbers.
- **"You and {name}" card:**
  - your parks · in common · their parks
  - up to 4 shared stamps
  - a horizontal row of parks they've been to that you haven't, each with a + to add it to your bucket list (✓ once added)
- **Tabs:** Stamps · Journal · Badges, using the same segmented control as You.
  - **Stamps:** their stamp grid, with "You've been" in green under parks you share.
  - **Journal:** their posts.
  - **Badges:** their patches, with "You have it too" or "You don't have this yet".
  - Plans stay private and are never shown.
- **Private profiles (not friends):** the passport card and its totals still show. The compare card and tabs are replaced by a lock card: "{name}'s passport is private. Once you're friends you'll see their stamps, journal and badges." Blocked users can't open the profile at all.

## Other profiles on iPad and web, menus, and lightboxes (✅ Nov 28)
- **iPad profile:** a two-column layout in a centered 1020pt column, with the back / "Joined …" / ··· bar across the top.
  - **Left (400pt):** passport card, friend button, mutual friends, "You and {name}".
  - **Right:** Stamps / Journal / Badges tabs, with 4-column grids.
  - **Private profiles:** the lock card takes the right column.
- **Web profile `/u/{handle}`:** opened by clicking a post author's avatar or name; the name underlines on hover.
  - **Header:** Back, "@handle · Joined …", the Add friend button, and a ··· DropdownMenu.
  - **Body:** the 640px passport card (the same `PassportCard`) on the left and the "You and {name}" card on the right, then tabs with 6-column stamp and badge grids.
- **··· menus (match the current app):** icon on the left, label on the right. Neutral items use the ink color; Report and Block are red (#E5484D). There are no dividers on iOS (a native `UIMenu` with destructive items). On web, a thin divider separates neutral from destructive items.
  - **Post menu:** Log a visit here · Add friend (hidden if already friends) · Report post · Block user.
  - **Profile menu:** Share passport · Report user · Block user.
- **Badge lightbox (all platforms):** tapping any badge (yours, someone else's, or Next up) opens a centered card over a blurred backdrop. iPhone uses full width minus 22pt; iPad and web use 420–440 wide.
  - The patch is large (176–180) with a gentle float, plus a soft glow in the badge's color, the name and the description.
  - **Earned:** "✓ Earned Aug 17, 2018" plus a Share badge button.
  - **Locked:** "16 of 25" with a progress bar and "9 more to go".
  - **Someone else's badge:** "{name} earned this" plus "You have this one too" or "You're at 6 of 10".
  - Every badge shows "What counts" (one sentence per metric) and rarity ("Earned by 15% of members"), computed from real data and rounded to the nearest 5% so it can't hint at how many members there are (owner decision, Dec 6). Under 2.5%: "Earned by fewer than 5% of members". Nobody yet: no rarity line.
  - It closes on ✕, a backdrop tap or Esc. There are still no tier names.
- **Stamp lightbox (all platforms):** tapping a stamp no longer jumps straight to the park page.
  - **Your stamp:** the stamp presses in, then shows the park name, the state and "Visited 2 times". Each visit is a card with a photo thumbnail, the date, a star rating, the journal note and the photo count. The buttons are **Log another visit** and **View park page →**.
  - **Someone else's stamp:** "{name} stamped this · Oct 2025", then either "✓ You've been here too" or "+ Add to bucket list", and View park page.

## Friends screen (iPhone + iPad, ✅ added Nov 28)
- **Opens from** the Feed "People" button (and from profile "Friends with…" lines). It pushes over the tab.
- **Top:** glass back button on the left, "Invite" (share-link) on the right. Then "Your people / Friends" in screen-title style, "7 friends · 1 request", and a search field ("Search friends or find people") that filters your friends and, in the build, searches all members by name or @handle.
- **Pull to refresh (keep from today):** use native `RefreshControl`. Its custom indicator is a tiny peak with the sun dipping behind it and the line "Checking for new friends…" (sunrise motif, matching the launch screen). It ends with a toast, "Up to date".
- **Requests:** a "Requests" header with a red count. Each request is a card with avatar, name, @handle and a reason ("4 parks in common · Friends with Jon K."), plus Decline (neutral) and Accept (green) side by side at full width.
- **People you may know:** horizontal cards with a large avatar, name, a reason line, an "Add friend" pill (→ "Requested") and a small ✕ to dismiss. Tapping a card opens that profile. "Sent · N waiting" shows on the right once you've sent requests.
- **Your friends:** a plain list, not boxed cards. Each row shows avatar, name, "23 of 64" and their latest activity ("Logged Olympic · 2d"; green when live, e.g. "In Grand Teton now"), sorted by most recent activity. Tapping a row opens their profile.
- **Unfriend:** no longer a button on every row. Swipe a row left to reveal a red **Unfriend** action (also in the long-press context menu and on the profile's Friends button). It confirms with "Unfriend {name}? You'll stop seeing each other's friends-only posts. They won't be notified."
- iPad uses the same layout in a centered 720pt column.

## Settings › Sign-in & security, Privacy & moderation (iPhone + iPad, ✅ Nov 28)
Both screens push inside the Settings sheet. The header is a glass "‹ Settings" back pill with ✕, and a large sentence-case title. Content uses grouped inset cards (iOS style) with muted sentence-case group labels. No all-caps.
- **Sign-in & security:**
  - **Ways to sign in:** one card with these rows:
    - Apple ("✓ · Last used today")
    - Google ("✓ · masked email")
    - Password ("Not set. Add one to sign in with email" → Set password / Change)
  - Each connected provider has a red-outlined "Disconnect" pill, which confirms with an alert. The last remaining method can't be disconnected: the pill is muted and shows "Add another way to sign in first".
  - Caption: "Keep at least one way to sign in. Your email for sign-in codes is …".
  - **Where you're signed in:** a list of sessions (device, app or web, city, last active) with a "This device" tag, plus a red "Sign out of other devices" row (from Clerk sessions).
  - **Account:** Sign out, and Delete account… (red; confirms with a code). Caption explains what's deleted.
- **Privacy & moderation:**
  - **Who sees new visits:** a radio list of Public / Friends / Private, with icons (the selected icon tile turns green) and a ✓ on the right. Caption: "The default for new visits. You can change it on any visit."
  - **Profile:** iOS switches:
    - Private profile (ties into the private-profile lock card)
    - Suggest me to others (People you may know)
    - Show friends my activity ("In Zion now")
  - **Location:** one row, "While using the app", with a chevron that opens iOS Settings. Caption: "Your location is never shown to anyone else."
  - **Blocked:** a list with Unblock buttons. Empty state: "No one. Block someone from their profile or a post's ··· menu."
  - **Your reports:** sent reports with status. Empty state: "You haven't reported anything."
- The Settings row subtitle for Sign-in & security reflects what's connected ("Apple and Google connected").

## Offline banner (keep from today, restyled)
When the app is offline and showing cached park data, a small glass pill sits under the map's top controls. It has an amber cloud-off icon, **Offline**, and a muted "· parks saved 1 day ago" (relative: minutes, hours or days since the last sync). It disappears when the connection returns. Show the same pill at the top of any screen that's displaying cached data, such as park pages and Explore. It's a notice, not a blocking banner.

## Settings, more screens (iPhone + iPad, ✅ Nov 28)
All of these push inside the Settings sheet and use the same "‹ Settings" header and grouped cards.
- **Email (change):** a 3-step flow, replacing the old single popup.
  1. Current email card ("✓ Verified") and a New email field. Caption: "We'll send a 6-digit code to the new address. Your current email keeps working until you confirm it." Button: Send code, disabled until the address is valid.
  2. Six code boxes with autofill from the email, plus "Use a different email" and "Resend in 0:42". Button: Confirm new email.
  3. Success: "Email updated", and a heads-up email goes to the old address.
- **Notifications (new; the current app has none):**
  - A master "Push notifications" switch, showing the iOS permission status.
  - Grouped switches:
    - Friends: requests, friends' visits
    - Your posts: likes, comments
    - Achievements: badges and milestones
    - Trip ideas: seasonal picks (off by default), fee-free days
    - Email: monthly recap, ParkQuest news (off)
  - Push rows dim when push is off; email rows stay active.
- **Offline data:**
  - A status card: "323 parks · 48 MB · updated 1 day ago" with an Update now button. While updating, the button becomes a progress bar ("Downloading 214 of 323…").
  - Switches: "Update automatically" (weekly, Wi-Fi) and "Include park photos" (+212 MB).
  - A caption lists what's saved offline and what needs a connection.
- **Default map view:** single-choice Show (All / Visited / Bucket list / To go), plus multi-select Park types with counts and an "All Park Areas" row, matching Map options. At least one type must stay on. The Settings row subtitle shows the summary ("National Parks", "3 park types", "All Park Areas").

## Logging moments: Stamped and Badge earned (✅ new, Nov 28; replaces the old celebration and badge modal)
- **Stamped:**
  - A dark blurred backdrop with a cream passport page (paper texture, "VISAS · ENTRIES", page number).
  - The park stamp slams onto the page in red ink (scale 1.9 → 0.94 → 1 with a slight rotation, plus a light haptic). An ink ring blooms and fades. A typewriter date prints underneath: "ENTERED · NOV 28 2026".
  - Below the page: "Stamped / Glacier National Park", then "16 of 64 National Parks" with the 64-tick bar. The new tick or ticks pop in amber.
  - For multiple past trips, all the stamps land on the page in sequence ("5 parks stamped").
  - If a badge unlocked, a "New badge · Camp Wanderer ›" row slides up.
  - Buttons: Share and Done. No "tap anywhere", no confetti, no emoji.
- **Badge earned** (from that row, or on its own):
  - A near-black screen with a soft glow in the badge's color.
  - A dashed stitch ring sews itself around the spot (stroke-dash animation), then the embroidered patch spins in.
  - "Badge earned" (amber), the name at 34pt, the description and rarity.
  - Buttons: Share and Keep exploring.
- Under Reduce Motion, the stamp, ink and stitch animations are replaced with fades.

## Onboarding (✅ new, Nov 28; none exists today)
Four screens, each with Back and Skip and a 4-segment progress bar.
1. **Welcome:** your empty passport card tilts up into place. "Here's your passport. It's empty for now. Three quick steps…" Button: Let's go.
2. **What are you into?** The interests tiles (Step 1 of 3). Continue is disabled until at least one is picked.
3. **Been anywhere already?** A 3-column grid of 12 popular park photo tiles. Tap to tick (green ring and check). "3 parks selected". Button: Stamp 3 parks, or "Skip for now" if none are picked. Footnote: search all 433 sites from + later.
4. **Passport reveal:** the card now shows the count, and the picked stamps slam onto its corner. "Your passport has 3 stamps / Add dates, photos and notes later from You › Stamps." Button: Start exploring.

There's no permission prompt during onboarding. Location is asked for in context instead (below).

## Location permission primer (✅ Nov 28)
- **When it shows:** only when a feature needs location. That's the Parks sort "Nearest" and the map's locate button (bottom-left).
- **What it shows first:** a small bottom sheet before the iOS prompt.
  - An illustration of a pin over the peaks.
  - "See what's close". Body: "ParkQuest uses your location to sort parks by distance and show where you are on the map. It's never shared with anyone."
  - Allow location (shows the iOS prompt) / Not now.
- **If denied:** the same sheet reads "Location is off. To sort by distance and see yourself on the map, turn on location in Settings. Choose 'While using the app'." with Open Settings.
- **Once granted:** the locate button centers the map on you, and you show as a blue dot.

## Emails (page: "Emails", ✅ Nov 28)
- **Templates (each shown in light and dark mail):**
  - sign-in / verification code
  - password reset
  - change email: confirm (to the new address)
  - change email: heads-up (to the old address)
  - welcome
- **Shared layout:** a header with the app icon and wordmark, one rounded card on cream (#F2EBDB / #FFFBF1; dark #12110E / #1D1B17), the code in 6 large boxed mono digits, and a "Didn't ask for this?" footnote.
- **Subject lines:** lead with the code ("482913 is your ParkQuest code") so it shows on the lock screen and in iOS autofill.
- **Privacy:** show a city and time, never a raw IP address.
- **Build:** codes go through Clerk custom templates, notices through Resend. Use table-based HTML with inline styles, plus a plain-text part.
- **As built (Nov 29):** only the **welcome email** uses these designs. ParkQuest stays on Clerk's free plan, which doesn't include custom templates, so people get Clerk's standard versions of the others (owner decision). The three Clerk designs are kept in case that changes, with these differences (see `apps/web/emails/README.md`):
  - Clerk would send the changed-email notice, with the full new address. There are 4 templates, because one code email covers sign-in, sign-up and changing an email.
  - The code is in one box instead of six. Emails show no place, because Clerk only gives it together with an IP address. The sign-in code email shows a time.
  - Password reset says to write to support@parkquest.me instead of replying. The changed-email notice says to contact us there right away, and no longer promises to undo the change within 7 days (owner decision). "ParkQuest will never ask you for this code" is now "We'll never ask you to share this code", because the app does ask people to enter it.
  - The welcome email shows ParkQuest's real counts and says "Park Areas". Small gray text is a little stronger, so it passes AA.

## iPhone + iPad review before build (✅ Nov 28)
I walked through every state on both pages (50 screens each, no script errors). Fixes made:
- **No-all-caps rule:** "WELCOME BACK", "NEXT TRIP" and "YOU'RE IN" chips on the Explore context cards are now sentence case. The Log one visit park banner no longer uppercases the state. Only the passport card's document text, airport codes and the passport-page stamp text stay in caps.
- **iPad full-screen moments:** Stamped, Badge earned and onboarding now sit in a centered 500–560pt column on iPad instead of stretching edge to edge. The single stamp is centered on its passport page on both devices.
- **Prototype only:** jump buttons now reset overlays (profile, friends, lightboxes, offline) so states don't leak into each other. This has no effect on the build.

**Ready to implement on iPhone and iPad.** Build order and branch plan: see `parkquest-redesign-sync-spec.md` §9.
