import { eq, desc, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { reports, userProfiles, posts, comments } from '@/lib/db/schema';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';
import type { EnrichedReport } from '@parkquest/types';

// The admin reports queue. getEnrichedReports is the shape /api/admin/reports
// has always returned (the app's admin reads it); the summary is the v2.1
// redesign's Reports page (session 42).

/** Up to 100 reports with this status, newest first, with who and what they're about. */
export async function getEnrichedReports(status: string): Promise<EnrichedReport[]> {
  const rows = await db
    .select()
    .from(reports)
    .where(eq(reports.status, status))
    .orderBy(desc(reports.created_at))
    .limit(100);

  if (rows.length === 0) return [];

  const postIds = rows.filter(r => r.target_type === 'post').map(r => Number(r.target_id));
  const commentIds = rows.filter(r => r.target_type === 'comment').map(r => Number(r.target_id));

  const [postRows, commentRows] = await Promise.all([
    postIds.length > 0
      ? db.select({ id: posts.id, caption: posts.caption, photos: posts.photos, clerk_user_id: posts.clerk_user_id })
          .from(posts).where(inArray(posts.id, postIds))
      : Promise.resolve([]),
    commentIds.length > 0
      ? db.select({ id: comments.id, content: comments.content, user_id: comments.user_id })
          .from(comments).where(inArray(comments.id, commentIds))
      : Promise.resolve([]),
  ]);
  const postMap = new Map(postRows.map(p => [p.id, p]));
  const commentMap = new Map(commentRows.map(c => [c.id, c]));

  // Every user id we'll need a username/display_name for, in one shot.
  const profileIds = new Set<string>();
  for (const r of rows) {
    profileIds.add(r.reporter_id);
    if (r.target_type === 'user') profileIds.add(r.target_id);
    if (r.target_type === 'post') { const p = postMap.get(Number(r.target_id)); if (p) profileIds.add(p.clerk_user_id); }
    if (r.target_type === 'comment') { const c = commentMap.get(Number(r.target_id)); if (c) profileIds.add(c.user_id); }
  }
  const profiles = profileIds.size > 0
    ? await db.select({
        clerk_user_id: userProfiles.clerk_user_id,
        username: userProfiles.username,
        display_name: userProfiles.display_name,
      }).from(userProfiles).where(inArray(userProfiles.clerk_user_id, [...profileIds]))
    : [];
  const profileMap = new Map(profiles.map(p => [p.clerk_user_id, p]));

  const enriched = rows.map(r => {
    let targetUserId: string | null = null;
    let target_content: string | null = null;
    let target_photos: string[] | null = null;
    if (r.target_type === 'user') targetUserId = r.target_id;
    else if (r.target_type === 'post') {
      const p = postMap.get(Number(r.target_id));
      target_content = p?.caption ?? null;
      targetUserId = p?.clerk_user_id ?? null;
      target_photos = Array.isArray(p?.photos)
        ? (p.photos as Array<{ url: string } | string>).map(ph => typeof ph === 'string' ? ph : ph.url)
        : null;
    } else if (r.target_type === 'comment') {
      const c = commentMap.get(Number(r.target_id));
      target_content = c?.content ?? null;
      targetUserId = c?.user_id ?? null;
    }
    const targetProfile = targetUserId ? profileMap.get(targetUserId) : null;
    return {
      ...r,
      reporter_username: profileMap.get(r.reporter_id)?.username ?? null,
      target_user_id: targetUserId,
      target_username: targetProfile?.username ?? null,
      target_display_name: targetProfile?.display_name ?? null,
      target_content,
      target_photos,
    };
  });

  return enriched as unknown as EnrichedReport[];
}

export interface ReportsSummary {
  bounds: RangeBounds;
  byStatus: Record<'open' | 'dismissed' | 'actioned', number>;
  added: { cur: number; prev: number | null };
  resolved: { cur: number; prev: number | null };
  /** Median hours from report to decision, for decisions in the range. */
  medianHours: { cur: number | null; prev: number | null };
  oldestOpen: string | null;
  recent: {
    id: number; target_type: string; reason: string; status: string; reviewer: string | null; target_username: string | null;
    created_at: string; reviewed_at: string; hours: number;
  }[];
}

const ISO = (col: string) => sql.raw(`to_char(${col}, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`);

export async function getReportsSummary(range: AdminRange): Promise<ReportsSummary> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = (col: string) => sql`${etDay(col)} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = (col: string) => (prevStart ? sql`${etDay(col)} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`);
  const hours = sql`EXTRACT(EPOCH FROM (reviewed_at - created_at)) / 3600`;
  const [sumRes, recentRes] = await Promise.all([
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'open')::int AS open,
        COUNT(*) FILTER (WHERE status = 'dismissed')::int AS dismissed,
        COUNT(*) FILTER (WHERE status = 'actioned')::int AS actioned,
        COUNT(*) FILTER (WHERE ${inCur('created_at')})::int AS added_cur,
        COUNT(*) FILTER (WHERE ${inPrev('created_at')})::int AS added_prev,
        COUNT(*) FILTER (WHERE reviewed_at IS NOT NULL AND ${inCur('reviewed_at')})::int AS resolved_cur,
        COUNT(*) FILTER (WHERE reviewed_at IS NOT NULL AND ${inPrev('reviewed_at')})::int AS resolved_prev,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ${hours}) FILTER (WHERE reviewed_at IS NOT NULL AND ${inCur('reviewed_at')}) AS median_cur,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ${hours}) FILTER (WHERE reviewed_at IS NOT NULL AND ${inPrev('reviewed_at')}) AS median_prev,
        ${ISO('MIN(created_at) FILTER (WHERE status = \'open\')')} AS oldest_open
      FROM reports
    `),
    db.execute(sql`
      SELECT r.id, r.target_type, r.reason, r.status, rv.username AS reviewer,
             COALESCE(tu.username, pu.username, cu.username) AS target_username,
             ${ISO('r.created_at')} AS created_at, ${ISO('r.reviewed_at')} AS reviewed_at,
             EXTRACT(EPOCH FROM (r.reviewed_at - r.created_at)) / 3600 AS hours
      FROM reports r
      LEFT JOIN user_profiles rv ON rv.clerk_user_id = r.reviewed_by
      LEFT JOIN user_profiles tu ON r.target_type = 'user' AND tu.clerk_user_id = r.target_id
      LEFT JOIN posts po ON r.target_type = 'post' AND po.id::text = r.target_id
      LEFT JOIN user_profiles pu ON pu.clerk_user_id = po.clerk_user_id
      LEFT JOIN comments c ON r.target_type = 'comment' AND c.id::text = r.target_id
      LEFT JOIN user_profiles cu ON cu.clerk_user_id = c.user_id
      WHERE r.status <> 'open' AND r.reviewed_at IS NOT NULL
      ORDER BY r.reviewed_at DESC LIMIT 8
    `),
  ]);
  const s = sumRes.rows[0] as Record<string, number | string | null>;
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    bounds,
    byStatus: { open: Number(s.open), dismissed: Number(s.dismissed), actioned: Number(s.actioned) },
    added: { cur: Number(s.added_cur), prev: prevStart ? Number(s.added_prev) : null },
    resolved: { cur: Number(s.resolved_cur), prev: prevStart ? Number(s.resolved_prev) : null },
    medianHours: { cur: num(s.median_cur), prev: prevStart ? num(s.median_prev) : null },
    oldestOpen: (s.oldest_open as string | null) ?? null,
    recent: (recentRes.rows as ReportsSummary['recent']).map(r => ({ ...r, id: Number(r.id), hours: Number(r.hours) })),
  };
}
