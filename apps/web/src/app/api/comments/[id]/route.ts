import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { userLimit } from '@/lib/rateLimit';
import { eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { comments } from '@/lib/db/schema';
import { cleanText, TEXT_MAX } from '@/lib/inputs';

// Edits your own comment: { content }. Nobody is notified again.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'comment');
    if (limited) return limited;

    const { id } = await params;
    const commentId = Number(id);
    if (!Number.isInteger(commentId)) return NextResponse.json({ error: 'Invalid comment ID' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const content = cleanText(typeof body?.content === 'string' ? body.content.trim() : null, TEXT_MAX.comment);
    if (!content) return NextResponse.json({ error: 'content is required' }, { status: 400 });

    const [updated] = await db
      .update(comments)
      .set({ content })
      .where(and(eq(comments.id, commentId), eq(comments.user_id, userId)))
      .returning();

    if (!updated) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error editing comment:', error);
    return NextResponse.json({ error: 'Failed to edit comment' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const commentId = Number(id);
    if (isNaN(commentId)) return NextResponse.json({ error: 'Invalid comment ID' }, { status: 400 });

    const deleted = await db
      .delete(comments)
      .where(and(eq(comments.id, commentId), eq(comments.user_id, userId)))
      .returning();

    if (deleted.length === 0) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    return NextResponse.json({ message: 'Comment deleted' });
  } catch (error) {
    console.error('Error deleting comment:', error);
    return NextResponse.json({ error: 'Failed to delete comment' }, { status: 500 });
  }
}
