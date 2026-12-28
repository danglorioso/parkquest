// Usernames (design v2.1.1 §2.1.1.4). Clerk allows 3 to 20 characters, so that's
// the limit everywhere, even though the profile API accepts longer.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

/** As it's typed: lowercase, only letters, numbers and underscores, at most USERNAME_MAX. "@Dan.Hikes" becomes "danhikes". */
export function sanitizeUsername(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, USERNAME_MAX);
}

/**
 * Names nobody can take: ParkQuest's own, and the first part of every page
 * path on the web and in the app, so a profile link can't look like a page.
 */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin', 'administrator', 'parkquest', 'park_quest', 'support', 'help', 'nps', 'root', 'settings', 'api',
  'official', 'staff', 'team', 'moderator', 'mod', 'system', 'null', 'undefined', 'me', 'you',
  // Page paths (apps/web/src/app and apps/mobile/app).
  'account', 'badges', 'bucket', 'collection', 'collections', 'delete_account', 'feed', 'feedback', 'friends',
  'interests', 'journal', 'location', 'login', 'logout', 'map', 'notifications', 'onboarding', 'p', 'park',
  'parks', 'passport', 'passport_share', 'planner', 'privacy', 'profile', 'search', 'sign_in', 'sign_up',
  'signin', 'signup', 'sso_callback', 'terms', 'u', 'user', 'users', 'visits', 'explore', 'about', 'blog',
  'email', 'stats', 'home', 'index', 'www',
]);

export const isReservedUsername = (u: string) => RESERVED_USERNAMES.has(u);

/** GET /api/username/check?u= (optional &first=&last= to build suggestions from). */
export interface UsernameCheck {
  available: boolean;
  /** 'reserved' also covers vulgar names (apps/web/src/lib/vulgarNames.ts). */
  reason?: 'taken' | 'reserved' | 'invalid';
  /** When taken: up to 3 names that are free right now. */
  suggestions?: string[];
}
