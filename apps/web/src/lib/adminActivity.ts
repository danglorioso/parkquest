import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';

const ET = 'America/New_York';

// The v2.1 redesign's admin Activity log (session 42): every event in one
// timeline, read straight from each table (there's no audit table). The
// notifications that likes, comments and friend requests create aren't
// events of their own: they show as "· notified" on the event they came
// from. Broadcasts (system notifications) are one event per send.

export type ActivityType =
  | 'joined' | 'visit' | 'bucket' | 'post' | 'like' | 'comment' | 'badge'
  | 'friend_request' | 'friends' | 'report' | 'broadcast';

export const ACTIVITY_FILTERS: { key: string; label: string; types: ActivityType[] }[] = [
  { key: 'all', label: 'All', types: [] },
  { key: 'visits', label: 'Visits', types: ['visit', 'bucket'] },
  { key: 'posts', label: 'Posts', types: ['post'] },
  { key: 'likes', label: 'Likes', types: ['like'] },
  { key: 'comments', label: 'Comments', types: ['comment'] },
  { key: 'badges', label: 'Badges', types: ['badge'] },
  { key: 'friends', label: 'Friends', types: ['friend_request', 'friends'] },
  { key: 'joined', label: 'New members', types: ['joined'] },
  { key: 'reports', label: 'Reports', types: ['report'] },
  { key: 'broadcasts', label: 'Broadcasts', types: ['broadcast'] },
];

export interface ActivityEvent {
  type: ActivityType;
  /** ISO UTC. */
  at: string;
  /** YYYY-MM-DD, Eastern. */
  day: string;
  actor: string | null;
  target: string | null;
  park: string | null;
  park_code: string | null;
  badge: string | null;
  post_id: number | null;
  detail: string | null;
  notified: boolean;
}

const EVENTS = sql`
  SELECT 'joined' AS type, up.created_at AS at, up.clerk_user_id AS actor_id, NULL::varchar AS target_id,
         NULL::varchar AS park_code, NULL::varchar AS badge_id, NULL::int AS post_id, NULL::text AS detail
  FROM user_profiles up
  UNION ALL
  SELECT CASE WHEN v.is_bucket_list THEN 'bucket' ELSE 'visit' END, v.created_at, v.clerk_user_id, NULL, v.park_code, NULL, NULL, NULL
  FROM visits v
  UNION ALL
  SELECT 'post', po.created_at, po.clerk_user_id, NULL, po.park_code, po.badge_id, po.id, LEFT(po.caption, 100)
  FROM posts po
  UNION ALL
  SELECT 'like', l.created_at, l.user_id, po.clerk_user_id, po.park_code, NULL, po.id, NULL
  FROM likes l JOIN posts po ON po.id = l.post_id
  UNION ALL
  SELECT 'comment', c.created_at, c.user_id, po.clerk_user_id, po.park_code, NULL, po.id, LEFT(c.content, 100)
  FROM comments c JOIN posts po ON po.id = c.post_id
  UNION ALL
  SELECT 'badge', ub.earned_at, ub.clerk_user_id, NULL, NULL, ub.badge_id, NULL, NULL
  FROM user_badges ub
  UNION ALL
  SELECT 'friend_request', f.created_at, f.requester_id, f.recipient_id, NULL, NULL, NULL, f.status
  FROM friendships f
  UNION ALL
  SELECT 'friends', f.updated_at, f.recipient_id, f.requester_id, NULL, NULL, NULL, NULL
  FROM friendships f WHERE f.status = 'accepted' AND f.updated_at > f.created_at
  UNION ALL
  SELECT 'report', r.created_at, r.reporter_id, NULL, NULL, NULL, NULL, r.target_type || ' · ' || r.reason
  FROM reports r
  UNION ALL
  SELECT 'broadcast', MIN(n.created_at), MIN(n.actor_id), NULL, NULL, NULL, NULL,
         COUNT(*)::text || '|' || COALESCE(n.metadata->>'title', '') || '|' || COALESCE(n.metadata->>'message', '')
  FROM notifications n WHERE n.type = 'system'
  GROUP BY date_trunc('minute', n.created_at), n.metadata->>'title', n.metadata->>'message'
`;

