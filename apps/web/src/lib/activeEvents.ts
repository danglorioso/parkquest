import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

// One shared definition of "active": any write action OR a presence touch
// (user_activity_days, recorded by touchActivity() on authed reads). Before
// presence rows existed this undercounted badly — browse-only sessions were
// invisible, which is why the dashboard once showed 1 active user on a day
// with 5 real ones. Series/window queries all draw from this same union so
// every number on the dashboard agrees about what "active" means.
export const ACTIVE_EVENTS = sql.raw(`
  SELECT clerk_user_id AS user_id, created_at FROM posts
  UNION ALL SELECT clerk_user_id, created_at FROM visits
  UNION ALL SELECT user_id, created_at FROM likes
  UNION ALL SELECT user_id, created_at FROM comments
  UNION ALL SELECT requester_id, created_at FROM friendships
  UNION ALL SELECT reporter_id, created_at FROM reports
  UNION ALL SELECT blocker_id, created_at FROM blocks
  UNION ALL SELECT clerk_user_id, last_seen_at FROM user_activity_days
`);

/** How many people did anything in the last 15 minutes. */
export async function getActiveNow(): Promise<number> {
  const res = await db.execute(sql`
    SELECT COUNT(DISTINCT user_id)::int AS n FROM (${ACTIVE_EVENTS}) e WHERE created_at > NOW() - INTERVAL '15 minutes'
  `);
  return Number((res.rows[0] as { n: number }).n);
}
