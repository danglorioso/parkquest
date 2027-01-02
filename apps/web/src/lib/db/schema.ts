import {
  pgTable, text, timestamp, varchar, integer, smallint, real,
  serial, jsonb, boolean, unique, primaryKey, date,
} from 'drizzle-orm/pg-core';

export const parks = pgTable('parks', {
  park_code: varchar('park_code', { length: 10 }).notNull().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  states: varchar('states', { length: 100 }).notNull(),
  description: text('description'),
  latitude: varchar('latitude', { length: 50 }),
  longitude: varchar('longitude', { length: 50 }),
  image_url: text('image_url'),
  // Custom center icons from before full stamps (park_stamps). Only app 2.0.5
  // and earlier draw them, from the API responses that still send this column;
  // nothing writes it. Drop both once nobody is on those versions.
  stamp_glyph: jsonb('stamp_glyph'),
  // Raw NPS `designation` string (e.g. "National Historical Park") — display/
  // filter use, not authoritative for badge scoping since NPS's own text is
  // inconsistent (46+ variant spellings across the full unit list).
  designation: varchar('designation', { length: 100 }),
  // Curated flag for the National Parks (Chiricahua joined 2026-10-20 —
  // future redesignations get flipped by hand, see
  // scripts/promote-chiricahua-national-park.mjs), decoupled from the raw
  // `designation` text above — the "visit every park" badge and any other
  // "classic" logic must key off this, not off designation string
  // matching, so expanding into new designations later can never silently
  // change what that badge means to someone mid-progress.
  is_national_park: boolean('is_national_park').notNull().default(false),
  created_at: timestamp('created_at').defaultNow(),
});

