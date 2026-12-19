import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { canStoreHealth, getStoredHealth, recordHealthRun, runHealthChecks, shouldAlert } from '@/lib/appHealth';

// App health for the admin dashboard (web and app).
// GET: the latest automatic run. POST: run the checks now.

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  return NextResponse.json(await getStoredHealth());
}

export async function POST() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const results = await runHealthChecks();
  if (canStoreHealth()) {
    await recordHealthRun(results, { alert: shouldAlert() });
    return NextResponse.json(await getStoredHealth());
  }
  // A preview or a laptop: show the results without storing them.
  const now = new Date().toISOString();
  return NextResponse.json({ lastRunAt: now, checks: results.map(r => ({ ...r, since: now, checkedAt: now })) });
}
