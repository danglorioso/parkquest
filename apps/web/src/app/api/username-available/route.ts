import { NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';

// GET /api/username-available?u=name — the live "Available" check on the
// app's Create account form (v2.1 redesign). Public: usernames are already
// public on profile pages. Clerk owns usernames, so it's asked directly.
// Returns { available: boolean, reason?: string }.
const USERNAME = /^[a-z0-9_]{3,30}$/;

export async function GET(request: Request) {
  const u = (new URL(request.url).searchParams.get('u') ?? '').trim().toLowerCase();
  if (!USERNAME.test(u)) {
    return NextResponse.json({ available: false, reason: '3 to 30 lowercase letters, numbers or underscores' });
  }
  try {
    const client = await clerkClient();
    const { totalCount } = await client.users.getUserList({ username: [u], limit: 1 });
    return NextResponse.json({ available: totalCount === 0 });
  } catch (error) {
    console.error('Error checking username:', error);
    return NextResponse.json({ error: 'Failed to check username' }, { status: 500 });
  }
}