// Full park stamps (v2 stamp files, v2.1 redesign): the complete one-ink stamp
// SVG for a park, uploaded at /admin/parks and served by
// /api/parks/[code]/stamp. Kept out of `parks` so queries that read whole
// park rows don't carry it, and so the live app never sees it. `svg` is the
// server's sanitized copy (lib/stampSvg.ts), never the upload; `ink` is its
// default color; `version` is a hash of svg, for cache-busting image URLs.
export const parkStamps = pgTable('park_stamps', {
  park_code: varchar('park_code', { length: 10 }).notNull().primaryKey().references(() => parks.park_code, { onDelete: 'cascade' }),
  svg: text('svg').notNull(),
  ink: varchar('ink', { length: 7 }).notNull(),
  version: varchar('version', { length: 16 }).notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// Audit log for every admin-side parks write — Add park, Edit park, NPS sync
// applies, and reverts (scripts/create-park-changes-table.mjs). Each row is
// inserted in the same SQL statement as the write it records (see
// writeParkChange in lib/parkAdmin.ts). before/after are full snapshots of
// the editable fields (ParkSnapshot); before is null for 'create'. No FK on
// park_code: parks are never deleted, and the log must outlive any rename.
export type ParkSnapshot = Pick<
  typeof parks.$inferSelect,
  'name' | 'states' | 'designation' | 'is_national_park' | 'latitude' | 'longitude' | 'description' | 'image_url'
>;

export const parkChanges = pgTable('park_changes', {
  id: serial('id').primaryKey(),
  park_code: varchar('park_code', { length: 10 }).notNull(),
  action: varchar('action', { length: 20 }).notNull(), // 'create' | 'update' | 'sync' | 'revert'
  before: jsonb('before').$type<ParkSnapshot>(),
  after: jsonb('after').$type<ParkSnapshot>().notNull(),
  changed_fields: jsonb('changed_fields').$type<string[]>().notNull(),
  admin_clerk_user_id: varchar('admin_clerk_user_id', { length: 255 }).notNull(),
  reverts_change_id: integer('reverts_change_id'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const userProfiles = pgTable('user_profiles', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull().primaryKey(),
  username: varchar('username', { length: 50 }).notNull().unique(),
  display_name: varchar('display_name', { length: 100 }),
  bio: text('bio'),
  avatar_url: text('avatar_url'),
  last_seen_at: timestamp('last_seen_at'), // updated by touchActivity() on authed reads
  // Mirrors Clerk publicMetadata.role === 'admin'. Synced lazily by
  // requireAdmin() — Clerk is the source of truth for authZ; this column
  // only exists so feeds/comments can render the admin star without a
  // per-author Clerk lookup. Never grant access based on it.
  is_admin: boolean('is_admin').notNull().default(false),
  // Set whenever username/display_name actually changes value (not on every
  // PUT — the mobile edit screen resends both on every save). Backs the
  // once-per-week rename cooldown in /api/profile.
  username_changed_at: timestamp('username_changed_at'),
  display_name_changed_at: timestamp('display_name_changed_at'),
  // Where the account was made: 'iphone' | 'ipad' | 'ios' | 'android' | 'web'
  // (SignupPlatform in @parkquest/types). Set once by touchActivity() on a new
  // account's first visit; null for members from before Dec 19, 2026.
  signup_platform: varchar('signup_platform', { length: 16 }),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

// One row per user per Eastern-time day, upserted by touchActivity() — the
// concrete "opened the app" record behind the admin dashboard's DAU stats.
// Write actions (posts/likes/...) are visible in their own tables; this
// exists so read-only sessions count too.
export const userActivityDays = pgTable('user_activity_days', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  day: date('day').notNull(),
  last_seen_at: timestamp('last_seen_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.clerk_user_id, t.day] })]);

export const visits = pgTable('visits', {
  id: serial('id').primaryKey(),
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  park_code: varchar('park_code', { length: 10 }).notNull().references(() => parks.park_code),
  visited_date: timestamp('visited_date'), // null = bucket list item
  end_date: timestamp('end_date'),         // null = single-day visit
  // false = user only entered a month/year (day is a placeholder, always 1) —
  // display code should format these as "March 2026", not "March 1, 2026"
  visited_date_exact: boolean('visited_date_exact').notNull().default(true),
  // 'year' = only the year is known (v2.1 redesign's Add past trips; the date is
  // January 1 and visited_date_exact is false). Null = visited_date_exact
  // decides. Read it through visitDatePrecision in lib/visitDates.ts.
  visited_date_precision: varchar('visited_date_precision', { length: 5 }),
  end_date_exact: boolean('end_date_exact').notNull().default(true),
  rating: real('rating'),
  crowd: integer('crowd'),                 // 1-5 scale
  difficulty: integer('difficulty'),       // 1-5 scale
  weather_conditions: jsonb('weather_conditions').$type<string[]>(),
  activities: jsonb('activities').$type<string[]>(),
  companions: jsonb('companions').$type<string[]>(), // clerk_user_ids
  would_return: varchar('would_return', { length: 10 }), // 'yes' | 'maybe' | 'no'
  highlight: text('highlight'),
  title: varchar('title', { length: 255 }),
  notes: text('notes'),
  photos: jsonb('photos').$type<string[]>(),
  cover_photo: text('cover_photo'),
  visibility: varchar('visibility', { length: 20 }).default('private'), // 'public' | 'friends' | 'private'
  is_bucket_list: boolean('is_bucket_list').default(false),
  // Attached hike stats, imported from a user-uploaded GPX file (see log-visit's
  // "Hike" step and lib/gpx.ts on mobile)
  distance_meters: real('distance_meters'),
  duration_seconds: integer('duration_seconds'),
  elevation_gain_meters: real('elevation_gain_meters'),
  route_polyline: text('route_polyline'), // Google-encoded polyline
  external_source: varchar('external_source', { length: 20 }), // 'gpx'
  external_activity_id: varchar('external_activity_id', { length: 64 }), // unused for gpx, kept for a future linked-account source
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

export const posts = pgTable('posts', {
  id: serial('id').primaryKey(),
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  park_code: varchar('park_code', { length: 10 }).references(() => parks.park_code),
  visit_id: integer('visit_id').references(() => visits.id, { onDelete: 'set null' }),
  caption: text('caption'),
  photos: jsonb('photos').$type<{ url: string; key: string; name: string }[]>(),
  quoted_post_id: integer('quoted_post_id'),  // set for quote/repost posts
  badge_id: varchar('badge_id', { length: 100 }), // set for badge share posts
  // Random ID for the post's link. The database makes it (see scripts/add-post-share-ids.mjs).
  share_id: varchar('share_id', { length: 16 }).unique(),
  // 'public' | 'friends' | 'private' — for visit posts the linked visit's
  // visibility takes precedence (the visit is the source of truth)
  visibility: varchar('visibility', { length: 20 }).default('public'),
  // A random ID the iPhone app makes for a visit it queued offline (its
  // outbox, 2.1.1). A repeat POST with the same ID returns this post instead
  // of making a second one. See scripts/add-posts-client-id.mjs.
  client_id: varchar('client_id', { length: 64 }),
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
});

export const friendships = pgTable('friendships', {
  id: serial('id').primaryKey(),
  requester_id: varchar('requester_id', { length: 255 }).notNull(),
  recipient_id: varchar('recipient_id', { length: 255 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('pending'), // 'pending' | 'accepted' | 'rejected'
  created_at: timestamp('created_at').defaultNow(),
  updated_at: timestamp('updated_at').defaultNow(),
}, (t) => [unique().on(t.requester_id, t.recipient_id)]);

export const likes = pgTable('likes', {
  user_id: varchar('user_id', { length: 255 }).notNull(),
  post_id: integer('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at').defaultNow(),
}, (t) => [primaryKey({ columns: [t.user_id, t.post_id] })]);

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  post_id: integer('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  created_at: timestamp('created_at').defaultNow(),
});

export const userBadges = pgTable('user_badges', {
  id: serial('id').primaryKey(),
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  badge_id: varchar('badge_id', { length: 100 }).notNull(),
  earned_at: timestamp('earned_at').defaultNow().notNull(),
}, (t) => [unique().on(t.clerk_user_id, t.badge_id)]);

// Every badge — the original launch set and anything an admin has added since
// — is a row here. Evaluated through the condition engine in lib/badges.ts.
export const customBadges = pgTable('custom_badges', {
  id: serial('id').primaryKey(),
  badge_id: varchar('badge_id', { length: 100 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description').notNull(),
  emoji: varchar('emoji', { length: 20 }).notNull(),
  tier: varchar('tier', { length: 20 }).notNull().default('bronze'), // BadgeTier
  colors: jsonb('colors').$type<import('@parkquest/types').BadgeColors>(), // null = tier colors
  conditions: jsonb('conditions').$type<import('@parkquest/types').BadgeCondition[]>().notNull(),
  // v2.1 redesign fields (see BadgeDesign). Null until a badge has been given a design.
  level: smallint('level').$type<import('@parkquest/types').BadgeLevel>(),
  color_family: varchar('color_family', { length: 20 }).$type<import('@parkquest/types').BadgeColorFamily>(),
  icon: varchar('icon', { length: 40 }),
  enabled: boolean('enabled').default(true).notNull(),
  // When the badge goes live, for releasing a few at a time. Until then
  // nobody sees it or earns it. Null = live as soon as it's enabled.
  release_at: timestamp('release_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// One row for each person who has chosen interests or dismissed the check-in
// card. Suggestions aren't stored (see lib/interests.ts).
export const userInterests = pgTable('user_interests', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).primaryKey(),
  interests: jsonb('interests').$type<import('@parkquest/types').InterestId[]>(), // null = never chosen
  check_in_dismissed_at: timestamp('check_in_dismissed_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// Curated park sets on Explore. Hidden until enabled.
export const collections = pgTable('collections', {
  id: serial('id').primaryKey(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  subtitle: varchar('subtitle', { length: 100 }).notNull(),
  description: text('description').notNull(),
  icon: varchar('icon', { length: 40 }).notNull(),
  color_start: varchar('color_start', { length: 7 }).notNull(),
  color_end: varchar('color_end', { length: 7 }).notNull(),
  banner_image: text('banner_image'), // null = placeholder
  kind: varchar('kind', { length: 20 }).$type<import('@parkquest/types').CollectionKind>().notNull().default('parks'),
  enabled: boolean('enabled').default(false).notNull(),
  // When it shows on Explore, for seasonal ones. Null = as soon as it's on.
  release_at: timestamp('release_at'),
  // The days of the year it's on Explore, as MM-DD (lib/season.ts). Null = all year.
  season_start: varchar('season_start', { length: 5 }),
  season_end: varchar('season_end', { length: 5 }),
  sort_order: integer('sort_order').default(0).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// park_code isn't linked to parks. The admin API checks the codes, and reads
// skip any that aren't parks anymore.
export const collectionParks = pgTable('collection_parks', {
  collection_id: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  park_code: varchar('park_code', { length: 10 }).notNull(),
  sort_order: integer('sort_order').notNull(),
}, (t) => [primaryKey({ columns: [t.collection_id, t.park_code] })]);

// Unfinished logs, private to each person. Each person keeps the newest few (see lib/drafts.ts).
export const visitDrafts = pgTable('visit_drafts', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  id: varchar('id', { length: 64 }).notNull(), // made by the client
  kind: varchar('kind', { length: 20 }).$type<import('@parkquest/types').DraftKind>().notNull(),
  park_name: varchar('park_name', { length: 255 }),
  edit_visit_id: integer('edit_visit_id'),
  edit_post_id: integer('edit_post_id'),
  draft: jsonb('draft').$type<Record<string, unknown>>().notNull(),
  saved_at: timestamp('saved_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.clerk_user_id, t.id] })]);

// Only what each person has changed. Defaults are filled in when it's read.
export const userPreferences = pgTable('user_preferences', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).primaryKey(),
  notifications: jsonb('notifications').$type<Partial<import('@parkquest/types').NotificationPreferences>>().default({}).notNull(),
  map_view: jsonb('map_view').$type<import('@parkquest/types').MapView>(), // null = never saved
  privacy: jsonb('privacy').$type<Partial<import('@parkquest/types').PrivacyPreferences>>(), // null = never saved
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// Lines for the Explore greeting. Hidden until enabled.
export const greetings = pgTable('greetings', {
  id: serial('id').primaryKey(),
  text: varchar('text', { length: 80 }).notNull().unique(),
  kind: varchar('kind', { length: 20 }).$type<import('@parkquest/types').GreetingKind>().notNull(),
  conditions: jsonb('conditions').$type<import('@parkquest/types').GreetingConditions>().default({}).notNull(),
  enabled: boolean('enabled').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export type CustomBadgeRow = typeof customBadges.$inferSelect;
export type NewCustomBadgeRow = typeof customBadges.$inferInsert;

export type Park = typeof parks.$inferSelect;
export type NewPark = typeof parks.$inferInsert;
export type UserProfile = typeof userProfiles.$inferSelect;
export type NewUserProfile = typeof userProfiles.$inferInsert;
export type Visit = typeof visits.$inferSelect;
export type NewVisit = typeof visits.$inferInsert;
export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Friendship = typeof friendships.$inferSelect;
export type NewFriendship = typeof friendships.$inferInsert;
export type Like = typeof likes.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type NewComment = typeof comments.$inferInsert;
export type UserBadge = typeof userBadges.$inferSelect;

export const blocks = pgTable('blocks', {
  id: serial('id').primaryKey(),
  blocker_id: varchar('blocker_id', { length: 255 }).notNull(),
  blocked_id: varchar('blocked_id', { length: 255 }).notNull(),
  reason: text('reason'),
  created_at: timestamp('created_at').defaultNow().notNull(),
}, (t) => [unique().on(t.blocker_id, t.blocked_id)]);

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  reporter_id: varchar('reporter_id', { length: 255 }).notNull(),
  target_type: varchar('target_type', { length: 20 }).notNull(), // 'post' | 'comment' | 'user'
  target_id: varchar('target_id', { length: 255 }).notNull(),    // post.id / comment.id / clerk_user_id, stringified
  reason: varchar('reason', { length: 40 }).notNull(),           // 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'misleading' | 'blocked' | 'other'
  details: text('details'),
  status: varchar('status', { length: 20 }).notNull().default('open'), // 'open' | 'actioned' | 'dismissed'
  reviewed_by: varchar('reviewed_by', { length: 255 }),
  reviewed_at: timestamp('reviewed_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export type Block = typeof blocks.$inferSelect;
export type NewBlock = typeof blocks.$inferInsert;
export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;

export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  // Always attached server-side (auth'd user), even when the contact info is
  // blank, for abuse prevention/follow-up. The form says so. It becomes
  // 'deleted' when the account is deleted (see lib/deleteUser.ts).
  user_id: varchar('user_id', { length: 255 }).notNull(),
  category: varchar('category', { length: 20 }).notNull(), // 'bug' | 'suggestion' | 'question' | 'other'
  page: varchar('page', { length: 100 }),                  // which screen/section they were on, free text
  message: text('message').notNull(),
  contact_name: varchar('contact_name', { length: 255 }),   // optional
  contact_email: varchar('contact_email', { length: 255 }),
  status: varchar('status', { length: 20 }).notNull().default('open'), // 'open' | 'read' | 'resolved'
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  recipient_id: varchar('recipient_id', { length: 255 }).notNull(),
  actor_id: varchar('actor_id', { length: 255 }),
  type: varchar('type', { length: 50 }).notNull(), // 'friend_request' | 'friend_accepted' | 'like' | 'comment' | 'post' | 'visit_logged' | 'visit_tag' | 'badge_earned' | 'system' | 'recommendation'
  post_id: integer('post_id').references(() => posts.id, { onDelete: 'cascade' }),
  visit_id: integer('visit_id').references(() => visits.id, { onDelete: 'cascade' }),
  park_code: varchar('park_code', { length: 10 }).references(() => parks.park_code),
  metadata: jsonb('metadata').$type<{ message?: string; excerpt?: string; friendship_id?: number; badge_id?: string; badge_name?: string; badge_emoji?: string; title?: string; audience_label?: string; url?: string; resolved?: 'accepted' | 'declined'; trip?: { start: string | null; end: string | null; start_exact: boolean; end_exact: boolean; precision: string | null } }>(),
  read: boolean('read').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export type PushSubscription = typeof pushSubscriptions.$inferSelect;

export const expoPushTokens = pgTable('expo_push_tokens', {
  id: serial('id').primaryKey(),
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  token: text('token').notNull().unique(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// One row per calendar day, upserted from the App Store Connect Sales
// Reports API (see src/lib/appStoreConnect.ts). Apple's own reports lag
// 24-48h, so a given day's row can be re-fetched and overwritten as later,
// more complete data becomes available.
export const appStoreDailyStats = pgTable('app_store_daily_stats', {
  report_date: date('report_date').notNull().primaryKey(),
  units: integer('units').notNull(),
  proceeds: real('proceeds').notNull(),
  proceeds_currency: varchar('proceeds_currency', { length: 3 }).notNull(),
  // Analytics Reports API metrics (impressions/page views/download splits) —
  // a separate Apple pipeline from the sales report above, so these arrive
  // on their own schedule. NULL = not fetched for this day yet, distinct
  // from a real zero.
  impressions: integer('impressions'),
  impressions_unique: integer('impressions_unique'),
  product_page_views: integer('product_page_views'),
  first_time_downloads: integer('first_time_downloads'),
  redownloads: integer('redownloads'),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export type AppStoreDailyStats = typeof appStoreDailyStats.$inferSelect;

// Per-device split of App Store downloads (admin dashboard's device donut),
// from the same Analytics "App Downloads" report — keyed by Apple's Device
// dimension (iPhone, iPad, Desktop, …).
export const appStoreDeviceDownloads = pgTable('app_store_device_downloads', {
  report_date: date('report_date').notNull(),
  device: varchar('device', { length: 64 }).notNull(),
  first_time_downloads: integer('first_time_downloads').notNull().default(0),
  redownloads: integer('redownloads').notNull().default(0),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.report_date, t.device] })]);

export type AppStoreDeviceDownloads = typeof appStoreDeviceDownloads.$inferSelect;

// Taps on the install links (lib/installLinks.ts), by day (America/New_York),
// campaign and device (ios / android / other). Link-preview bots aren't counted.
export const installLinkClicks = pgTable('install_link_clicks', {
  day: date('day').notNull(),
  campaign: varchar('campaign', { length: 40 }).notNull(),
  device: varchar('device', { length: 16 }).notNull(),
  clicks: integer('clicks').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.campaign, t.device] })]);

// App Store downloads by campaign (the ct of an install link), from the same
// Analytics "App Downloads" report as app_store_device_downloads. Only
// downloads that came through a campaign link have a row.
export const appStoreCampaignDownloads = pgTable('app_store_campaign_downloads', {
  report_date: date('report_date').notNull(),
  campaign: varchar('campaign', { length: 64 }).notNull(),
  first_time_downloads: integer('first_time_downloads').notNull().default(0),
  redownloads: integer('redownloads').notNull().default(0),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.report_date, t.campaign] })]);

// App health (lib/appHealth.ts): the latest result of each check, written by
// the every-10-minutes cron. fail_count is how many runs in a row it has
// failed; alerted_at is set while an alert for the current failure is out.
export const healthChecks = pgTable('health_checks', {
  id: varchar('id', { length: 40 }).notNull().primaryKey(),
  status: varchar('status', { length: 8 }).notNull(),
  label: text('label').notNull(),
  detail: text('detail'),
  checked_at: timestamp('checked_at').defaultNow().notNull(),
  status_since: timestamp('status_since').defaultNow().notNull(),
  fail_count: integer('fail_count').notNull().default(0),
  alerted_at: timestamp('alerted_at'),
});

export type HealthCheckRow = typeof healthChecks.$inferSelect;

// Usage alerts (lib/usageAlerts.ts): the last email sent about each plan limit.
// Another goes out only in a new billing cycle or at a higher level.
export const usageAlerts = pgTable('usage_alerts', {
  id: varchar('id', { length: 64 }).notNull().primaryKey(),
  period_end: timestamp('period_end').notNull(),
  level: integer('level').notNull(),
  alerted_at: timestamp('alerted_at').defaultNow().notNull(),
});

// Admin alert switches (lib/adminAlerts.ts), one row per admin who has
// changed one. Push alerts only go to admins who turned them on.
export const adminAlertSettings = pgTable('admin_alert_settings', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull().primaryKey(),
  push_signups: boolean('push_signups').notNull().default(false),
  push_health: boolean('push_health').notNull().default(false),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// App-wide switches admins share (lib/appSettings.ts), one row per key, such
// as whether new sign-ups are emailed to the support inbox. A key with no
// row uses its default.
export const appSettings = pgTable('app_settings', {
  key: varchar('key', { length: 64 }).notNull().primaryKey(),
  value: jsonb('value').notNull(),
  updated_by: varchar('updated_by', { length: 255 }),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// Usernames an admin has set aside (admin › Usernames), on top of the
// RESERVED_USERNAMES in @parkquest/types that are always reserved. Nobody new
// can take one; whoever already has it keeps it. Lowercase, 3 to 20 characters.
export const reservedUsernames = pgTable('reserved_usernames', {
  username: varchar('username', { length: 20 }).notNull().primaryKey(),
  note: text('note'),
  reserved_by: varchar('reserved_by', { length: 255 }).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export type ReservedUsernameRow = typeof reservedUsernames.$inferSelect;

// Favorite parks (lib/favorites.ts): each person's ranked list, one row per
// park, lowest position first. Positions can have gaps. A park shows only while
// they have a dated visit to it.
export const favoriteParks = pgTable('favorite_parks', {
  clerk_user_id: varchar('clerk_user_id', { length: 255 }).notNull(),
  park_code: varchar('park_code', { length: 10 }).notNull().references(() => parks.park_code),
  position: integer('position').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.clerk_user_id, t.park_code] })]);

// Sign-up attempts (lib/signupSteps.ts), one row each, so admins can see which
// screen people leave on. Anonymous: `id` is random and made for the attempt,
// and nothing here says who it was.
export const signupAttempts = pgTable('signup_attempts', {
  id: varchar('id', { length: 36 }).notNull().primaryKey(),
  /** False for previews, TestFlight, and local work, which share this database. */
  live: boolean('live').notNull(),
  platform: varchar('platform', { length: 16 }),
  seq: integer('seq').notNull(),
  step: varchar('step', { length: 16 }).notNull(),
  seen: text('seen').array().notNull(),
  method: varchar('method', { length: 16 }),
  problem: varchar('problem', { length: 64 }),
  outcome: varchar('outcome', { length: 16 }),
  started_at: timestamp('started_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

// Admin broadcasts waiting for their time (lib/scheduledBroadcasts.ts). A row
// is deleted once it's sent or canceled; what was sent is in `notifications`.
export const scheduledBroadcasts = pgTable('scheduled_broadcasts', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 80 }).notNull(),
  message: varchar('message', { length: 300 }).notNull(),
  audience: varchar('audience', { length: 16 }).$type<'all' | 'segment' | 'users'>().notNull(),
  audience_label: varchar('audience_label', { length: 120 }).notNull(),
  filters: jsonb('filters').$type<({ type: 'min_visits'; value: number } | { type: 'visited_park'; park_code: string })[]>().notNull().default([]),
  user_ids: jsonb('user_ids').$type<string[]>().notNull().default([]),
  /** The page it opens when tapped (packages/types/src/broadcastLinks.ts). */
  url: varchar('url', { length: 200 }),
  send_at: timestamp('send_at', { withTimezone: true }).notNull(),
  created_by: varchar('created_by', { length: 255 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  /** When sending began. Set once, so it can never go out twice. */
  started_at: timestamp('started_at', { withTimezone: true }),
});
