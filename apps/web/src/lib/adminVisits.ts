import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';

// The v2.1 redesign's admin Visits page (session 43). A "past trip" is a visit
// logged at least two days after it happened (Add past trips, or catching up).

export const VISIT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'trips', label: 'Trips' },
  { key: 'past', label: 'Past trips' },
  { key: 'bucket', label: 'Bucket list' },
  { key: 'photos', label: 'With photos' },
] as const;
export type VisitFilter = (typeof VISIT_FILTERS)[number]['key'];

export interface AdminVisit {
  id: number;
  username: string | null;
  park: string;
  park_code: string;
  bucket: boolean;
  past: boolean;
  visited: string | null;
  precision: string | null;
  exact: boolean;
  visibility: string;
  rating: number | null;
  photos: number;
  /** ISO UTC. */
  created_at: string;
  day: string;
}

export interface AdminVisits {
  bounds: RangeBounds;
  tiles: Record<'visits' | 'people' | 'past' | 'bucket', { cur: number; prev: number | null }>;
  rating: number | null;
  withPhotos: number;
  visibility: { private: number; friends: number; public: number };
  counts: Record<VisitFilter, number>;
  visits: AdminVisit[];
  hasMore: boolean;
}

const PAST = sql`(v.visited_date IS NOT NULL AND v.visited_date::date < ${etDay('v.created_at')} - 1)`;
const PHOTOS = sql`(COALESCE(jsonb_array_length(v.photos), 0) + CASE WHEN v.cover_photo IS NOT NULL AND NOT (COALESCE(v.photos, '[]'::jsonb) ? v.cover_photo) THEN 1 ELSE 0 END)`;
const LOGGED = sql`(v.is_bucket_list = false AND v.visited_date IS NOT NULL)`;

const FILTER_SQL: Record<VisitFilter, ReturnType<typeof sql>> = {
  all: sql`true`,
  trips: LOGGED,
  past: sql`(${LOGGED} AND ${PAST})`,
  bucket: sql`v.is_bucket_list = true`,
  photos: sql`${PHOTOS} > 0`,
};

export async function getAdminVisits(range: AdminRange, filter: VisitFilter, page: number, pageSize = 250): Promise<AdminVisits> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = sql`${etDay('v.created_at')} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = prevStart ? sql`${etDay('v.created_at')} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`;

  const [tilesRes, rowsRes] = await Promise.all([
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED})::int AS visits_cur,
        COUNT(*) FILTER (WHERE ${inPrev} AND ${LOGGED})::int AS visits_prev,
        COUNT(DISTINCT v.clerk_user_id) FILTER (WHERE ${inCur} AND ${LOGGED})::int AS people_cur,
        COUNT(DISTINCT v.clerk_user_id) FILTER (WHERE ${inPrev} AND ${LOGGED})::int AS people_prev,
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED} AND ${PAST})::int AS past_cur,
        COUNT(*) FILTER (WHERE ${inPrev} AND ${LOGGED} AND ${PAST})::int AS past_prev,
        COUNT(*) FILTER (WHERE ${inCur} AND v.is_bucket_list)::int AS bucket_cur,
        COUNT(*) FILTER (WHERE ${inPrev} AND v.is_bucket_list)::int AS bucket_prev,
        AVG(v.rating) FILTER (WHERE ${inCur} AND ${LOGGED} AND v.rating IS NOT NULL) AS rating,
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED} AND ${PHOTOS} > 0)::int AS with_photos,
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED} AND COALESCE(v.visibility, 'private') = 'private')::int AS vis_private,
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED} AND v.visibility = 'friends')::int AS vis_friends,
        COUNT(*) FILTER (WHERE ${inCur} AND ${LOGGED} AND v.visibility = 'public')::int AS vis_public,
        COUNT(*) FILTER (WHERE ${inCur})::int AS c_all,
        COUNT(*) FILTER (WHERE ${inCur} AND ${FILTER_SQL.trips})::int AS c_trips,
        COUNT(*) FILTER (WHERE ${inCur} AND ${FILTER_SQL.past})::int AS c_past,
        COUNT(*) FILTER (WHERE ${inCur} AND ${FILTER_SQL.bucket})::int AS c_bucket,
        COUNT(*) FILTER (WHERE ${inCur} AND ${FILTER_SQL.photos})::int AS c_photos
      FROM visits v
    `),
    db.execute(sql`
      SELECT v.id, up.username, p.name AS park, v.park_code, v.is_bucket_list AS bucket, ${PAST} AS past,
             to_char(v.visited_date, 'YYYY-MM-DD') AS visited, v.visited_date_precision AS precision, v.visited_date_exact AS exact,
             COALESCE(v.visibility, 'private') AS visibility, v.rating, ${PHOTOS}::int AS photos,
             to_char(v.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
             to_char(${etDay('v.created_at')}, 'YYYY-MM-DD') AS day
      FROM visits v
      JOIN parks p ON p.park_code = v.park_code
      LEFT JOIN user_profiles up ON up.clerk_user_id = v.clerk_user_id
      WHERE ${inCur} AND ${FILTER_SQL[filter]}
      ORDER BY v.created_at DESC, v.id DESC
      LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}
    `),
  ]);
  const t = tilesRes.rows[0] as Record<string, number | string | null>;
  const pair = (k: string) => ({ cur: Number(t[`${k}_cur`]), prev: prevStart ? Number(t[`${k}_prev`]) : null });
  const rows = rowsRes.rows as unknown as AdminVisit[];
  return {
    bounds,
    tiles: { visits: pair('visits'), people: pair('people'), past: pair('past'), bucket: pair('bucket') },
    rating: t.rating == null ? null : Number(t.rating),
    withPhotos: Number(t.with_photos),
    visibility: { private: Number(t.vis_private), friends: Number(t.vis_friends), public: Number(t.vis_public) },
    counts: { all: Number(t.c_all), trips: Number(t.c_trips), past: Number(t.c_past), bucket: Number(t.c_bucket), photos: Number(t.c_photos) },
    visits: rows.slice(0, pageSize).map(r => ({ ...r, id: Number(r.id), photos: Number(r.photos), rating: r.rating == null ? null : Number(r.rating) })),
    hasMore: rows.length > pageSize,
  };
}
