import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getActiveNow } from '@/lib/activeEvents';

// Members active in the last 15 minutes, for the dashboard's live count
// (components/admin/ActiveNow.tsx).
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  return NextResponse.json({ now: await getActiveNow() }, { headers: { 'Cache-Control': 'no-store' } });
}
