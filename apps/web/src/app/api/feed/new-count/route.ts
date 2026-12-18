import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { and, eq, gt, ne, notInArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { posts, visits } from '@/lib/db/schema';
import { getBlockedIds } from '@/lib/blocks';
import { getReportedPostIds } from '@/lib/reportedContent';
import { visibilityFilter } from '@/lib/postAccess';

// GET /api/feed/new-count?since=<ISO time> — how many of your friends' posts
// came in after `since`, for the app's Feed tab badge (v2.1 redesign). Only
// friends, never your own, and only what the feed would show you (same
// visibility, blocking and reporting rules). Capped at 99.
export async function GET(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const since = new Date(new URL(request.url).searchParams.get('since') ?? '');
    if (Number.isNaN(since.getTime())) {
      return NextResponse.json({ error: 'since must be an ISO time' }, { status: 400 });
    }

    const blockedIds = await getBlockedIds(userId);
    const reportedPostIds = await getReportedPostIds(userId);

    const [row] = await db
      .select({ count: sql<number>`LEAST(COUNT(*), 99)::int` })
      .from(posts)
      .leftJoin(visits, eq(posts.visit_id, visits.id))
      .where(
        and(
          gt(posts.created_at, since),
          ne(posts.clerk_user_id, userId),
          sql`EXISTS(
            SELECT 1 FROM friendships f
            WHERE f.status = 'accepted'
              AND ((f.requester_id = ${userId} AND f.recipient_id = ${posts.clerk_user_id})
                OR (f.recipient_id = ${userId} AND f.requester_id = ${posts.clerk_user_id}))
          )`,
          blockedIds.length > 0 ? notInArray(posts.clerk_user_id, blockedIds) : undefined,
          reportedPostIds.length > 0 ? notInArray(posts.id, reportedPostIds) : undefined,
          visibilityFilter(userId),
        ),
      );
    return NextResponse.json({ count: row?.count ?? 0 });
  } catch (error) {
    console.error('Error counting new feed posts:', error);
    return NextResponse.json({ count: 0 });
  }
}
