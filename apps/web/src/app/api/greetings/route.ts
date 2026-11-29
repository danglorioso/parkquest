import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { greetings } from '@/lib/db/schema';

// GET /api/greetings — the Explore greeting lines that are turned on. Public:
// contains no user data. Each device picks its own line, so details like
// location stay on it (see GreetingKind for the rules).
export async function GET() {
  try {
    const lines = await db
      .select({
        id: greetings.id,
        text: greetings.text,
        kind: greetings.kind,
        conditions: greetings.conditions,
      })
      .from(greetings)
      .where(eq(greetings.enabled, true))
      .orderBy(asc(greetings.id));

    return NextResponse.json(
      { greetings: lines },
      { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('Error fetching greetings:', error);
    return NextResponse.json({ error: 'Failed to fetch greetings' }, { status: 500 });
  }
}
