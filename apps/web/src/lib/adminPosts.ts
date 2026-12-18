import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';

// The v2.1 redesign's admin Posts page (session 42): a photo grid of the
// range's posts, filtered by comments or reports.

export const POST_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'comments', label: 'With comments' },
  { key: 'reported', label: 'Reported' },
  { key: 'no-photo', label: 'No photo' },
] as const;
export type PostFilter = (typeof POST_FILTERS)[number]['key'];

export interface AdminPost {
  id: number;
  photo: string | null;
  photo_count: number;
  caption: string | null;
  username: string | null;
  park: string | null;
  badge: string | null;
  visibility: string | null;
  created_at: string;
  likes: number;
  comments: number;
  reports: number;
  open_reports: number;
}

export interface AdminPosts {
  bounds: RangeBounds;
  tiles: Record<'posts' | 'posters' | 'likes' | 'comments', { cur: number; prev: number | null }>;
  counts: Record<PostFilter, number>;
  openReported: number;
  posts: AdminPost[];
  hasMore: boolean;
}

const FILTER_SQL: Record<PostFilter, ReturnType<typeof sql>> = {
  all: sql`true`,
  comments: sql`x.comments > 0`,
  reported: sql`x.reports > 0`,
  'no-photo': sql`x.photo IS NULL`,
};

export async function getAdminPosts(range: AdminRange, filter: PostFilter, page: number, pageSize = 40): Promise<AdminPosts> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = (col: string) => sql`${etDay(col)} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = (col: string) => (prevStart ? sql`${etDay(col)} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`);

  const base = sql`
    SELECT po.id,
           -- A visit's post shows the visit's photos (the post's own list is empty).
           COALESCE(NULLIF(po.photos->0->>'url', ''), CASE WHEN jsonb_typeof(po.photos->0) = 'string' THEN NULLIF(po.photos->>0, '') END, NULLIF(v.cover_photo, ''), v.photos->>0) AS photo,
           GREATEST(COALESCE(jsonb_array_length(po.photos), 0), COALESCE(jsonb_array_length(v.photos), 0))::int AS photo_count,
           COALESCE(NULLIF(po.caption, ''), NULLIF(v.highlight, ''), NULLIF(v.title, '')) AS caption, up.username, p.name AS park, cb.name AS badge, COALESCE(v.visibility, po.visibility) AS visibility,
           to_char(po.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at, po.created_at AS ts,
           (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = po.id) AS likes,
           (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = po.id) AS comments,
           (SELECT COUNT(*)::int FROM reports r WHERE r.target_type = 'post' AND r.target_id = po.id::text) AS reports,
           (SELECT COUNT(*)::int FROM reports r WHERE r.target_type = 'post' AND r.target_id = po.id::text AND r.status = 'open') AS open_reports
    FROM posts po
    LEFT JOIN user_profiles up ON up.clerk_user_id = po.clerk_user_id
    LEFT JOIN parks p ON p.park_code = po.park_code
    LEFT JOIN custom_badges cb ON cb.badge_id = po.badge_id
    LEFT JOIN visits v ON v.id = po.visit_id
    WHERE ${inCur('po.created_at')}
  `;

  const [tilesRes, countsRes, rowsRes] = await Promise.all([
    db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM posts WHERE ${inCur('created_at')}) AS posts_cur,
        (SELECT COUNT(*)::int FROM posts WHERE ${inPrev('created_at')}) AS posts_prev,
        (SELECT COUNT(DISTINCT clerk_user_id)::int FROM posts WHERE ${inCur('created_at')}) AS posters_cur,
        (SELECT COUNT(DISTINCT clerk_user_id)::int FROM posts WHERE ${inPrev('created_at')}) AS posters_prev,
        (SELECT COUNT(*)::int FROM likes WHERE ${inCur('created_at')}) AS likes_cur,
        (SELECT COUNT(*)::int FROM likes WHERE ${inPrev('created_at')}) AS likes_prev,
        (SELECT COUNT(*)::int FROM comments WHERE ${inCur('created_at')}) AS comments_cur,
        (SELECT COUNT(*)::int FROM comments WHERE ${inPrev('created_at')}) AS comments_prev,
        (SELECT COUNT(DISTINCT target_id)::int FROM reports WHERE target_type = 'post' AND status = 'open'
           AND target_id IN (SELECT id::text FROM posts)) AS open_reported
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS "all",
             COUNT(*) FILTER (WHERE x.comments > 0)::int AS comments,
             COUNT(*) FILTER (WHERE x.reports > 0)::int AS reported,
             COUNT(*) FILTER (WHERE x.photo IS NULL)::int AS "no-photo"
      FROM (${base}) x
    `),
    db.execute(sql`
      SELECT * FROM (${base}) x WHERE ${FILTER_SQL[filter]}
      ORDER BY x.ts DESC
      LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}
    `),
  ]);

  const t = tilesRes.rows[0] as Record<string, number>;
  const pair = (k: string) => ({ cur: Number(t[`${k}_cur`]), prev: prevStart ? Number(t[`${k}_prev`]) : null });
  const c = countsRes.rows[0] as Record<PostFilter, number>;
  const rows = rowsRes.rows as unknown as AdminPost[];
  return {
    bounds,
    tiles: { posts: pair('posts'), posters: pair('posters'), likes: pair('likes'), comments: pair('comments') },
    counts: Object.fromEntries(POST_FILTERS.map(f => [f.key, Number(c[f.key])])) as Record<PostFilter, number>,
    openReported: Number(t.open_reported),
    posts: rows.slice(0, pageSize).map(r => ({
      ...r, id: Number(r.id), photo_count: Number(r.photo_count), likes: Number(r.likes), comments: Number(r.comments),
      reports: Number(r.reports), open_reports: Number(r.open_reports),
    })),
    hasMore: rows.length > pageSize,
  };
}
