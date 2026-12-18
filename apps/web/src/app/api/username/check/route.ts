import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { checkUsername } from '@/lib/usernameCheck';
import { clientIp, overLimit } from '@/lib/rateLimit';

// GET /api/username/check?u=name (&first=&last=) — the live username check on
// "One last thing." and Settings › Profile (design v2.1.1 §2.1.1.4). Returns
// { available, reason?: 'taken' | 'reserved' | 'invalid', suggestions? }.
// Your own current username counts as available.
//
// It works signed out too: a new account picks its username before Clerk
// creates the account, so there's no session yet. About 30 checks a minute
// per account, or per IP address when signed out.
export async function GET(request: Request) {
  try {
    const { userId } = await auth();
    if (overLimit(`username-check:${userId ?? clientIp(request)}`, 30, 60_000)) {
      return NextResponse.json({ error: 'Too many checks. Try again in a minute.' }, { status: 429 });
    }
    const params = new URL(request.url).searchParams;
    const result = await checkUsername(params.get('u') ?? '', {
      userId,
      first: params.get('first') ?? undefined,
      last: params.get('last') ?? undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error checking username:', error);
    return NextResponse.json({ error: 'Failed to check username' }, { status: 500 });
  }
}
