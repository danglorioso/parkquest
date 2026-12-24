# ParkQuest: account, settings, support, notifications and admin placement (v2.1 redesign)

These all exist today and must survive the v2.1 redesign. This doc says where each one lives in the new information architecture on both platforms.

## What exists today (commit `26d6092`)

Mobile, at the bottom of the Profile tab (`(tabs)/profile/index.tsx` ~L1075–1135):
- **SUPPORT PARKQUEST**
  - **Invite a friend** ("Share the ParkQuest download link"), using the system share sheet.
  - **Send feedback**, which opens `components/FeedbackSheet.tsx` with categories Bug report / Suggestion / Question / Other and a placeholder per category.
- **ACCOUNT**
  - **Settings** (→ `profile/edit`)
  - **Sign out**
- **ADMIN** (only when `publicMetadata.role === 'admin'`)
  - **Admin Dashboard** (→ `/admin`)

Settings sub-screens: `profile/edit` (profile fields, appearance, default map view, offline data, delete account), `profile/security` (Sign-in & security), `profile/moderation` (Privacy & moderation).

Notifications today:
- Mobile: a 🔔 bell in the app header (next to search and settings) opens a **Notifications sheet** (`components/NotificationCenter.tsx`).
  - Items: friend visited a park, liked your post, posted at a park, and more.
  - Swipe a row left to reveal **Unread**, swipe the sheet down to close.
  - Footer: "Push notifications: On · Manage".
- Web: a bell in the sidebar footer (`components/desktop/NotificationCenter.tsx`), plus `PushPermissionPrompt.tsx`.

Web other: `settings/`, `components/EditProfileDialog.tsx`, `AccountDropdown.tsx`, `support/` (contact form), and `/admin` (role-guarded).

## Notifications in the v2.1 redesign

- **Mobile:**
  - The header bell moves to the **top-right of Discover** (home), next to the avatar, with a red unread dot or count. It's also reachable from You.
  - Tapping it opens the same `NotificationCenter` sheet (restyled, glass sheet), keeping every gesture.
  - Add filter chips at the top (All · Friends · Likes & comments · Badges), plus a "Mark all read" action.
  - The **You tab icon** shows a small badge dot when there are unread notifications, so it's visible from any tab.
- **Web:**
  - The **bell in the sidebar footer** (already in the v2.1 redesign mock as a visual) opens a **popover panel** anchored to it, about 380px wide.
  - It has the same rows, the same filters, "Mark all read", and "Notification settings →".
  - Unread rows get a tinted background.
- **Settings → Notifications:** per-type toggles (friend visits, likes, comments, friend requests, badge earned, admin broadcasts) for push and in-app. This extends today's "Push notifications: On · Manage".
- **v2.1 redesign mock status:**
  - Web shows the bell button but it doesn't open anything yet.
  - The mobile mocks have no bell yet, and this needs adding in the merged mobile page.

## Placement of account, support and settings

**Mobile: bottom of the You tab** (keeps the current pattern, restyled as grouped iOS lists with glass section headers). Order:
1. **Support ParkQuest**
   - **Invite a friend:** the system share sheet with the App Store link. Optionally attach the user's passport image ("Join me on ParkQuest").
   - **Send feedback:** keep `FeedbackSheet` exactly as it is (4 categories), restyled.
   - Optional later: **Rate ParkQuest** (`SKStoreReviewController`).
2. **Account**
   - **Settings** opens the Settings hub, which links to: Profile · Email · Sign-in & security · Privacy & moderation (default visibility, location, blocked users, reports) · Appearance (Light/Dark/System + 4 themes) · Notifications · Default map view · Interests (new) · Passport preferences (new) · Offline data · **Help & feedback** (Send feedback and Invite a friend appear here too, so they're reachable from inside Settings as well) · Legal (Terms, Privacy) · Delete account · version string.
   - **Sign out**
3. **Admin** (role-gated, unchanged behavior): the **Admin Dashboard** row.

**Web: the account menu** in the sidebar footer (avatar ▾). Order:
- Settings (same sections as mobile, laid out as a single page with an anchored left list)
- Send feedback (the same 4-category form as a modal; the `/support` page keeps the longer contact form)
- Invite a friend (copy link + share)
- Sign out
- **Admin** (role-gated; opens `/admin`, which keeps its own top nav and "ADMIN" pill)

## Admin, on every platform

**Requirement from the owner:** admin must exist on **all** platforms (web, iOS, and Android later), with the same capabilities.

| Area | Web `/admin` | Mobile `admin/` |
|---|---|---|
| Dashboard (stats, charts, usage gauges) | ✅ | ✅ index |
| Reports queue (Open / Dismissed / Actioned; Dismiss · Remove content · Ban user) | ✅ | ✅ |
| Users | ✅ | ✅ |
| Posts | ✅ | ✅ |
| Visits | ✅ | ✅ |
| Badges (editor) | ✅ | ✅ |
| Parks (sync from NPS, editor, stamp glyphs, change history and revert) | ✅ | ✅ (check parity for sync and stamp glyphs) |
| Broadcast (notifications) | ✅ | ❓ |
| Activity log | ✅ | ❓ |
| Email health | ✅ | ❓ |

**v2.1 redesign scope:** same functions and data; shared tokens; dark mode; Liquid Glass for the admin tab nav on iOS. **Next step:** the owner will share the specifics of what each admin screen shows. Document each screen's fields and actions here before restyling, and close the ❓ parity gaps.
