import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { getActivity, getPersonActivity, ACTIVITY_FILTERS } from '@/lib/adminActivity';
import { getAdminUsers, getPerson } from '@/lib/adminUsers';
import { getAdminPosts, POST_FILTERS, type PostFilter } from '@/lib/adminPosts';
import { getAdminVisits, VISIT_FILTERS, type VisitFilter } from '@/lib/adminVisits';
import { getAdminBadges } from '@/lib/adminBadges';
import { getAdminParks } from '@/lib/adminParks';
import { getReportsSummary } from '@/lib/adminReports';
import { getAdminCollectionsData } from '@/lib/adminCollections';
import { getEmailHealth } from '@/lib/adminEmail';
import { getAdminReservedUsernames } from '@/lib/reservedUsernames';

// The web admin pages' own data (v2.1 redesign), for the app's admin screens:
// GET /api/admin/pages/{activity|users|posts|visits|badges|parks|reports}
// ?range=today|7d|30d|90d|all&filter=&page=, and {collections|email|usernames} and
// person?username=, which have no range. Read only. New and additive: the live
// app's admin keeps reading /api/admin/stats, /users, /posts and the rest.
export async function GET(request: Request, { params }: { params: Promise<{ section: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const { section } = await params;
  const q = new URL(request.url).searchParams;
  const range = parseAdminRange(q.get('range'));
  const filter = q.get('filter') ?? 'all';
  const page = Math.max(1, Number(q.get('page')) || 1);

  switch (section) {
    case 'activity':
      return NextResponse.json(await getActivity(range, ACTIVITY_FILTERS.some(f => f.key === filter) ? filter : 'all', page, 40));
    case 'users':
      return NextResponse.json(await getAdminUsers(range));
    case 'posts': {
      const f = (POST_FILTERS.some(x => x.key === filter) ? filter : 'all') as PostFilter;
      return NextResponse.json(await getAdminPosts(range, f, page, 30));
    }
    case 'visits': {
      const f = (VISIT_FILTERS.some(x => x.key === filter) ? filter : 'all') as VisitFilter;
      return NextResponse.json(await getAdminVisits(range, f, page, 80));
    }
    case 'badges':
      return NextResponse.json(await getAdminBadges(range));
    case 'parks':
      return NextResponse.json(await getAdminParks(range));
    case 'reports':
      return NextResponse.json(await getReportsSummary(range));
    case 'collections':
      return NextResponse.json(await getAdminCollectionsData());
    case 'email':
      return NextResponse.json(await getEmailHealth());
    case 'usernames':
      return NextResponse.json({ reserved: await getAdminReservedUsernames() });
    case 'person': {
      const person = await getPerson(q.get('username') ?? '');
      if (!person) return NextResponse.json({ error: 'No member with that username' }, { status: 404 });
      return NextResponse.json({ ...person, events: await getPersonActivity(person.user.clerk_user_id) });
    }
    default:
      return NextResponse.json({ error: 'Unknown section' }, { status: 404 });
  }
}
