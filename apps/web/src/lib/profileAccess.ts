import { and, eq, or, sql, type SQLWrapper } from 'drizzle-orm';
import { db } from '@/lib/db';
import { friendships, userPreferences } from '@/lib/db/schema';
import { resolvePrivacy } from '@/lib/preferences';

/** Matches people who haven't turned on Private profile. */
export const hasOpenProfile = (userId: SQLWrapper) =>
  sql`NOT EXISTS (
    SELECT 1 FROM user_preferences up
    WHERE up.clerk_user_id = ${userId} AND up.privacy->>'private_profile' = 'true'
  )`;

export async function isPrivateProfile(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ privacy: userPreferences.privacy })
    .from(userPreferences)
    .where(eq(userPreferences.clerk_user_id, userId));
  return resolvePrivacy(row?.privacy).private_profile;
}

export async function areFriends(userId: string, otherId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: friendships.id })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(
          and(eq(friendships.requester_id, userId), eq(friendships.recipient_id, otherId)),
          and(eq(friendships.requester_id, otherId), eq(friendships.recipient_id, userId))
        )
      )
    )
    .limit(1);
  return !!row;
}

/** Whether someone's profile is locked for this viewer: it's private, and they aren't friends. */
export async function isProfileLocked(ownerId: string, viewerId: string | null): Promise<boolean> {
  if (viewerId === ownerId || !(await isPrivateProfile(ownerId))) return false;
  return viewerId === null || !(await areFriends(viewerId, ownerId));
}
