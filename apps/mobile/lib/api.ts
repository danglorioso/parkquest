import type { StatsRanks, EnrichedPost, EnrichedComment, PublicProfile, UserProfile, ParkWithStatus, BadgesResponse, Friend, FriendRequest, BlockedUser, ReportTargetType, ReportReason, EnrichedReport, Report, FeedbackCategory } from '@parkquest/types';

import { CLIENT_HEADERS } from '@/lib/clientPlatform';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export async function req<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...CLIENT_HEADERS,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const { error, code } = body as { error?: string; code?: string };
    throw Object.assign(new Error(error ?? `HTTP ${res.status}`), code ? { code } : {});
  }
  return res.json() as Promise<T>;
}

// ── Activity ───────────────────────────────────────────────────────────────────

export type ActivityEvent =
  | { type: 'visit' | 'bucket' | 'post'; user_id: string; username: string | null; display_name: string | null; avatar_url: string | null; park_name: string | null; created_at: string | null }
  | { type: 'badge'; user_id: string; username: string | null; display_name: string | null; avatar_url: string | null; badge_id: string; badge_name: string; badge_emoji: string; created_at: string | null };

export const getActivity = (token: string) =>
  req<ActivityEvent[]>('/api/activity', token);

// ── Feed & Posts ───────────────────────────────────────────────────────────────

export const getFeed = (token: string, offset = 0) =>
  req<EnrichedPost[]>(`/api/feed?limit=20&offset=${offset}`, token);

export const getPosts = (token: string | null, userId?: string, parkCode?: string, offset = 0) => {
  const params = new URLSearchParams({ limit: '20', offset: String(offset) });
  if (userId) params.set('userId', userId);
  if (parkCode) params.set('parkCode', parkCode);
  return req<EnrichedPost[]>(`/api/posts?${params}`, token);
};

export const createPost = (token: string, body: { caption?: string; photos?: { url: string; key: string; name: string }[]; park_code?: string }) =>
  req<EnrichedPost>('/api/posts', token, { method: 'POST', body: JSON.stringify(body) });

export const likePost = (token: string, postId: number) =>
  req('/api/likes', token, { method: 'POST', body: JSON.stringify({ postId }) });

export const unlikePost = (token: string, postId: number) =>
  req(`/api/likes?postId=${postId}`, token, { method: 'DELETE' });

export const getComments = (token: string | null, postId: number) =>
  req<EnrichedComment[]>(`/api/comments?postId=${postId}`, token);

export const addComment = (token: string, postId: number, content: string) =>
  req('/api/comments', token, { method: 'POST', body: JSON.stringify({ postId, content }) });

// ── Profile & Users ────────────────────────────────────────────────────────────

export const getOwnProfile = (token: string) =>
  req<UserProfile>('/api/profile', token);

export const updateProfile = (token: string, updates: Partial<Pick<UserProfile, 'username' | 'display_name' | 'bio' | 'avatar_url'>>) =>
  req<UserProfile>('/api/profile', token, { method: 'PUT', body: JSON.stringify(updates) });

export const getUserProfile = (token: string | null, userId: string) =>
  req<PublicProfile>(`/api/profile/${userId}`, token);

export interface UserPublicProfile {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  parks_visited: number;
  friend_count: number;
  friendship_status: 'none' | 'pending_sent' | 'pending_received' | 'accepted';
  friendship_id: number | null;
  is_own_profile: boolean;
  badges: { badge_id: string; earned_at: string | null; name: string; emoji: string; tier: string }[];
  recent_posts: EnrichedPost[];
  recent_visits: { park_code: string; name: string; states: string; visited_date: string | null; image_url: string | null }[];
}

export const getUserByUsername = (token: string | null, username: string) =>
  req<UserPublicProfile>(`/api/users/${username}`, token);

export const searchUsers = (token: string | null, query: string) =>
  req<PublicProfile[]>(`/api/users?search=${encodeURIComponent(query)}`, token);

export const getSuggestions = (token: string) =>
  req<Array<{ clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null; mutual_friends: number; shared_parks: number }>>('/api/users/suggestions', token);

// ── Friends ────────────────────────────────────────────────────────────────────

export const getFriends = (token: string, userId: string) =>
  req<Friend[]>(`/api/friends?userId=${userId}&type=friends`, token);

export const getPendingRequests = (token: string, userId: string) =>
  req<FriendRequest[]>(`/api/friends?userId=${userId}&type=pending_incoming`, token);

export const sendFriendRequest = (token: string, userId: string) =>
  req('/api/friends', token, { method: 'POST', body: JSON.stringify({ userId }) });

export const respondFriendRequest = (token: string, friendshipId: number, action: 'accept' | 'reject') =>
  req('/api/friends', token, { method: 'PATCH', body: JSON.stringify({ friendshipId, action }) });

