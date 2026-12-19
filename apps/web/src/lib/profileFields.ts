import type { userProfiles } from '@/lib/db/schema';

type ProfileRow = typeof userProfiles.$inferSelect;

/** A profile row for a response. The account fields are null unless it's your own profile. */
export function profileFields(profile: ProfileRow, isOwnProfile: boolean): ProfileRow {
  if (isOwnProfile) return profile;
  return { ...profile, last_seen_at: null, username_changed_at: null, display_name_changed_at: null, signup_platform: null };
}
