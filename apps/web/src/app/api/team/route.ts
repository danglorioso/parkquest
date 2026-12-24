import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';

// The ParkQuest team (user_profiles.is_admin), for the star beside their names
// in lists whose own API doesn't carry the flag: friends, search, likes,
// notifications and the rest (Dan, Dec 11). The star already shows who they
// are, so this reveals nothing new.
export async function GET() {
  try {
    const rows = await db
      .select({ id: userProfiles.clerk_user_id, username: userProfiles.username })
      .from(userProfiles)
      .where(eq(userProfiles.is_admin, true));
    return NextResponse.json(
      { ids: rows.map(r => r.id), usernames: rows.map(r => r.username) },
      { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('Error fetching team:', error);
    return NextResponse.json({ error: 'Failed to fetch team' }, { status: 500 });
  }
}
