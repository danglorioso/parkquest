import { NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';
import { clientIp, overLimit } from '@/lib/rateLimit';
import { isVulgarName } from '@/lib/vulgarNames';

// GET /api/username-available?u=name — the live "Available" check on the
// app's Create account form (v2.1 redesign). Public: usernames are already
// public on profile pages. Clerk owns usernames, so it's asked directly.
// Returns { available: boolean, reason?: string }. Limited per IP, like
// /api/username/check.
const USERNAME = /^[a-z0-9_]{3,30}$/;

export async function GET(request: Request) {
  const u = (new URL(request.url).searchParams.get('u') ?? '').trim().toLowerCase();
  if (overLimit(`username-available:${clientIp(request)}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Too many checks. Try again in a minute.' }, { status: 429 });
  }
  if (!USERNAME.test(u)) {
    return NextResponse.json({ available: false, reason: '3 to 30 lowercase letters, numbers or underscores' });
  }
  if (isVulgarName(u)) return NextResponse.json({ available: false, reason: 'That username isn’t allowed' });
  try {
    const client = await clerkClient();
    const { totalCount } = await client.users.getUserList({ username: [u], limit: 1 });
    return NextResponse.json({ available: totalCount === 0 });
  } catch (error) {
    console.error('Error checking username:', error);
    return NextResponse.json({ error: 'Failed to check username' }, { status: 500 });
  }
}
