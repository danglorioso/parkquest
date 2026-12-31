import { useSyncExternalStore } from 'react';
import type { BadgeColorFamily, BadgeColors, BadgeCondition } from '@parkquest/types';
import { req } from '@/lib/api';
import type { SignupPlatform, SignupStepStats } from '@parkquest/types';

// The app's admin (v2.1 redesign, item 58) reads the web admin's own data:
// /api/admin/dashboard and /api/admin/pages/{section}. These types mirror
// apps/web/src/lib/admin*.ts; keep them in step when those change.

/**
 * Today is on every screen (Dan, Dec 19), not just the dashboard: since
 * midnight Eastern, with no prior period. The dashboard's cards
 * compare it with yesterday by now.
 */
export type AdminRange = 'today' | '7d' | '30d' | '90d' | 'all';
/** The dashboard's range: the same list now that every screen has Today. */
export type DashboardRange = AdminRange;

export const ADMIN_RANGES: { key: AdminRange; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All time' },
];

export const DASHBOARD_RANGES = ADMIN_RANGES;

// One range for every admin screen but the dashboard, which has its own and
// opens on Today (Dan, Dec 30). The web keeps them in the URL instead.
let currentRange: AdminRange = '30d';
let dashboardRange: DashboardRange = 'today';
const listeners = new Set<() => void>();
export function setAdminRange(r: AdminRange) {
  if (r === currentRange) return;
  currentRange = r;
  listeners.forEach(l => l());
}
export function setDashboardRange(r: DashboardRange) {
  if (r === dashboardRange) return;
  dashboardRange = r;
  listeners.forEach(l => l());
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function useAdminRange(): AdminRange {
  return useSyncExternalStore(subscribe, () => currentRange);
}
export function useDashboardRange(): DashboardRange {
  return useSyncExternalStore(subscribe, () => dashboardRange);
}

export interface Period { cur: number; prev: number | null }

export interface RangeBounds {
  range: AdminRange;
  label: string;
  /** "prior 30 days"; null for all time and today. */
  priorLabel: string | null;
  /** "today", "in 30 days", "in all time". Optional: older servers don't send it. */
  during?: string;
  start: string;
  end: string;
  prevStart: string | null;
  prevEnd: string | null;
  since: string;
  unit: 'day' | 'week';
}

// ── Dashboard ────────────────────────────────────────────────────────────────

export type Metric = 'signups' | 'active' | 'visits' | 'posts' | 'likes' | 'comments' | 'friendships' | 'badges';

export interface SeriesPoint {
  bucket: string;
  signups: number; active: number; visits: number; posts: number;
  likes: number; comments: number; friendships: number; badges: number;
  downloads: number | null;
}

export type CheckStatus = 'ok' | 'warn' | 'bad';
export interface AttentionCheck { id: string; status: CheckStatus; label: string; detail?: string; href?: string }

export interface LatestEvent {
  type: ActivityType;
  at: string;
  actor: string | null;
  target: string | null;
  park: string | null;
  park_code: string | null;
  badge: string | null;
  detail: string | null;
  /** The Activity log's own fields. Missing from an older server. */
  day?: string;
  post_id?: number | null;
  notified?: boolean;
}

export interface AdminDashboard {
  range: DashboardRange;
  rangeLabel: string;
  priorLabel: string | null;
  start: string;
  end: string;
  unit: 'day' | 'week';
  /** What everything under the top cards covers: the range, or the last 7 days for Today. Missing from an older server, as is `top`. */
  detail?: { label: string; start: string; priorLabel: string | null };
  /** The cards at the top, in the range itself. */
  top?: { priorLabel: string | null; active: Period; visits: Period; posts: Period };
  members: { total: number; added: Period };
  periods: Record<Metric, Period>;
  series: SeriesPoint[];
  activeNow: { m15: number; today: number; d7: number; stickiness: number | null };
  appStore: {
    downloads: Period; impressions: Period; pageViews: Period;
    conversion: { cur: number | null; prev: number | null };
    hasAnalytics: boolean;
    devices: { device: string; downloads: number }[];
  };
  /** Missing from a website older than 2.2. */
  signupSteps?: SignupStepStats[];
  funnel: { impressions: number; downloads: number; accounts: number; firstVisit: number; week2: number; week2Eligible: number };
  reports: { open: number; added: Period; oldestOpenDays: number | null };
  attention: AttentionCheck[];
  heatmap: { dow: number; hour: number; count: number }[];
  calendar: { day: string; count: number }[];
  topParks: { park_code: string; name: string; designation: string | null; states: string; image_url: string | null; visits: number; rating: number | null; ratings: number }[];
  latest: LatestEvent[];
  installLinks: InstallLinkRow[];
  /** Only for the Today range. */
  today?: TodayStats | null;
  /** The members chart: each bucket of the range, or the last 7 days for Today. Missing from an older server. */
  growth?: GrowthPoint[];
}

export interface GrowthPoint {
  bucket: string;
  /** Accounts that exist now and were made by the end of the bucket. */
  members: number;
  /** People who did something or joined, so the new members are always part of it. */
  active: number;
  signups: number;
  /** Active members a day over the 7 days ending here, or a week over 4 weeks. Null for the last bucket, which isn't over yet. */
  activeAvg: number | null;
}

/** Today so far (Eastern, from midnight), whatever the range. */
export interface TodayStats {
  day: string;
  /** cur: today so far. prev: yesterday up to this time of day. */
  counts: Record<Metric, Period>;
  /** Today's new members, newest first. */
  joined: {
    clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null; at: string;
    signup_platform?: SignupPlatform | null;
    sign_in?: 'apple' | 'google' | 'email' | null;
  }[];
}

export interface InstallLinkRow {
  /** parkquest.me/<word>, or null for an App Store campaign that isn't one of our links. */
  word: string | null;
  where: string;
  campaign: string;
  taps: { ios: number; android: number; other: number };
  /** First-time App Store downloads through this campaign, about 2 days late. */
  downloads: number;
}

// ── App health (apps/web/src/lib/appHealth.ts) ───────────────────────────────

export type HealthStatus = 'ok' | 'warn' | 'bad';
export interface HealthCheck { id: string; status: HealthStatus; label: string; detail?: string; since: string; checkedAt: string }
export interface AppHealth { checks: HealthCheck[]; lastRunAt: string | null }
// push_* are this admin's own; email_signups is shared by every admin (the
// sign-up email goes to the one support inbox). Servers before Dec 25 don't send it.
export interface AdminAlertSettings { push_signups: boolean; push_health: boolean; email_signups?: boolean }

// ── Activity ─────────────────────────────────────────────────────────────────

export type ActivityType =
  | 'joined' | 'visit' | 'bucket' | 'post' | 'like' | 'comment' | 'badge'
  | 'friend_request' | 'friends' | 'report' | 'broadcast';

export const ACTIVITY_FILTERS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'visits', label: 'Visits' },
  { key: 'posts', label: 'Posts' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'badges', label: 'Badges' },
  { key: 'friends', label: 'Friends' },
  { key: 'joined', label: 'New members' },
  { key: 'reports', label: 'Reports' },
  { key: 'broadcasts', label: 'Broadcasts' },
];

