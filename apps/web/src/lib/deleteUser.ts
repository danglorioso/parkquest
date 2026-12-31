import { clerkClient } from '@clerk/nextjs/server';
import { and, eq, or, sql } from 'drizzle-orm';
import { ACTIVE_EVENTS } from '@/lib/activeEvents';
import { db } from '@/lib/db';
import {
  notifications,
  pushSubscriptions,
  expoPushTokens,
  likes,
  comments,
  posts,
  visits,
  friendships,
  userBadges,
  userActivityDays,
  userInterests,
  userPreferences,
  userProfiles,
  visitDrafts,
  favoriteParks,
  blocks,
  feedback,
  reports,
  adminAlertSettings,
  scheduledBroadcasts,
} from '@/lib/db/schema';
import { deleteAllR2PhotosForUser } from '@/lib/photoCleanup';

// Replaces the account ID on feedback that's kept.
const DELETED_USER = 'deleted';

// Shared by self-serve account deletion (/api/account) and admin-triggered
// removal (/api/admin/users/[id]) so the two never drift out of sync — this
// list has no FK cascade to lean on, it has to be kept by hand.
//
// It's one transaction, so it's safe to try again if it fails. Two things are
// kept, without anything that identifies the person:
// - Their active days, for the active-user counts. Each day goes under a random
//   ID that isn't saved anywhere else, with no time of day.
// - Their feedback, without their account ID, name or email.
export async function deleteUserData(userId: string) {
  const anonymousId = `deleted_${crypto.randomUUID()}`;

  await db.batch([
    // First, so touchActivity() can't record them as active again.
    db.delete(userProfiles).where(eq(userProfiles.clerk_user_id, userId)),
    db.execute(sql`
      INSERT INTO user_activity_days (clerk_user_id, day, last_seen_at)
      SELECT ${anonymousId}, day, day::timestamp AT TIME ZONE 'America/New_York' AT TIME ZONE 'UTC'
      FROM (
        SELECT DISTINCT (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/New_York')::date AS day
        FROM (${ACTIVE_EVENTS}) e
        WHERE user_id = ${userId} AND created_at IS NOT NULL
      ) active_days
    `),
    db.delete(userActivityDays).where(eq(userActivityDays.clerk_user_id, userId)),
    db
      .update(feedback)
      .set({ user_id: DELETED_USER, contact_name: null, contact_email: null })
      .where(eq(feedback.user_id, userId)),
    // Delete in dependency order; posts cascade likes/comments/notifications via FK
    db.delete(notifications).where(
      or(eq(notifications.recipient_id, userId), eq(notifications.actor_id, userId))
    ),
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.clerk_user_id, userId)),
    db.delete(expoPushTokens).where(eq(expoPushTokens.clerk_user_id, userId)),
    db.delete(likes).where(eq(likes.user_id, userId)),
    db.delete(comments).where(eq(comments.user_id, userId)),
    db.delete(posts).where(eq(posts.clerk_user_id, userId)),
    db.delete(visits).where(eq(visits.clerk_user_id, userId)),
    // Remove them from trips where other people tagged them.
    db
      .update(visits)
      .set({ companions: sql`${visits.companions} - ${userId}::text` })
      .where(sql`${visits.companions} @> ${JSON.stringify([userId])}::jsonb`),
    // And from broadcasts waiting to go out to people picked by hand.
    db
      .update(scheduledBroadcasts)
      .set({ user_ids: sql`${scheduledBroadcasts.user_ids} - ${userId}::text` })
      .where(sql`${scheduledBroadcasts.user_ids} @> ${JSON.stringify([userId])}::jsonb`),
    db.delete(friendships).where(
      or(eq(friendships.requester_id, userId), eq(friendships.recipient_id, userId))
    ),
    db.delete(userBadges).where(eq(userBadges.clerk_user_id, userId)),
    db.delete(userInterests).where(eq(userInterests.clerk_user_id, userId)),
    db.delete(userPreferences).where(eq(userPreferences.clerk_user_id, userId)),
    db.delete(visitDrafts).where(eq(visitDrafts.clerk_user_id, userId)),
    db.delete(favoriteParks).where(eq(favoriteParks.clerk_user_id, userId)),
    db.delete(adminAlertSettings).where(eq(adminAlertSettings.clerk_user_id, userId)),
    db.delete(blocks).where(
      or(eq(blocks.blocker_id, userId), eq(blocks.blocked_id, userId))
    ),
    db.delete(reports).where(
      or(eq(reports.reporter_id, userId), and(eq(reports.target_type, 'user'), eq(reports.target_id, userId)))
    ),
  ]);
}

// Photos first: if they can't be deleted, the data is kept.
async function deletePhotosAndData(userId: string) {
  await deleteAllR2PhotosForUser(userId);
  await deleteUserData(userId);
}

// Each step throws if it fails, and it's safe to run them all again.
export async function deleteUserAccount(userId: string) {
  await deletePhotosAndData(userId);

  const clerk = await clerkClient();
  try {
    await clerk.users.deleteUser(userId);
  } catch (error) {
    // Admin-triggered path can target a user_profiles row whose Clerk account
    // is already gone (see the `deleted` flag in /api/admin/users) — tolerate
    // a missing Clerk user instead of failing the whole purge.
    if ((error as { status?: number }).status !== 404) throw error;
  }
}

/**
 * Cleans up an account that was deleted in Clerk. Throws without changing
 * anything unless Clerk confirms the account is gone. Safe to run again.
 */
export async function cleanUpDeletedAccount(userId: string) {
  const clerk = await clerkClient();
  const exists = await clerk.users.getUser(userId).then(
    () => true,
    (error) => {
      if ((error as { status?: number } | null)?.status === 404) return false;
      throw error;
    }
  );
  if (exists) throw new Error('The account still exists in Clerk');

  await deletePhotosAndData(userId);
}
