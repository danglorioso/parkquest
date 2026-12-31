import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getRecentActivity } from '@/lib/adminActivity';
import { getAdminDashboard, parseDashboardRange } from '@/lib/adminDashboard';

// The v2.1 redesign's dashboard data (?range=today|7d|30d|90d|all). New and additive:
// the live app's admin screens keep using /api/admin/stats.
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  const range = parseDashboardRange(new URL(request.url).searchParams.get('range'));
  // The latest rows come from the Activity log's own query, so the two always match.
  const [dashboard, latest] = await Promise.all([getAdminDashboard(range), getRecentActivity(8)]);
  return NextResponse.json({ ...dashboard, latest });
}
