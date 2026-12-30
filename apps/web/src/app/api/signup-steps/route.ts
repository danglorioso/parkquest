import { NextResponse } from 'next/server';
import { clientIp, overLimit } from '@/lib/rateLimit';
import { parseSignupAttempt, saveSignupAttempt } from '@/lib/signupSteps';
import { platformFromHeaders } from '@/lib/signupPlatform';

// POST /api/signup-steps: a sign-up screen someone reached. No account needed,
// since there isn't one yet. The IP is only used for the limit, never stored.
export async function POST(request: Request) {
  if (overLimit(`signup-steps:${clientIp(request)}`, 60, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  const attempt = parseSignupAttempt(await request.json().catch(() => null));
  if (!attempt) return NextResponse.json({ error: 'Invalid report' }, { status: 400 });
  try {
    await saveSignupAttempt(attempt, platformFromHeaders(request.headers));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error saving a sign-up step:', error);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}
