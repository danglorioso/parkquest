import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getPersonProfile } from '@/lib/people';

// GET /api/people/[username] — someone's profile, with only what the viewer can
// see. Signed-out callers only get the passport card.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { userId } = await auth();
    const { username } = await params;

    const profile = await getPersonProfile(username, userId);
    if (!profile) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    return NextResponse.json(profile);
  } catch (error) {
    console.error('Error fetching person:', error);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}
