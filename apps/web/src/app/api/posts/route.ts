import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { userLimit } from '@/lib/rateLimit';
import { eq, desc, and, or, inArray, notInArray, sql, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { posts, parks, userProfiles, friendships, notifications, visits } from '@/lib/db/schema';
import { getBlockedIds } from '@/lib/blocks';
import { getReportedPostIds } from '@/lib/reportedContent';
import { ensureUserProfile } from '@/lib/ensureUserProfile';
import { canViewPost, effectiveVisibility, visibilityFilter } from '@/lib/postAccess';
import { isProfileLocked } from '@/lib/profileAccess';
import { cleanPhotos, cleanText, TEXT_MAX } from '@/lib/inputs';

const VISIBILITIES = ['public', 'friends', 'private'] as const;

export async function GET(request: Request) {
  try {
    const { userId: viewerId } = await auth();
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const parkCode = searchParams.get('parkCode');
    const limit = Math.min(Number(searchParams.get('limit') ?? '20'), 50);
    const offset = Number(searchParams.get('offset') ?? '0');

    const query = db
      .select({
        id: posts.id,
        caption: posts.caption,
        photos: posts.photos,
        park_code: posts.park_code,
        visit_id: posts.visit_id,
        visibility: sql<string>`${effectiveVisibility}`,
        quoted_post_id: posts.quoted_post_id,
        badge_id: posts.badge_id,
        created_at: posts.created_at,
        clerk_user_id: posts.clerk_user_id,
        park_name: parks.name,
        username: userProfiles.username,
        display_name: userProfiles.display_name,
        avatar_url: userProfiles.avatar_url,
        like_count: sql<number>`(SELECT COUNT(*)::int FROM likes WHERE likes.post_id = ${posts.id})`,
        comment_count: sql<number>`(SELECT COUNT(*)::int FROM comments WHERE comments.post_id = ${posts.id})`,
        liked_by_me: sql<boolean>`EXISTS(SELECT 1 FROM likes WHERE likes.post_id = ${posts.id} AND likes.user_id = ${viewerId})`,
      })
      .from(posts)
      .leftJoin(parks, eq(posts.park_code, parks.park_code))
      .leftJoin(userProfiles, eq(posts.clerk_user_id, userProfiles.clerk_user_id))
      .leftJoin(visits, eq(posts.visit_id, visits.id));

    // Collected into a single where() — drizzle overwrites on repeated calls
    const badgeId = searchParams.get('badgeId');
    const conditions = [visibilityFilter(viewerId)];
    if (userId) conditions.push(eq(posts.clerk_user_id, userId));
    if (parkCode) conditions.push(eq(posts.park_code, parkCode));
    if (badgeId) conditions.push(eq(posts.badge_id, badgeId));
    if (userId && (await isProfileLocked(userId, viewerId))) return NextResponse.json([]);
    const blockedIds = await getBlockedIds(viewerId);
    if (blockedIds.length > 0) conditions.push(notInArray(posts.clerk_user_id, blockedIds));
    const reportedPostIds = await getReportedPostIds(viewerId);
    if (reportedPostIds.length > 0) conditions.push(notInArray(posts.id, reportedPostIds));

    const results = await query
      .where(and(...conditions))
      .orderBy(desc(posts.created_at))
      .limit(limit)
      .offset(offset);
    return NextResponse.json(results);
  } catch (error) {
    console.error('Error fetching posts:', error);
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'post');
    if (limited) return limited;
    await ensureUserProfile(userId);

    const body = await request.json();
    const { park_code, visit_id, quoted_post_id, badge_id, visibility, client_id } = body;
    const caption = cleanText(body.caption, TEXT_MAX.caption);
    const photos = cleanPhotos(body.photos);
    const postVisibility = VISIBILITIES.includes(visibility) ? visibility : 'public';
    // The app's outbox (2.1.1) sends one per queued visit and may send it more
    // than once: a retry after a dropped response gets the post it already made.
    const clientId = typeof client_id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(client_id) ? client_id : null;
    if (clientId) {
      const [already] = await db
        .select()
        .from(posts)
        .where(and(eq(posts.clerk_user_id, userId), eq(posts.client_id, clientId)))
        .limit(1);
      if (already) return NextResponse.json({ ...already, share_id: undefined, client_id: undefined }, { status: 200 });
    }

    const isBadgePost = !!badge_id;
    const isQuotePost = !!quoted_post_id;
    const isVisitPost = !!visit_id;

    if (!isBadgePost && !isQuotePost && !isVisitPost && !caption && !photos) {
      return NextResponse.json({ error: 'Post must have a caption or photos' }, { status: 400 });
    }

    // A visit post's effective visibility is its visit's (effectiveVisibility
    // in lib/postAccess), so a private visit's post must not notify anyone.
    let visitVisibility: string | null = null;
    if (isVisitPost) {
      const [visit] = await db
        .select({ id: visits.id, visibility: visits.visibility })
        .from(visits)
        .where(and(eq(visits.id, Number(visit_id) || 0), eq(visits.clerk_user_id, userId)))
        .limit(1);
      if (!visit) return NextResponse.json({ error: 'Visit not found' }, { status: 404 });
      visitVisibility = visit.visibility;
    }

    if (isQuotePost && !(await canViewPost(Number(quoted_post_id), userId))) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    if (isBadgePost) {
      const [existing] = await db
        .select({ id: posts.id })
        .from(posts)
        .where(and(eq(posts.clerk_user_id, userId), eq(posts.badge_id, badge_id)))
        .limit(1);
      if (existing) {
        return NextResponse.json({ error: 'You have already shared this badge' }, { status: 409 });
      }
    }

    const [post] = await db
      .insert(posts)
      .values({
        clerk_user_id: userId,
        caption,
        // Stored as plain URLs; the column's type also allows an older object form.
        photos: photos as unknown as typeof posts.$inferInsert.photos,
        park_code: park_code ?? null,
        visit_id: visit_id ?? null,
        quoted_post_id: quoted_post_id ?? null,
        badge_id: badge_id ?? null,
        visibility: postVisibility,
        client_id: clientId,
      })
      .returning();

    // Notify friends (fire and forget) — not for private posts
    if ((visitVisibility ?? postVisibility) !== 'private') {
      db.select({
          friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${userId} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
        })
        .from(friendships)
        .where(
          and(
            or(eq(friendships.requester_id, userId), eq(friendships.recipient_id, userId)),
            eq(friendships.status, 'accepted')
          )
        )
        .then((friends) => {
          if (friends.length === 0) return;
          return db.insert(notifications).values(
            friends.map(({ friend_id }) => ({
              recipient_id: friend_id,
              actor_id: userId,
              type: 'post' as const,
              post_id: post.id,
              park_code: park_code ?? null,
            }))
          );
        })
        .catch(() => {});
    }

    // Apps share link_id, never the random ID itself.
    return NextResponse.json({ ...post, share_id: undefined, client_id: undefined }, { status: 201 });
  } catch (error) {
    console.error('Error creating post:', error);
    return NextResponse.json({ error: 'Failed to create post' }, { status: 500 });
  }
}
