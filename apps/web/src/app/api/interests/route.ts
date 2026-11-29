import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import type { UserInterests } from '@parkquest/types';
import { db } from '@/lib/db';
import { userInterests } from '@/lib/db/schema';
import { parseInterestsUpdate } from '@/lib/interests';

const columns = {
  interests: userInterests.interests,
  check_in_dismissed_at: userInterests.check_in_dismissed_at,
};

type Row = Pick<typeof userInterests.$inferSelect, keyof typeof columns>;

const toResponse = (row: Row | undefined): UserInterests => ({
  interests: row?.interests ?? null,
  check_in_dismissed: Boolean(row?.check_in_dismissed_at),
});

// GET /api/interests — the signed-in user's chosen interests
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [row] = await db
      .select(columns)
      .from(userInterests)
      .where(eq(userInterests.clerk_user_id, userId));

    return NextResponse.json(toResponse(row));
  } catch (error) {
    console.error('Error fetching interests:', error);
    return NextResponse.json({ error: 'Failed to fetch interests' }, { status: 500 });
  }
}

// PUT /api/interests — saves interests, dismisses the check-in card, or both.
// Fields left out keep their current value.
export async function PUT(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const update = parseInterestsUpdate(await request.json().catch(() => null));
    if (typeof update === 'string') return NextResponse.json({ error: update }, { status: 400 });

    const now = new Date();
    const changes = {
      ...(update.interests && { interests: update.interests }),
      ...(update.check_in_dismissed && { check_in_dismissed_at: now }),
    };

    const [row] = await db
      .insert(userInterests)
      .values({ clerk_user_id: userId, ...changes })
      .onConflictDoUpdate({
        target: userInterests.clerk_user_id,
        set: { ...changes, updated_at: now },
      })
      .returning(columns);

    return NextResponse.json(toResponse(row));
  } catch (error) {
    console.error('Error saving interests:', error);
    return NextResponse.json({ error: 'Failed to save interests' }, { status: 500 });
  }
}
