import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { ACTIVITY_FILTERS, getActivityExport } from '@/lib/adminActivity';

// The admin Activity log as CSV (v2.1 redesign, session 42): the same range and
// type filter as the page, one raw event per row (not folded), Eastern times.

const COLUMNS = ['time_eastern', 'type', 'actor', 'target', 'park', 'badge', 'post_id', 'detail'] as const;

function cell(v: unknown) {
  if (v == null) return '';
  let s = String(v);
  // Spreadsheet apps run cells that start with these as formulas.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const range = parseAdminRange(req.nextUrl.searchParams.get('range') ?? undefined);
  const t = req.nextUrl.searchParams.get('type');
  const type = ACTIVITY_FILTERS.some(f => f.key === t) ? t! : 'all';
  const rows = await getActivityExport(range, type);
  const body = [COLUMNS.join(','), ...rows.map(r => COLUMNS.map(c => cell(r[c])).join(','))].join('\r\n');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="parkquest-activity-${type}-${range}-${today}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
