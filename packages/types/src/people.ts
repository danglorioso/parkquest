import type { BadgeDef, FriendshipStatus, ParkStatus } from './index';

export interface PersonSummary {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

/** The numbers on the passport card. They count every visit, including ones the viewer can't see. */
export interface PassportTotals {
  /** National Parks visited. */
  parks: number;
  /** Every park area visited, including National Parks. */
  areas: number;
  badges: number;
}

/** One park the viewer can see they've visited. */
export interface PersonStamp {
  park_code: string;
  name: string;
  states: string;
  is_national_park: boolean;
  image_url: string | null;
  /** The latest visit the viewer can see. */
  visited_date: string;
  /** false = only the month and year are known. */
  visited_date_exact: boolean;
  /** Only counts visits the viewer can see. */
  visit_count: number;
  /** The viewer's own status for this park. */
  your_status: ParkStatus;
}

export interface PersonBadge extends BadgeDef {
  earned_at: string | null;
  you_have: boolean;
}

/**
 * GET /api/people/[username]. Returns 404 if either person has blocked the
 * other. For their posts, use /api/feed?author=.
 */
export interface PersonProfile extends PersonSummary {
  /** Left out when signed out. */
  clerk_user_id?: string;
  is_admin: boolean;
  joined_at: string | null;
  totals: PassportTotals;
  /** How many there are to visit. */
  parks_total: number;
  areas_total: number;
  is_own_profile: boolean;
  friendship_status: FriendshipStatus;
  /** Only set for a pending request or a friend. */
  friendship_id: number | null;
  /** Left out when there are none. */
  mutual_friends?: number;
  /** Up to 3 of them. Left out when there are none. */
  mutual_friends_preview?: PersonSummary[];
  /**
   * Why only the passport card is shown, or null if the whole profile is.
   * 'private' = their profile is private and you aren't friends.
   */
  locked: 'private' | 'signed_out' | null;
  /** Newest first. Left out when locked. */
  stamps?: PersonStamp[];
  /** Newest first. Left out when locked. */
  badges?: PersonBadge[];
  /** The viewer's own totals, for "You and {name}". Left out when locked and on your own profile. */
  your_totals?: PassportTotals;
}

/**
 * "Friends with Maya R., Jon S., and 1 other" on someone's profile, as the
 * names and what follows them. It names everyone when there are only two, so
 * "1 other" is never one of the two faces beside it. You're never counted.
 */
export function friendsInCommon(names: string[]): { names: string; rest: string } {
  if (names.length <= 2) return { names: names.join(' and '), rest: '' };
  const others = names.length - 2;
  return { names: `${names[0]}, ${names[1]},`, rest: ` and ${others} ${others === 1 ? 'other' : 'others'}` };
}