export interface ActivityEvent {
  type: ActivityType;
  at: string;
  /** YYYY-MM-DD, Eastern. */
  day: string;
  actor: string | null;
  target: string | null;
  park: string | null;
  park_code: string | null;
  badge: string | null;
  post_id: number | null;
  detail: string | null;
  notified: boolean;
}

export interface ActivityPage {
  bounds: RangeBounds;
  counts: Record<string, number>;
  prevCounts: Record<string, number> | null;
  series: { bucket: string; count: number }[];
  /** Today only: per Eastern hour, 0 to 23, null for hours still to come. */
  hours?: { hour: number; count: number | null }[] | null;
  events: ActivityEvent[];
  hasMore: boolean;
}

// ── Users ────────────────────────────────────────────────────────────────────

export type UserStatus = 'new' | 'active' | 'dormant' | 'suspended' | 'deleted';

export interface AdminUser {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  created_at: string;
  national_parks: number;
  park_areas: number;
  posts: number;
  last_active: string | null;
  private: boolean;
  /** Where the account was made; null for members from before Dec 19, 2026 (and older APIs). */
  signup_platform?: SignupPlatform | null;
  email: string | null;
  sign_in: 'apple' | 'google' | 'email' | null;
  banned: boolean;
  last_signed_in_at: string | null;
  deleted: boolean;
  status: UserStatus;
}

export interface AdminUsers {
  bounds: RangeBounds;
  users: AdminUser[];
  clerk: 'ok' | 'down' | 'mismatch';
  joined: Period;
  active: Period;
}

// ── Posts ────────────────────────────────────────────────────────────────────

export const POST_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'comments', label: 'With comments' },
  { key: 'reported', label: 'Reported' },
  { key: 'no-photo', label: 'No photo' },
] as const;
export type PostFilter = (typeof POST_FILTERS)[number]['key'];

export interface AdminPost {
  id: number;
  photo: string | null;
  photo_count: number;
  caption: string | null;
  username: string | null;
  park: string | null;
  badge: string | null;
  visibility: string | null;
  created_at: string;
  likes: number;
  comments: number;
  reports: number;
  open_reports: number;
}

export interface AdminPosts {
  bounds: RangeBounds;
  tiles: Record<'posts' | 'posters' | 'likes' | 'comments', Period>;
  counts: Record<PostFilter, number>;
  openReported: number;
  posts: AdminPost[];
  hasMore: boolean;
}

// ── Visits ───────────────────────────────────────────────────────────────────

