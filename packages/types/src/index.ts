export * from './parkStamps';
export * from './stampFilter';
export * from './parkTypes';
export * from './nationalParkCount';
export * from './parkNames';
export * from './tokens';
export * from './interests';
export * from './collections';
export * from './preferences';
export * from './drafts';
export * from './username';
export * from './signUpForm';
export * from './signupSteps';
export * from './greetings';
export * from './people';
export * from './links';
export * from './statsRanks';
export * from './mostVisited';
export * from './taste';
export * from './picks';
export * from './greetingPick';
export * from './lineIcons';
export * from './adminStar';
export * from './greatNow';
export * from './badgePatch';
export * from './badgeIcons';
export * from './badgeRarity';
export * from './mrz';
export * from './temperature';
export * from './distance';
export * from './route';
export * from './favorites';
export * from './parkLive';
export * from './parkPlan';

export type ParkStatus = 'unvisited' | 'bucket_list' | 'visited';

/**
 * How much of a visit's date is known: the exact day, a month and year, or just
 * a year (v2.1 redesign; Add past trips). APIs return it next to each visit date.
 */
export type DatePrecision = 'day' | 'month' | 'year';
export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'legendary';

export interface Park {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  created_at: Date | null;
}

export interface PhotoMeta {
  url: string;
  key: string;
  name: string;
}