function typeFilter(types: ActivityType[]) {
  if (!types.length) return sql`true`;
  return sql`ev.type IN (${sql.join(types.map(t => sql`${t}`), sql`, `)})`;
}

// A page is a number of rows as they're shown, not of raw events. Someone
// logging 80 past trips is one row on screen, but its hundreds of events used
// to fill the first page and push everyone else's (new members included) off it.
// This numbers each event with the row it lands in, by the same rules as fold()
// in components/admin/ActivityRows.tsx and the app's copy: keep them in step.
const FAMILY_SQL = sql`CASE WHEN ev.type IN ('visit', 'bucket', 'post', 'badge') THEN 'trip' ELSE ev.type END`;
const EVENT_ORDER = sql`ev.at DESC, ev.type, ev.actor_id, ev.target_id, ev.post_id, ev.park_code, ev.badge_id`;

function numberedRows(where: ReturnType<typeof sql>) {
  return sql`
    SELECT x.*, SUM(x.starts_row) OVER (ORDER BY x.seq) AS row_no
    FROM (
      SELECT ev.*, ROW_NUMBER() OVER w AS seq,
             CASE WHEN ${FAMILY_SQL} IN ('trip', 'like', 'comment', 'friend_request', 'friends')
                   AND ${FAMILY_SQL} = LAG(${FAMILY_SQL}) OVER w
                   AND ev.actor_id = LAG(ev.actor_id) OVER w
                   AND ${etDay('ev.at')} = LAG(${etDay('ev.at')}) OVER w
                   AND LAG(ev.at) OVER w - ev.at < INTERVAL '10 minutes'
                  THEN 0 ELSE 1 END AS starts_row
      FROM (${EVENTS}) ev
      WHERE ${where}
      WINDOW w AS (ORDER BY ${EVENT_ORDER})
    ) x
  `;
}

type ActivityRow = ActivityEvent & { total_rows: number };

/** The events in rows `after` + 1 to `upTo`, newest first. */
function activityRows(where: ReturnType<typeof sql>, after: number, upTo: number) {
  return db.execute(sql`
    WITH numbered AS (${numberedRows(where)})
    SELECT ev.type,
           to_char(ev.at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at,
           to_char(${etDay('ev.at')}, 'YYYY-MM-DD') AS day,
           au.username AS actor, tu.username AS target, p.name AS park, ev.park_code,
           cb.name AS badge, ev.post_id, ev.detail,
           (ev.type IN ('like', 'comment', 'friend_request', 'friends') AND EXISTS (
             SELECT 1 FROM notifications n
             WHERE n.actor_id = ev.actor_id AND n.recipient_id = ev.target_id
               AND n.created_at BETWEEN ev.at - INTERVAL '2 minutes' AND ev.at + INTERVAL '2 minutes'
           )) AS notified,
           (SELECT MAX(row_no) FROM numbered)::int AS total_rows
    FROM numbered ev
    LEFT JOIN user_profiles au ON au.clerk_user_id = ev.actor_id
    LEFT JOIN user_profiles tu ON tu.clerk_user_id = ev.target_id
    LEFT JOIN parks p ON p.park_code = ev.park_code
    LEFT JOIN custom_badges cb ON cb.badge_id = ev.badge_id
    WHERE ev.row_no > ${after} AND ev.row_no <= ${upTo}
    ORDER BY ev.seq
  `);
}

const toEvents = (rows: ActivityRow[]): ActivityEvent[] =>
  rows.map(({ total_rows: _, ...r }) => ({ ...r, post_id: r.post_id == null ? null : Number(r.post_id), notified: !!r.notified }));

