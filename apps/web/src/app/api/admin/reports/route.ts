import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getEnrichedReports } from '@/lib/adminReports';

// GET /api/admin/reports?status=open — moderation queue
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') ?? 'open';

  return NextResponse.json(await getEnrichedReports(status));
}
