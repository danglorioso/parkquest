import { NextResponse, after } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { userLimit } from '@/lib/rateLimit';
import { eq, asc, notInArray, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { comments, userProfiles, posts, notifications } from '@/lib/db/schema';
import { sendPushToUser } from '@/lib/push';
import { getBlockedIds } from '@/lib/blocks';
import { ensureUserProfile } from '@/lib/ensureUserProfile';
import { canViewPost } from '@/lib/postAccess';
import { cleanText, TEXT_MAX } from '@/lib/inputs';

export async function GET(request: Request) {
  try {
    const { userId: viewerId } = await auth();
    const { searchParams } = new URL(request.url);
    const postId = searchParams.get('postId');
    if (!postId) return NextResponse.json({ error: 'postId is required' }, { status: 400 });
    if (!(await canViewPost(Number(postId), viewerId))) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    // Signed-out visitors only get the post's count.
    if (!viewerId) return NextResponse.json([]);

    const blockedIds = await getBlockedIds(viewerId);

    const rows = await db
      .select({
        id: comments.id,
        content: comments.content,
        created_at: comments.created_at,
        user_id: comments.user_id,
        username: userProfiles.username,
        display_name: userProfiles.display_name,
        avatar_url: userProfiles.avatar_url,
        is_admin: userProfiles.is_admin,
      })
      .from(comments)
      .leftJoin(userProfiles, eq(comments.user_id, userProfiles.clerk_user_id))
      .where(
        blockedIds.length > 0
          ? and(eq(comments.post_id, Number(postId)), notInArray(comments.user_id, blockedIds))
          : eq(comments.post_id, Number(postId))
      )
      .orderBy(asc(comments.created_at));

    return NextResponse.json(rows);
  } catch (error) {
    console.error('Error fetching comments:', error);
    return NextResponse.json({ error: 'Failed to fetch comments' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'comment');
    if (limited) return limited;
    await ensureUserProfile(userId);

    const body = await request.json();
    const postId = body?.postId;
    const content = cleanText(typeof body?.content === 'string' ? body.content.trim() : null, TEXT_MAX.comment);
    if (!postId || !content) {
      return NextResponse.json({ error: 'postId and content are required' }, { status: 400 });
    }

    const [post] = await db.select({ clerk_user_id: posts.clerk_user_id }).from(posts).where(eq(posts.id, Number(postId)));
    if (post) {
      const blockedIds = await getBlockedIds(userId);
      if (blockedIds.includes(post.clerk_user_id)) {
        return NextResponse.json({ error: 'Cannot interact with this post' }, { status: 403 });
      }
    }

    if (!(await canViewPost(Number(postId), userId))) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    const [comment] = await db
      .insert(comments)
      .values({ user_id: userId, post_id: Number(postId), content })
      .returning();

    if (post && post.clerk_user_id !== userId) {
      await db.insert(notifications).values({ recipient_id: post.clerk_user_id, actor_id: userId, type: 'comment', post_id: Number(postId), metadata: { excerpt: content.slice(0, 100) } }).catch(() => {});
      const [actor] = await db.select({ display_name: userProfiles.display_name, username: userProfiles.username }).from(userProfiles).where(eq(userProfiles.clerk_user_id, userId));
      const name = actor?.display_name || actor?.username || "Someone";
      // Un-awaited work dies when the serverless response returns; after() keeps
      // the function alive until the push is actually handed to Expo.
      after(() => sendPushToUser(post.clerk_user_id, { title: "New comment", body: `${name}: ${content.slice(0, 80)}`, url: `/p/${Number(postId)}` }, "comments").catch(() => {}));
    }

    return NextResponse.json(comment, { status: 201 });
  } catch (error) {
    console.error('Error adding comment:', error);
    return NextResponse.json({ error: 'Failed to add comment' }, { status: 500 });
  }
}
