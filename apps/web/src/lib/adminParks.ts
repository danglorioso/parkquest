import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';

// The v3 redesign's admin Parks table (session 43). Visit numbers count
// logged visits (not bucket list); crowd and difficulty are 1–5.

export interface AdminPark {
  park_code: string;
  name: string;
  designation: string | null;
  is_national_park: boolean;
  states: string;
  image_url: string | null;
  custom_stamp: boolean;
  /** Has a full stamp (park_stamps), which shows instead of ring + glyph in the v3 redesign. */
  full_stamp: boolean;
  visits: number;
  bucket: number;
  posts: number;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  /** Share of answers that were "yes", 0–100, or null with no answers. */
  would_return: number | null;
  answered: number;
}

export interface AdminParks {
  bounds: RangeBounds;
  parks: AdminPark[];
  visits: { cur: number; prev: number | null };
  parksVisited: { cur: number; prev: number | null };
  rating: { cur: number | null; prev: number | null };
}

export async function getAdminParks(range: AdminRange): Promise<AdminParks> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = (col: string) => sql`${etDay(col)} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = (col: string) => (prevStart ? sql`${etDay(col)} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`);
  const logged = sql`is_bucket_list = false AND visited_date IS NOT NULL`;

  const [rowsRes, periodRes] = await Promise.all([
    db.execute(sql`
      WITH v AS (
        SELECT park_code,
               COUNT(*) FILTER (WHERE ${logged})::int AS visits,
               COUNT(*) FILTER (WHERE is_bucket_list)::int AS bucket,
               AVG(rating) FILTER (WHERE ${logged} AND rating IS NOT NULL) AS rating,
               AVG(crowd) FILTER (WHERE ${logged} AND crowd IS NOT NULL) AS crowd,
               AVG(difficulty) FILTER (WHERE ${logged} AND difficulty IS NOT NULL) AS difficulty,
               COUNT(*) FILTER (WHERE ${logged} AND would_return = 'yes')::int AS yes,
               COUNT(*) FILTER (WHERE ${logged} AND would_return IS NOT NULL)::int AS answered
        FROM visits GROUP BY park_code
      ),
      po AS (SELECT park_code, COUNT(*)::int AS n FROM posts WHERE park_code IS NOT NULL GROUP BY park_code)
      SELECT p.park_code, p.name, p.designation, p.is_national_park, p.states, p.image_url,
             p.stamp_glyph IS NOT NULL AS custom_stamp,
             EXISTS (SELECT 1 FROM park_stamps ps WHERE ps.park_code = p.park_code) AS full_stamp,
             COALESCE(v.visits, 0) AS visits, COALESCE(v.bucket, 0) AS bucket, COALESCE(po.n, 0) AS posts,
             v.rating, v.crowd, v.difficulty,
             CASE WHEN COALESCE(v.answered, 0) > 0 THEN 100.0 * v.yes / v.answered END AS would_return,
             COALESCE(v.answered, 0) AS answered
      FROM parks p
      LEFT JOIN v ON v.park_code = p.park_code
      LEFT JOIN po ON po.park_code = p.park_code
    `),
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE ${inCur('created_at')})::int AS visits_cur,
        COUNT(*) FILTER (WHERE ${inPrev('created_at')})::int AS visits_prev,
        COUNT(DISTINCT park_code) FILTER (WHERE ${inCur('created_at')})::int AS parks_cur,
        COUNT(DISTINCT park_code) FILTER (WHERE ${inPrev('created_at')})::int AS parks_prev,
        AVG(rating) FILTER (WHERE rating IS NOT NULL AND ${inCur('created_at')}) AS rating_cur,
        AVG(rating) FILTER (WHERE rating IS NOT NULL AND ${inPrev('created_at')}) AS rating_prev
      FROM visits WHERE ${logged}
    `),
  ]);
  const n = (v: unknown) => (v == null ? null : Number(v));
  const t = periodRes.rows[0] as Record<string, unknown>;
  return {
    bounds,
    parks: (rowsRes.rows as Record<string, unknown>[]).map(r => ({
      park_code: String(r.park_code), name: String(r.name), designation: (r.designation as string | null) ?? null,
      is_national_park: !!r.is_national_park, states: String(r.states ?? ''), image_url: (r.image_url as string | null) ?? null,
      custom_stamp: !!r.custom_stamp, full_stamp: !!r.full_stamp, visits: Number(r.visits), bucket: Number(r.bucket), posts: Number(r.posts),
      rating: n(r.rating), crowd: n(r.crowd), difficulty: n(r.difficulty), would_return: n(r.would_return), answered: Number(r.answered),
    })),
    visits: { cur: Number(t.visits_cur), prev: prevStart ? Number(t.visits_prev) : null },
    parksVisited: { cur: Number(t.parks_cur), prev: prevStart ? Number(t.parks_prev) : null },
    rating: { cur: n(t.rating_cur), prev: prevStart ? n(t.rating_prev) : null },
  };
}