export interface Visit {
  id: number;
  clerk_user_id: string;
  park_code: string;
  visited_date: Date | null;
  rating: number | null;
  title: string | null;
  notes: string | null;
  photos: PhotoMeta[] | null;
  visibility: string | null;
  is_bucket_list: boolean | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface UserProfile {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export type FriendshipStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

export interface PublicProfile extends UserProfile {
  parks_visited: number;
  friend_count: number;
  friendship_status: FriendshipStatus;
}

export interface Post {
  id: number;
  clerk_user_id: string;
  park_code: string | null;
  visit_id: number | null;
  caption: string | null;
  photos: PhotoMeta[] | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface EnrichedPost extends Post {
  park_name: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
}

export interface Friend {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  friends_since: Date | null;
}

export interface FriendRequest {
  friendship_id: number;
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  requested_at: Date | null;
}

export interface EnrichedComment {
  id: number;
  content: string;
  created_at: Date | null;
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

export type ReportTargetType = 'post' | 'comment' | 'user';
export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'misleading' | 'blocked' | 'other';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

export interface Report {
  id: number;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  created_at: Date | null;
}

export type FeedbackCategory = 'bug' | 'suggestion' | 'question' | 'other';

export interface Feedback {
  id: number;
  user_id: string;
  category: FeedbackCategory;
  page: string | null;
  message: string;
  contact_name: string | null;
  contact_email: string | null;
  status: 'open' | 'read' | 'resolved';
  created_at: Date | null;
}

export interface EnrichedReport extends Report {
  reporter_username: string | null;
  target_user_id: string | null; // clerk id of the reported user / content author
  target_username: string | null;
  target_display_name: string | null;
  target_content: string | null; // post caption / comment content, when applicable
  target_photos: string[] | null; // post photos, when target_type is 'post'
}

export interface BlockedUser {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  blocked_at: Date | null;
}

/** Optional per-badge color pair; when absent, clients fall back to the tier palette. */
export interface BadgeColors {
  fill: string;  // main color, hex
  light: string; // lighter accent, hex
}

/** Difficulty. Never shown to users: it only sets how detailed the patch's finish is. */
export type BadgeLevel = 1 | 2 | 3;

/** The patch's color series. */
export type BadgeColorFamily = 'forest' | 'canyon' | 'glacier' | 'gold' | 'ember' | 'legend';

/**
 * The v2.1 redesign's patch fields. Older API responses don't have them, and they're
 * null for badges without a design yet, so be ready to fall back to `emoji` and
 * `tier`. Some `icon` names are stored before their icon has been drawn.
 */
export interface BadgeDesign {
  level?: BadgeLevel | null;
  color_family?: BadgeColorFamily | null;
  icon?: string | null;
}

export interface Badge extends BadgeDesign {
  id: string;
  name: string;
  description: string;
  emoji: string;
  tier: BadgeTier;
  colors?: BadgeColors | null;
  earned: boolean;
  earned_at: Date | null;
  progress_current: number | null;
  progress_target: number | null;
  /** v2.1 redesign lightbox: what the badge counts, one sentence per condition. */
  what_counts?: string[];
  /** Share of members holding the badge, 0–100, rounded to the nearest 5 (roundBadgePct). Null with no members. */
  earned_pct?: number | null;
}

export interface UserStats {
  parksVisited: number;
  totalParks: number;
  statesVisited: number;
  bucketListCount: number;
  parksThisYear: number;
  maxParksInAYear: number;
}

export interface BadgesResponse {
  badges: Badge[];
  stats: UserStats;
  /** v2.1 redesign: ids of the badges awarded by this request (just earned). */
  newly_earned?: string[];
}

// ── Custom badges (admin-defined) ───────────────────────────────────────────

/**
 * A single earning condition for an admin-defined badge. All conditions on a
 * badge must hold (AND). Numeric types compare a user stat against `count`.
 */
export type BadgeConditionType =
  | 'parks_visited'          // unique parks visited >= count, within `scope`
  | 'all_parks_visited'      // visited every park in `scope` (count ignored)
  | 'states_visited'         // unique states visited >= count
  | 'bucket_list_count'      // bucket list items >= count
  | 'total_visits'           // total visit logs (trips) >= count
  | 'visits_to_single_park'  // most trips logged to any one park >= count
  | 'parks_in_year'          // unique parks visited in one calendar year >= count
  | 'visits_in_year'         // visit logs in one calendar year >= count
  | 'specific_parks'         // visited a specific collection of parks
  | 'completed_collection'   // visited every park in one Explore collection (collectionSlug)
  | 'parks_in_one_day'       // most different parks visited on any one day >= count
  | 'seasons_visited'        // seasons with a trip >= count (samePark: all at one park)
  | 'visit_on_date';         // a trip in `month` (on `day`, if set), in >= count different years

/**
 * Which slice of `parks` a `parks_visited`/`all_parks_visited` condition
 * counts against. 'national_park' is the curated National Parks — NOT "any area the NPS
 * operates" (that ambiguity is exactly why this isn't just called "parks").
 * Defaults to 'national_park' when omitted, since every badge written before
 * this field existed was implicitly scoped to the only parks that existed
 * then — never default new conditions to 'all' without saying so explicitly.
 */
export type BadgeParkScope = 'national_park' | 'historic_park' | 'monument' | 'historic_site' | 'preserve' | 'recreation_area' | 'seashore' | 'all';

export interface BadgeCondition {
  type: BadgeConditionType;
  /** parks_visited / all_parks_visited only. Defaults to 'national_park'. */
  scope?: BadgeParkScope;
  /** Threshold for numeric types; for specific_parks + mode 'any', how many of the listed parks. */
  count?: number;
  /** specific_parks only: the park collection. */
  parkCodes?: string[];
  /** specific_parks only: visit 'all' listed parks, or 'any' `count` of them. Defaults to 'all'. */
  mode?: 'all' | 'any';
  /** completed_collection only: the collection's slug. */
  collectionSlug?: string;
  /** parks_in_year only: count the parks of a single state, so the year's
      parks have to share one. */
  sameState?: boolean;
  /** seasons_visited only: the seasons have to be at one park. */
  samePark?: boolean;
  /** visit_on_date only: the month, 1 to 12. */
  month?: number;
  /** visit_on_date only: the day of the month, 1 to 31. Leave it out for any day in the month. */
  day?: number;
}

export interface CustomBadge extends BadgeDesign {
  id: number;
  badge_id: string;
  name: string;
  description: string;
  emoji: string;
  tier: BadgeTier;
  colors?: BadgeColors | null;
  conditions: BadgeCondition[];
  enabled: boolean;
  /** When the badge goes live. Until then nobody sees it or earns it; null = live now. */
  release_at: Date | null;
  created_at: Date | null;
  updated_at: Date | null;
}

/** Minimal display info for any badge (static or custom), for rendering share posts etc. */
export interface BadgeDef extends BadgeDesign {
  id: string;
  name: string;
  description: string;
  emoji: string;
  tier: BadgeTier;
  colors?: BadgeColors | null;
}

// Convenience type for park + visit status on map/list views
export interface ParkWithStatus extends Park {
  status: ParkStatus;
  visit?: Visit;
}
export * from './visitation';
export * from './hiddenStamps';
export * from './signupPlatform';
export * from './openNow';
export * from './weather';
export * from './broadcastLinks';