/** The newest `rows` rows of the last 30 days, for the dashboard. */
export async function getRecentActivity(rows: number): Promise<ActivityEvent[]> {
  const res = await activityRows(sql`ev.at > NOW() - INTERVAL '30 days'`, 0, rows);
  return toEvents(res.rows as unknown as ActivityRow[]);
}

export interface ActivityPage {
  bounds: RangeBounds;
  /** Per filter key, in the range and (null for all time) the period before it. */
  counts: Record<string, number>;
  prevCounts: Record<string, number> | null;
  series: { bucket: string; count: number }[];
  /** Today only: per Eastern hour, 0 to 23, null for hours still to come. A day series would be one bar. */
  hours: { hour: number; count: number | null }[] | null;
  events: ActivityEvent[];
  hasMore: boolean;
}

/** `pageSize` counts rows as shown, so a page can hold many more events than that. */
export async function getActivity(range: AdminRange, filterKey: string, page: number, pageSize = 60): Promise<ActivityPage> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd, unit } = bounds;
  const filter = ACTIVITY_FILTERS.find(f => f.key === filterKey) ?? ACTIVITY_FILTERS[0];
  const inCur = sql`${etDay('ev.at')} BETWEEN ${start}::date AND ${end}::date`;
  const step = sql.raw(unit === 'week' ? `'1 week'` : `'1 day'`);
  const bucketOf = (e: ReturnType<typeof sql>) => (unit === 'week' ? sql`date_trunc('week', ${e})::date` : e);

  const [countsRes, prevRes, seriesRes, rowsRes, hoursRes] = await Promise.all([
    db.execute(sql`SELECT ev.type, COUNT(*)::int AS n FROM (${EVENTS}) ev WHERE ${inCur} GROUP BY ev.type`),
    prevStart
      ? db.execute(sql`SELECT ev.type, COUNT(*)::int AS n FROM (${EVENTS}) ev WHERE ${etDay('ev.at')} BETWEEN ${prevStart}::date AND ${prevEnd}::date GROUP BY ev.type`)
      : Promise.resolve(null),
    db.execute(sql`
      WITH buckets AS (SELECT generate_series(${bucketOf(sql`${start}::date`)}, ${end}::date, INTERVAL ${step})::date AS b),
      d AS (SELECT ${bucketOf(etDay('ev.at'))} AS b FROM (${EVENTS}) ev WHERE ${inCur} AND ${typeFilter(filter.types)})
      SELECT to_char(buckets.b, 'YYYY-MM-DD') AS bucket, COUNT(d.b)::int AS count
      FROM buckets LEFT JOIN d ON d.b = buckets.b GROUP BY buckets.b ORDER BY buckets.b
    `),
    activityRows(sql`${inCur} AND ${typeFilter(filter.types)}`, (page - 1) * pageSize, page * pageSize),
    range !== 'today' ? Promise.resolve(null) : db.execute(sql`
      WITH d AS (
        SELECT EXTRACT(HOUR FROM ev.at AT TIME ZONE 'UTC' AT TIME ZONE ${sql.raw(`'${ET}'`)})::int AS h
        FROM (${EVENTS}) ev WHERE ${inCur} AND ${typeFilter(filter.types)}
      )
      SELECT hs.h AS hour, COUNT(d.h)::int AS count,
             EXTRACT(HOUR FROM NOW() AT TIME ZONE ${sql.raw(`'${ET}'`)})::int AS now_h
      FROM generate_series(0, 23) AS hs(h) LEFT JOIN d ON d.h = hs.h
      GROUP BY hs.h ORDER BY hs.h
    `),
  ]);

  const tally = (res: { rows: unknown[] }) => {
    const byType = new Map((res.rows as { type: ActivityType; n: number }[]).map(r => [r.type, Number(r.n)]));
    const out: Record<string, number> = {};
    for (const f of ACTIVITY_FILTERS) {
      out[f.key] = f.types.length ? f.types.reduce((a, t) => a + (byType.get(t) ?? 0), 0) : [...byType.values()].reduce((a, b) => a + b, 0);
    }
    return out;
  };
  const rows = rowsRes.rows as unknown as ActivityRow[];
  return {
    bounds,
    counts: tally(countsRes),
    prevCounts: prevRes ? tally(prevRes) : null,
    series: (seriesRes.rows as { bucket: string; count: number }[]).map(r => ({ bucket: r.bucket, count: Number(r.count) })),
    hours: hoursRes
      ? (hoursRes.rows as { hour: number; count: number; now_h: number }[]).map(r => ({
          hour: Number(r.hour), count: Number(r.hour) > Number(r.now_h) ? null : Number(r.count),
        }))
      : null,
    events: toEvents(rows),
    hasMore: rows.length > 0 && Number(rows[0].total_rows) > page * pageSize,
  };
}

