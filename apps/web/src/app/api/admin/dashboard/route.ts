import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getAdminDashboard, parseAdminRange } from '@/lib/adminDashboard';

// The v2.1 redesign's dashboard data (?range=7d|30d|90d|all). New and additive:
// the live app's admin screens keep using /api/admin/stats.
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  const range = parseAdminRange(new URL(request.url).searchParams.get('range'));
  return NextResponse.json(await getAdminDashboard(range));
}
