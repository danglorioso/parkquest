import { and, eq, or, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/admin';
import { getBlockedIds } from '@/lib/blocks';
import { db } from '@/lib/db';
import { posts, visits } from '@/lib/db/schema';
import { hasOpenProfile } from '@/lib/profileAccess';

// Visit posts inherit the linked visit's visibility; everything else uses the post's own
export const effectiveVisibility = sql`COALESCE(${visits.visibility}, ${posts.visibility}, 'public')`;

/**
 * Posts the viewer can see: their own, public posts, and friends' posts that
 * aren't private. If an author's profile is private, only friends see their
 * public posts. The query has to left join visits on posts.visit_id.
 */
export function visibilityFilter(viewerId: string | null) {
  const isPublic = and(sql`${effectiveVisibility} = 'public'`, hasOpenProfile(posts.clerk_user_id));
  if (!viewerId) return isPublic;
  return or(
    eq(posts.clerk_user_id, viewerId),
    isPublic,
    and(
      sql`${effectiveVisibility} IN ('public', 'friends')`,
      sql`EXISTS(
        SELECT 1 FROM friendships f
        WHERE f.status = 'accepted'
          AND ((f.requester_id = ${viewerId} AND f.recipient_id = ${posts.clerk_user_id})
            OR (f.recipient_id = ${viewerId} AND f.requester_id = ${posts.clerk_user_id}))
      )`
    )
  );
}

/**
 * Whether the viewer can see a post. Neither person can if one has blocked the
 * other. Admins can see every post, for moderation.
 */
export async function canViewPost(postId: number, viewerId: string | null): Promise<boolean> {
  if (Number.isInteger(postId)) {
    const [post] = await db
      .select({ author: posts.clerk_user_id })
      .from(posts)
      .leftJoin(visits, eq(posts.visit_id, visits.id))
      .where(and(eq(posts.id, postId), visibilityFilter(viewerId)))
      .limit(1);
    const blockedIds = post && viewerId ? await getBlockedIds(viewerId) : [];
    if (post && !blockedIds.includes(post.author)) return true;
  }
  return viewerId !== null && (await requireAdmin()) !== null;
}