export const removeFriend = (token: string, userId: string) =>
  req(`/api/friends?userId=${userId}`, token, { method: 'DELETE' });

// ── Reports & Blocks ───────────────────────────────────────────────────────────

export const reportContent = (
  token: string,
  targetType: ReportTargetType,
  targetId: string | number,
  reason: ReportReason,
  details?: string,
) => req('/api/reports', token, {
  method: 'POST',
  body: JSON.stringify({ targetType, targetId, reason, details }),
});

export const deleteReport = (token: string, reportId: number) =>
  req(`/api/reports?id=${reportId}`, token, { method: 'DELETE' });

export const getBlockedUsers = (token: string) =>
  req<BlockedUser[]>('/api/blocks', token);

export const blockUser = (token: string, userId: string, reason?: string) =>
  req('/api/blocks', token, { method: 'POST', body: JSON.stringify({ userId, reason }) });

export const unblockUser = (token: string, userId: string) =>
  req(`/api/blocks?userId=${userId}`, token, { method: 'DELETE' });

// ── Admin ──────────────────────────────────────────────────────────────────────

// The v2.1 redesign's admin screens read lib/adminPages.ts; these are the live
// endpoints they still share: storage usage, the report queue and bans.

export interface AdminUsageMeter {
  label: string; amount: string; ratio: number | null; detail?: string;
  /** For allowances that reset: how far through the cycle it is, and where use is heading. Level 0 is fine, 3 is at the limit. */
  pace?: { elapsed: number; projected: number | null; text: string; level: 0 | 1 | 2 | 3 };
}

export interface AdminUsage {
  /** `note` (2.2 servers): the plan has no storage allowance, so this stands in for the limit. */
  database: { used_bytes: number; limit_bytes: number; approximate: boolean; note?: string | null };
  storage: { used_bytes: number; limit_bytes: number; object_count: number };
  /** Missing from servers before 2.1.1. ratio is the share of the plan's allowance, null when there's none. */
  services?: {
    id: string; name: string; plan: string; problem?: string;
    meters: AdminUsageMeter[];
  }[];
}

export const getAdminUsage = (token: string) =>
  req<AdminUsage>('/api/admin/usage', token);

export const getAdminReports = (token: string, status: 'open' | 'dismissed' | 'actioned' = 'open') =>
  req<EnrichedReport[]>(`/api/admin/reports?status=${status}`, token);

export const actOnReport = (token: string, id: number, action: 'dismiss' | 'remove_content' | 'ban_user') =>
  req(`/api/admin/reports/${id}`, token, { method: 'PATCH', body: JSON.stringify({ action }) });

export const setUserBanned = (token: string, userId: string, banned: boolean) =>
  req(`/api/admin/users/${userId}`, token, { method: 'PATCH', body: JSON.stringify({ action: banned ? 'ban' : 'unban' }) });

export const getMyReports = (token: string) =>
  req<Report[]>('/api/reports', token);

// ── Feedback ───────────────────────────────────────────────────────────────────

export const submitFeedback = (
  token: string,
  body: { category: FeedbackCategory; page?: string; message: string; contactName?: string; contactEmail?: string },
) => req('/api/feedback', token, { method: 'POST', body: JSON.stringify(body) });

// ── Parks ──────────────────────────────────────────────────────────────────────

