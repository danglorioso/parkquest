// Server-only: touches the DB, so this must stay out of any module a client
// component imports (see the warning atop badges.ts — that split is why this
// file exists separately).

import { eq, and, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { userBadges, posts } from '@/lib/db/schema';
import { getEnabledBadges } from '@/lib/badgeDefs';
import { conditionsMet } from '@/lib/badges';
import { loadBadgeStats } from '@/lib/badgeInputs';

// Deleting/editing a visit can drop a user below a badge's condition (e.g. their
// only visit to a park backing a "5 trips to one park" badge) — badges only
// shrink from actions like this, they never newly qualify, so callers that
// mutate visits only need to check for revocation, not re-run the award side
// (that still happens lazily on the next GET /api/badges).
export async function revokeUnqualifiedBadges(userId: string): Promise<string[]> {
  const [stats, earnedBadges, badgeDefs] = await Promise.all([
    loadBadgeStats(userId),
    db.select({ badge_id: userBadges.badge_id }).from(userBadges).where(eq(userBadges.clerk_user_id, userId)),
    getEnabledBadges(),
  ]);
  const earnedIds = new Set(earnedBadges.map(b => b.badge_id));

  // Only ids with a live (enabled) definition are considered, so disabling a
  // badge never strips it from users who already earned it.
  const revokedIds = badgeDefs
    .filter(b => earnedIds.has(b.badge_id) && !conditionsMet(b.conditions, stats))
    .map(b => b.badge_id);

  if (revokedIds.length > 0) {
    await Promise.all([
      db.delete(userBadges).where(and(eq(userBadges.clerk_user_id, userId), inArray(userBadges.badge_id, revokedIds))),
      db.delete(posts).where(and(eq(posts.clerk_user_id, userId), inArray(posts.badge_id, revokedIds))),
    ]);
  }

  return revokedIds;
}
