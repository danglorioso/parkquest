import { and, eq, or, sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/admin';
import { db } from '@/lib/db';
import { posts, visits } from '@/lib/db/schema';

// Visit posts inherit the linked visit's visibility; everything else uses the post's own
export const effectiveVisibility = sql`COALESCE(${visits.visibility}, ${posts.visibility}, 'public')`;

/** Posts the viewer can see. The query has to left join visits on posts.visit_id. */
export function visibilityFilter(viewerId: string | null) {
  if (!viewerId) return sql`${effectiveVisibility} = 'public'`;
  return or(
    eq(posts.clerk_user_id, viewerId),
    sql`${effectiveVisibility} = 'public'`,
    and(
      sql`${effectiveVisibility} = 'friends'`,
      sql`EXISTS(
        SELECT 1 FROM friendships f
        WHERE f.status = 'accepted'
          AND ((f.requester_id = ${viewerId} AND f.recipient_id = ${posts.clerk_user_id})
            OR (f.recipient_id = ${viewerId} AND f.requester_id = ${posts.clerk_user_id}))
      )`
    )
  );
}

/** Whether the viewer can see a post. Admins can see every post, for moderation. */
export async function canViewPost(postId: number, viewerId: string | null): Promise<boolean> {
  if (Number.isInteger(postId)) {
    const [post] = await db
      .select({ id: posts.id })
      .from(posts)
      .leftJoin(visits, eq(posts.visit_id, visits.id))
      .where(and(eq(posts.id, postId), visibilityFilter(viewerId)))
      .limit(1);
    if (post) return true;
  }
  return viewerId !== null && (await requireAdmin()) !== null;
}