export interface ParkDetail {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  image_url: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

export const getParks = (token: string | null) =>
  req<ParkDetail[]>('/api/parks', token);

export const getPark = (token: string | null, parkCode: string) =>
  req<ParkDetail>(`/api/parks/${parkCode}`, token);

// ── NPS detail data (gallery images, activities, hours, fees, contact, etc.) ────
// Shared shape between the per-park detail screen and the offline "download for
// offline" flow, which needs the exact same fields to cache anything meaningful.

export interface NpsImage {
  url: string;
  title: string;
  altText: string;
  credit: string;
}

export interface NpsHours {
  name: string;
  description: string;
  standardHours: Record<string, string>;
}

export interface NpsFee {
  cost: string;
  title: string;
  description: string;
}

export interface NpsData {
  images: NpsImage[];
  activities: string[];
  topics: string[];
  operatingHours: NpsHours[];
  entranceFees: NpsFee[];
  directionsInfo: string;
  directionsUrl: string;
  weatherInfo: string;
  phone: string;
  email: string;
  url: string;
  designation: string;
}

export const getParkNPS = (token: string | null, parkCode: string) =>
  req<NpsData>(`/api/parks/${parkCode}/nps`, token);

// Bulk variant — every park's full NPS payload in one upstream request, keyed by
// park_code. Used by the offline-download flow instead of N per-park calls.
export const getParksNpsAll = (token: string | null) =>
  req<Record<string, NpsData>>('/api/parks/nps-all', token);

export const getParkWeather = (token: string | null, parkCode: string) =>
  req<any>(`/api/parks/${parkCode}/weather`, token);

// Who's visited this park — the current user's friends with a non-private
// visit, plus other users with a publicly visible post from the park. Powers
// the "N friends and M others have visited" indicator on the park detail
// screen. Callers slice for the avatar stack preview (friends first), but the
// arrays hold everyone (matching `total`/`others_total`) for the tap-through
// sheet. `others`/`others_total` are optional for older deployments.
export interface ParkVisitorProfile {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface ParkVisitorsSummary {
  friends: ParkVisitorProfile[];
  total: number;
  others?: ParkVisitorProfile[];
  others_total?: number;
}

export const getParkVisitors = (token: string | null, parkCode: string) =>
  req<ParkVisitorsSummary>(`/api/parks/${parkCode}/visitors`, token);

// ── Visits ─────────────────────────────────────────────────────────────────────

export interface VisitEntry {
  id: number;
  park_code: string;
  park_name: string | null;
  states: string | null;
  visited_date: string | null;
  end_date: string | null;
  is_bucket_list: boolean;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  weather_conditions: string[] | null;
  activities: string[] | null;
  companions: string[] | null;
  would_return: boolean | null;
  highlight: string | null;
  title: string | null;
  notes: string | null;
  photos: { url: string; key: string; name: string }[] | null;
  cover_photo: { url: string; key: string; name: string } | null;
  visibility: string | null;
  created_at: string | null;
}

export const getVisits = (token: string) =>
  req<VisitEntry[]>('/api/visits', token);

/** How you rank among explorers, for Your stats. */
export const getStatsRanks = (token: string) =>
  req<StatsRanks>('/api/stats/ranks', token);

export const createVisit = (token: string, body: {
  park_code: string;
  visited_date?: string;
  end_date?: string;
  rating?: number;
  notes?: string;
  title?: string;
  activities?: string[];
  companions?: string[];
  photos?: { url: string; key: string; name: string }[];
  visibility?: string;
  is_bucket_list?: boolean;
}) => req<VisitEntry>('/api/visits', token, { method: 'POST', body: JSON.stringify(body) });

export const updateVisit = (token: string, id: number, body: Partial<Parameters<typeof createVisit>[1]>) =>
  req<VisitEntry>(`/api/visits/${id}`, token, { method: 'PATCH', body: JSON.stringify(body) });

export const deleteVisit = (token: string, id: number) =>
  req(`/api/visits/${id}`, token, { method: 'DELETE' });

// ── Badges ─────────────────────────────────────────────────────────────────────

export const getBadges = (token: string) =>
  req<BadgesResponse>('/api/badges', token);

// ── Notifications ──────────────────────────────────────────────────────────────

export type NotificationType =
  | 'friend_request' | 'friend_accepted' | 'like' | 'comment' | 'post'
  | 'visit_logged' | 'visit_tag' | 'badge_earned' | 'system' | 'recommendation';

/** A friend's trip you were tagged on, as it was when they tagged you. */
export interface TagTrip {
  start: string | null;
  end: string | null;
  start_exact: boolean;
  end_exact: boolean;
  precision: string | null;
}

export interface NotificationItem {
  id: number;
  type: NotificationType;
  actor_id: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_avatar_url: string | null;
  post_id: number | null;
  park_code: string | null;
  park_name: string | null;
  park_states?: string | null;
  visit_id?: number | null;
  /** visit_tag only: whether you've logged that park yourself yet. */
  you_logged_park?: boolean | null;
  metadata: {
    /** Broadcasts: the title, and the page it opens (lib/incoming.ts, pageForPush). */
    title?: string;
    url?: string;
    message?: string;
    excerpt?: string;
    friendship_id?: number;
    badge_id?: string;
    badge_name?: string;
    badge_emoji?: string;
    resolved?: 'accepted' | 'declined';
    trip?: TagTrip;
  } | null;
  read: boolean;
  created_at: string;
}

export const getNotifications = (token: string, limit = 50) =>
  req<NotificationItem[]>(`/api/notifications?limit=${limit}`, token);

export const getUnreadNotificationCount = (token: string) =>
  req<{ unread_count: number; unread_friend_requests?: number }>('/api/notifications?count=true', token);

export const markNotificationsRead = (token: string, ids?: number[]) =>
  req('/api/notifications', token, {
    method: 'PATCH',
    body: JSON.stringify(ids && ids.length > 0 ? { ids } : { all: true }),
  });

export const dismissNotification = (token: string, id: number) =>
  req(`/api/notifications/${id}`, token, { method: 'DELETE' });

export const setNotificationRead = (token: string, id: number, read: boolean) =>
  req(`/api/notifications/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ read }),
  });
