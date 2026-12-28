import { NextRequest, NextResponse } from 'next/server';
import { canStoreHealth, recordHealthRun, runScheduledChecks, shouldAlert } from '@/lib/appHealth';

// Every 10 minutes (vercel.json): runs the app health checks. Every 3 hours, or
// when something fails, it also checks the database, stores the results for the
// admin dashboard, and sends alerts (lib/appHealth.ts).

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}` when CRON_SECRET is set.
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { results, complete } = await runScheduledChecks();
  if (complete && canStoreHealth()) await recordHealthRun(results, { alert: shouldAlert() });
  return NextResponse.json({ ok: results.every(r => r.status !== 'bad'), results });
}
