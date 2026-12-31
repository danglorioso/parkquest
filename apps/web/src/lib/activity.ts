import { after } from 'next/server';
import { headers } from 'next/headers';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { platformFromHeaders } from '@/lib/signupPlatform';

// Per-instance throttle: Fluid Compute reuses warm instances, so this map
// usually persists across requests. On a cold instance the worst case is one
// redundant (idempotent) upsert. 5 minutes keeps write volume negligible.
const lastTouch = new Map<string, number>();
const THROTTLE_MS = 5 * 60_000;

// Record that a user is present, from authed read endpoints the clients hit
// on open (feed, notifications, profile). Write actions are already visible
// in their own tables; without this, browse-only sessions were invisible and
// the admin dashboard's "active users" undercounted (a user who opened the
// app five times but never posted counted as inactive).
//
// after() because Vercel kills un-awaited work when the response freezes —
// same rule as push sends. Never blocks or fails the calling request.
//
// It also records where a new account was made (user_profiles.signup_platform):
// the first touch from an account under a day old, if nothing's recorded yet.
// Only called from Route Handlers, where headers() works inside after().
export function touchActivity(userId: string) {
  const now = Date.now();
  if (now - (lastTouch.get(userId) ?? 0) < THROTTLE_MS) return;
  lastTouch.set(userId, now);

  after(async () => {
    try {
      const platform = platformFromHeaders(await headers());
      // Only if they have a profile, so a deleted account isn't recorded again.
      const { rowCount } = await db.execute(sql`
        WITH seen AS (
          UPDATE user_profiles SET last_seen_at = NOW(),
            signup_platform = COALESCE(signup_platform, CASE
              WHEN created_at > (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day' THEN ${platform}::varchar
            END)
          WHERE clerk_user_id = ${userId}
          RETURNING clerk_user_id
        )
        INSERT INTO user_activity_days (clerk_user_id, day, last_seen_at)
        SELECT clerk_user_id, (NOW() AT TIME ZONE 'America/New_York')::date, NOW() FROM seen
        ON CONFLICT (clerk_user_id, day) DO UPDATE SET last_seen_at = NOW()
      `);
      // No profile yet, as in the first seconds of a new account: let the next
      // request try again, or where they signed up could be missed.
      if (!rowCount) lastTouch.delete(userId);
    } catch (err) {
      console.error('[activity] touch failed', err);
    }
  });
}