export const VISIT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'trips', label: 'Trips' },
  { key: 'past', label: 'Past trips' },
  { key: 'bucket', label: 'Bucket list' },
  { key: 'photos', label: 'With photos' },
] as const;
export type VisitFilter = (typeof VISIT_FILTERS)[number]['key'];

export interface AdminVisit {
  id: number;
  username: string | null;
  park: string;
  park_code: string;
  bucket: boolean;
  past: boolean;
  visited: string | null;
  precision: string | null;
  exact: boolean;
  visibility: string;
  rating: number | null;
  photos: number;
  created_at: string;
  day: string;
}

export interface AdminVisits {
  bounds: RangeBounds;
  tiles: Record<'visits' | 'people' | 'past' | 'bucket', Period>;
  rating: number | null;
  withPhotos: number;
  visibility: { private: number; friends: number; public: number };
  counts: Record<VisitFilter, number>;
  visits: AdminVisit[];
  hasMore: boolean;
}

// ── Badges ───────────────────────────────────────────────────────────────────

export interface AdminBadge {
  id: number;
  badge_id: string;
  name: string;
  description: string;
  emoji: string;
  tier: string;
  colors: BadgeColors | null;
  level: 1 | 2 | 3 | null;
  color_family: BadgeColorFamily | null;
  icon: string | null;
  enabled: boolean;
  conditions: BadgeCondition[];
  /** ISO time it goes live, or null if it's live. */
  release_at: string | null;
  earned: number;
  earned_in_range: number;
}

export interface AdminBadges {
  bounds: RangeBounds;
  badges: AdminBadge[];
  members: number;
  membersWithBadge: number;
  earned: Period;
  parks: { park_code: string; name: string }[];
  collections: { slug: string; name: string }[];
}

// ── Parks ────────────────────────────────────────────────────────────────────

export interface AdminPark {
  park_code: string;
  name: string;
  designation: string | null;
  is_national_park: boolean;
  states: string;
  image_url: string | null;
  /** Has a full stamp, shown instead of the drawn one. */
  full_stamp: boolean;
  visits: number;
  bucket: number;
  posts: number;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  /** Share of "yes" answers, 0–100, or null with no answers. */
  would_return: number | null;
  answered: number;
}

export interface AdminParks {
  bounds: RangeBounds;
  parks: AdminPark[];
  visits: Period;
  parksVisited: Period;
  rating: { cur: number | null; prev: number | null };
}

// ── Reports ──────────────────────────────────────────────────────────────────

export interface ReportsSummary {
  bounds: RangeBounds;
  byStatus: Record<'open' | 'dismissed' | 'actioned', number>;
  added: Period;
  resolved: Period;
  medianHours: { cur: number | null; prev: number | null };
  oldestOpen: string | null;
  recent: {
    id: number; target_type: string; reason: string; status: string; reviewer: string | null; target_username: string | null;
    created_at: string; reviewed_at: string; hours: number;
  }[];
}

// ── Fetchers ─────────────────────────────────────────────────────────────────

/** Members active in the last 15 minutes. */
export async function getAdminActiveNow(tok: string): Promise<number> {
  return (await req<{ now: number }>('/api/admin/active-now', tok)).now;
}

export const getAdminDashboard = (token: string, range: DashboardRange) =>
  req<AdminDashboard>(`/api/admin/dashboard?range=${range}`, token);

/** The latest automatic run (every 10 minutes). */
export const getAdminHealth = (token: string) => req<AppHealth>('/api/admin/health', token);
/** Runs every check now. */
export const runAdminHealth = (token: string) => req<AppHealth>('/api/admin/health', token, { method: 'POST' });

export const getAdminAlerts = (token: string) => req<AdminAlertSettings>('/api/admin/alerts', token);
export const setAdminAlerts = (token: string, patch: Partial<AdminAlertSettings>) =>
  req<AdminAlertSettings>('/api/admin/alerts', token, { method: 'PUT', body: JSON.stringify(patch) });

/** Sends a real test email to the signed-in admin's own address. */
export const sendAdminTestEmail = (token: string) =>
  req<{ sent: boolean; to: string }>('/api/admin/email-health', token, { method: 'POST' });

interface Sections {
  activity: ActivityPage;
  users: AdminUsers;
  posts: AdminPosts;
  visits: AdminVisits;
  badges: AdminBadges;
  parks: AdminParks;
  reports: ReportsSummary;
}

/** The Activity log as CSV text, in the same range and filter. */
export async function getActivityCsv(token: string, range: AdminRange, type: string): Promise<string> {
  const res = await fetch(`${process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/admin/activity/export?range=${range}&type=${type}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function getAdminPage<S extends keyof Sections>(
  token: string, section: S, range: AdminRange, opts: { filter?: string; page?: number } = {},
) {
  const q = new URLSearchParams({ range });
  if (opts.filter) q.set('filter', opts.filter);
  if (opts.page && opts.page > 1) q.set('page', String(opts.page));
  return req<Sections[S]>(`/api/admin/pages/${section}?${q}`, token);
}