/** Raw events for the CSV export (newest first, capped). */
export async function getActivityExport(range: AdminRange, filterKey: string, cap = 10000) {
  const { start, end } = await getRangeBounds(range);
  const filter = ACTIVITY_FILTERS.find(f => f.key === filterKey) ?? ACTIVITY_FILTERS[0];
  const res = await db.execute(sql`
    SELECT to_char(ev.at AT TIME ZONE 'UTC' AT TIME ZONE 'America/New_York', 'YYYY-MM-DD HH24:MI:SS') AS time_eastern,
           ev.type, au.username AS actor, tu.username AS target, p.name AS park, cb.name AS badge, ev.post_id, ev.detail
    FROM (${EVENTS}) ev
    LEFT JOIN user_profiles au ON au.clerk_user_id = ev.actor_id
    LEFT JOIN user_profiles tu ON tu.clerk_user_id = ev.target_id
    LEFT JOIN parks p ON p.park_code = ev.park_code
    LEFT JOIN custom_badges cb ON cb.badge_id = ev.badge_id
    WHERE ${etDay('ev.at')} BETWEEN ${start}::date AND ${end}::date AND ${typeFilter(filter.types)}
    ORDER BY ev.at DESC
    LIMIT ${cap}
  `);
  return res.rows as Record<string, unknown>[];
}

/** One person's events, as the actor or on the receiving end, newest first. */
export async function getPersonActivity(userId: string, limit = 80): Promise<ActivityEvent[]> {
  const res = await db.execute(sql`
    SELECT ev.type,
           to_char(ev.at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at,
           to_char(${etDay('ev.at')}, 'YYYY-MM-DD') AS day,
           au.username AS actor, tu.username AS target, p.name AS park, ev.park_code,
           cb.name AS badge, ev.post_id, ev.detail,
           (ev.type IN ('like', 'comment', 'friend_request', 'friends') AND EXISTS (
             SELECT 1 FROM notifications n
             WHERE n.actor_id = ev.actor_id AND n.recipient_id = ev.target_id
               AND n.created_at BETWEEN ev.at - INTERVAL '2 minutes' AND ev.at + INTERVAL '2 minutes'
           )) AS notified
    FROM (${EVENTS}) ev
    LEFT JOIN user_profiles au ON au.clerk_user_id = ev.actor_id
    LEFT JOIN user_profiles tu ON tu.clerk_user_id = ev.target_id
    LEFT JOIN parks p ON p.park_code = ev.park_code
    LEFT JOIN custom_badges cb ON cb.badge_id = ev.badge_id
    WHERE ev.type <> 'broadcast' AND (ev.actor_id = ${userId} OR ev.target_id = ${userId})
    ORDER BY ev.at DESC
    LIMIT ${limit}
  `);
  return (res.rows as unknown as ActivityEvent[]).map(r => ({ ...r, post_id: r.post_id == null ? null : Number(r.post_id), notified: !!r.notified }));
}
