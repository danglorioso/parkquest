import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDrafts } from '@/lib/drafts';

// GET /api/drafts — the signed-in user's log drafts, newest first
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return NextResponse.json({ drafts: await getDrafts(userId) });
  } catch (error) {
    console.error('Error fetching drafts:', error);
    return NextResponse.json({ error: 'Failed to fetch drafts' }, { status: 500 });
  }
}
