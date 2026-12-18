import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { and, eq, sql } from 'drizzle-orm';
import type { InterestSuggestions } from '@parkquest/types';
import { db } from '@/lib/db';
import { visits } from '@/lib/db/schema';
import { suggestInterests } from '@/lib/interests';

// GET /api/interests/suggestions — interests based on the signed-in user's
// trips. Worked out on each request and never saved, so they stay current.
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const trips = await db
      .select({ activities: visits.activities })
      .from(visits)
      .where(and(eq(visits.clerk_user_id, userId), sql`${visits.is_bucket_list} IS NOT TRUE`));

    const body: InterestSuggestions = {
      interests: suggestInterests(trips.map((t) => t.activities)),
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error('Error suggesting interests:', error);
    return NextResponse.json({ error: 'Failed to suggest interests' }, { status: 500 });
  }
}
