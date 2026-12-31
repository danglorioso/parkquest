import { after } from 'next/server';
import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { currentUser } from '@clerk/nextjs/server';
import type { SignupPlatform } from '@parkquest/types';
import { db } from '@/lib/db';
import { userProfiles, type UserProfile } from '@/lib/db/schema';
import { notifyAdminNewUser } from '@/lib/notifyAdmin';
import { getAppSetting } from '@/lib/appSettings';
import { pushAdmins } from '@/lib/adminAlerts';
import { reservedAmong } from '@/lib/reservedUsernames';
import { platformFromHeaders, SIGNUP_PLACE, waitForSignupPlatform } from '@/lib/signupPlatform';

// Minimal shape both `currentUser()` (session-bound) and the Clerk
// `user.created` webhook payload (arbitrary user, no session) can supply.
interface ClerkUserSnapshot {
  username: string | null;
  emailAddresses: { emailAddress: string }[];
  fullName: string | null;
  imageUrl: string | null;
}

/** `platform` finds where they signed up, for the admin alerts. It runs after the response. */
async function createProfileRow(
  userId: string,
  clerkUser: ClerkUserSnapshot | null,
  platform: () => Promise<SignupPlatform | null>,
): Promise<UserProfile> {
  const rawUsername =
    clerkUser?.username ??
    clerkUser?.emailAddresses[0]?.emailAddress?.split('@')[0] ??
    `user_${userId.slice(-8)}`;
  const baseUsername = rawUsername.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 50);

  // A reserved name is handled like a taken one: the profile gets a suffix,
  // even when Clerk's username is the reserved name itself.
  const [taken, reserved] = await Promise.all([
    db
      .select({ username: userProfiles.username })
      .from(userProfiles)
      .where(eq(userProfiles.username, baseUsername))
      .limit(1),
    reservedAmong([baseUsername]),
  ]);
  const username = taken.length > 0 || reserved.has(baseUsername) ? `${baseUsername}_${userId.slice(-4)}` : baseUsername;

  const [created] = await db
    .insert(userProfiles)
    .values({
      clerk_user_id: userId,
      username,
      display_name: clerkUser?.fullName ?? null,
      avatar_url: clerkUser?.imageUrl ?? null,
    })
    .onConflictDoNothing()
    .returning();

  // Concurrent request won the race and inserted first — re-fetch its row.
  if (!created) {
    const [row] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.clerk_user_id, userId))
      .limit(1);
    return row;
  }

  // Admin › Users › Sign-up alerts can turn the email off for everyone.
  after(async () => {
    const where = await platform().catch(() => null);
    const place = where && SIGNUP_PLACE[where];
    const who = created.display_name ? `${created.display_name} (@${created.username})` : `@${created.username}`;
    await Promise.allSettled([
      getAppSetting('email_signups').then(async (on) => {
        if (!on) return;
        await notifyAdminNewUser({
          clerkUserId: userId,
          username: created.username,
          displayName: created.display_name,
          place,
        });
      }),
      pushAdmins('signups', {
        title: 'New ParkQuest member',
        body: `${who} just joined${place ? ` on ${place}` : ''}`,
        url: `https://parkquest.me/u/${created.username}`,
      }),
    ]);
  });

  return created;
}

// Clerk auth alone doesn't guarantee a user_profiles row exists — onboarding
// creates it client-side after signup, and that call can fail silently
// (session-propagation race, transient DB error, OAuth signups skipping the
// client onboarding step entirely). Any route that requires the CURRENT
// user's profile to exist should call this instead of assuming auth() =
// profile. For backfilling a *different* user's profile (no session to read
// from), use `createUserProfileFromWebhook` instead.
export async function ensureUserProfile(userId: string): Promise<UserProfile> {
  const existing = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.clerk_user_id, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  const [clerkUser, requestHeaders] = await Promise.all([currentUser(), headers()]);
  // Their own request, so it says which device it's from.
  const platform = platformFromHeaders(requestHeaders);
  return createProfileRow(userId, clerkUser, async () => platform);
}

// Same row-creation logic, driven by a Clerk webhook payload instead of the
// request's own session — this is what actually closes the gap that lets a
// user exist in Clerk but never get a user_profiles row (seen with Apple/
// Google SSO signups, where the client never lands on the onboarding screen
// that would otherwise call ensureUserProfile). See
// /api/webhooks/clerk/route.ts.
export async function createUserProfileFromWebhook(userId: string, clerkUser: ClerkUserSnapshot): Promise<UserProfile> {
  const existing = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.clerk_user_id, userId))
    .limit(1);
  if (existing.length > 0) return existing[0];

  return createProfileRow(userId, clerkUser, () => waitForSignupPlatform(userId));
}
