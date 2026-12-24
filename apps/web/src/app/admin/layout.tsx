import { redirect } from 'next/navigation';
import { sql } from 'drizzle-orm';
import { requireAdmin } from '@/lib/admin';
import { db } from '@/lib/db';
import { AdminShell, type AdminCounts } from '@/components/admin/AdminShell';

export const metadata = { title: 'Admin' };

// v2.1 redesign admin shell (session 41): sidebar with counts, ⌘K search and
// the sticky gold "Admin mode" bar. Reports are never deleted, only dismissed
// or actioned, so the red Reports count clears once every report is reviewed.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/');

  const res = await db.execute(sql`
    SELECT
      (SELECT COUNT(*)::int FROM parks) AS parks,
      (SELECT COUNT(*)::int FROM posts) AS posts,
      (SELECT COUNT(*)::int FROM user_profiles) AS users,
      (SELECT COUNT(*)::int FROM custom_badges) AS badges,
      (SELECT COUNT(*)::int FROM collections) AS collections,
      (SELECT COUNT(*)::int FROM visits WHERE is_bucket_list = false AND visited_date IS NOT NULL) AS visits,
      (SELECT COUNT(*)::int FROM reports WHERE status = 'open') AS reports
  `);
  const counts = res.rows[0] as AdminCounts;

  return <AdminShell counts={counts}>{children}</AdminShell>;
}
