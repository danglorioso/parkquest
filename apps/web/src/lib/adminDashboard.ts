import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ACTIVE_EVENTS } from '@/lib/activeEvents';
import { DASHBOARD_RANGES, type DashboardRange } from '@/lib/adminRange';
import { getNeonUsage } from '@/lib/neonUsage';
import { INSTALL_LINKS } from '@/lib/installLinks';
import { signInsFor, type SignIn } from '@/lib/clerkSignIn';
import { getSignupStepStats } from '@/lib/signupSteps';
import type { SignupPlatform, SignupStepStats } from '@parkquest/types';

export { parseAdminRange, parseDashboardRange, type AdminRange, type DashboardRange } from '@/lib/adminRange';

// The v2.1 redesign's admin dashboard (session 41). One range (7 days, 30 days,
// 90 days or all time) drives every number on the page, and each number is
// compared with the period of the same length just before it. All days are
// Eastern; timestamps are stored naive-UTC, hence the double AT TIME ZONE.
// Every series is zero-filled in SQL (generate_series) so the client never
// builds its own day keys.

const ET = 'America/New_York';
export const etDay = (col: string) => sql.raw(`(${col} AT TIME ZONE 'UTC' AT TIME ZONE '${ET}')::date`);

/** Today's date in Eastern time, as YYYY-MM-DD. */
function etToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ET, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Adds whole days to a YYYY-MM-DD date (pure calendar math, no time zone). */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export type Metric = 'signups' | 'active' | 'visits' | 'posts' | 'likes' | 'comments' | 'friendships' | 'badges';

export interface Period { cur: number; prev: number | null }

export interface SeriesPoint {
  bucket: string;
  signups: number; active: number; visits: number; posts: number;
  likes: number; comments: number; friendships: number; badges: number;
  /** Null on a day Apple hasn't published yet: draw a gap, not a zero. */
  downloads: number | null;
}

export interface GrowthPoint {
  bucket: string;
  /** Accounts that exist now and were made by the end of the bucket. Deleted accounts aren't in it, even for days they were here. */
  members: number;
  /** People who did something or joined, so the new members are always part of it. */
  active: number;
  signups: number;
  /** Active members a day over the 7 days ending here, or a week over 4 weeks. Counts buckets before the range, so the first one is a full average too. Null for the last bucket, which isn't over yet. */
  activeAvg: number | null;
}

export type CheckStatus = 'ok' | 'warn' | 'bad';
export interface AttentionCheck { id: string; status: CheckStatus; label: string; detail?: string; href?: string }

export interface InstallLinkRow {
  /** parkquest.me/<word>, or null for an App Store campaign that isn't one of our links. */
  word: string | null;
  where: string;
  campaign: string;
  taps: { ios: number; android: number; other: number };
  /** First-time App Store downloads through this campaign. Apple reports them about 2 days late. */
  downloads: number;
}

/** Today so far (Eastern, from midnight), shown when the dashboard's range is Today. */
export interface TodayStats {
  /** YYYY-MM-DD, Eastern. */
  day: string;
  /** cur: today so far. prev: yesterday up to this time of day, so a morning isn't held against a whole day. */
  counts: Record<Metric, Period>;
  /** Today's new members, newest first. */
  joined: {
    clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null; at: string;
    /** Null when not recorded yet (it's set on their first visit). */
    signup_platform: SignupPlatform | null;
    /** Null when Clerk didn't answer. */
    sign_in: SignIn | null;
  }[];
}

export interface AdminDashboard {
  range: DashboardRange;
  rangeLabel: string;
  /** "prior 30 days"; null for all time (nothing to compare with). */
  priorLabel: string | null;
  start: string;
  end: string;
  unit: 'day' | 'week';
  members: { total: number; added: Period };
  periods: Record<Metric, Period>;
  series: SeriesPoint[];
  activeNow: { m15: number; today: number; d7: number; stickiness: number | null };
  appStore: {
    downloads: Period; impressions: Period; pageViews: Period;
    /** Downloads ÷ unique impressions, in percent. */
    conversion: { cur: number | null; prev: number | null };
    hasAnalytics: boolean;
    devices: { device: string; downloads: number }[];
  };
  funnel: { impressions: number; downloads: number; accounts: number; firstVisit: number; week2: number; week2Eligible: number };
  /** Which screen people leave sign-up on, for the app and the website. Empty until someone starts one. */
  signupSteps: SignupStepStats[];
  reports: { open: number; added: Period; oldestOpenDays: number | null };
  attention: AttentionCheck[];
  heatmap: { dow: number; hour: number; count: number }[];
  calendar: { day: string; count: number }[];
  topParks: { park_code: string; name: string; designation: string | null; states: string; image_url: string | null; visits: number; rating: number | null; ratings: number }[];
  latest: LatestEvent[];
  installLinks: InstallLinkRow[];
  /** Only for the Today range. The app's dashboard shows all of it; the web's uses the counts. */
  today: TodayStats | null;
  /** The members chart: each bucket of the range, or the last 7 days for Today. */
  growth: GrowthPoint[];
  /** Only for the Today range: active members on each of the last 7 days, since one day makes a one-bar chart. */
  activeWeek: { bucket: string; active: number }[] | null;
  /** Only for the Today range: Apple's latest complete day (it runs about 2 days behind), against the day before. */
  appStoreLatest: { day: string; downloads: Period; conversion: { cur: number | null; prev: number | null } } | null;
}

export interface LatestEvent {
  type: 'joined' | 'visit' | 'bucket' | 'post' | 'comment' | 'friends' | 'badge' | 'report';
  at: string;
  actor: string | null;
  target: string | null;
  park: string | null;
  park_code: string | null;
  badge: string | null;
  detail: string | null;
}

const num = (v: unknown) => (v == null ? 0 : Number(v));
const numOrNull = (v: unknown) => (v == null ? null : Number(v));

export interface RangeBounds {
  range: DashboardRange;
  label: string;
  /** "prior 30 days"; null for all time and for today (its own panel compares with yesterday by now). */
  priorLabel: string | null;
  /** The range as a phrase after a verb: "today", "in 30 days", "in all time". */
  during: string;
  start: string;
  end: string;
  prevStart: string | null;
  prevEnd: string | null;
  /** Earliest day either period can touch. */
  since: string;
  unit: 'day' | 'week';
}

/** The range's Eastern days, the period before it, and the chart bucket size. */
export async function getRangeBounds(range: DashboardRange): Promise<RangeBounds> {
  const def = DASHBOARD_RANGES.find(r => r.key === range)!;
  const end = etToday();
  let start: string;
  if (def.days) {
    start = addDays(end, -(def.days - 1));
  } else {
    const first = await db.execute(sql`SELECT to_char(MIN(${etDay('created_at')}), 'YYYY-MM-DD') AS d FROM user_profiles`);
    start = ((first.rows[0] as { d: string | null })?.d) ?? end;
  }
  // Today has no prior period: a full yesterday against a morning misleads.
  const hasPrev = def.days != null && range !== 'today';
  const prevEnd = hasPrev ? addDays(start, -1) : null;
  const prevStart = hasPrev ? addDays(start, -def.days!) : null;
  const spanDays = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return {
    range, label: def.label, priorLabel: hasPrev ? `prior ${def.label}` : null,
    during: range === 'today' ? 'today' : `in ${def.label.toLowerCase()}`,
    start, end, prevStart, prevEnd, since: prevStart ?? start,
    unit: spanDays > 120 ? 'week' : 'day',
  };
}

export async function getAdminDashboard(range: DashboardRange): Promise<AdminDashboard> {
  const def = DASHBOARD_RANGES.find(r => r.key === range)!;
  const { start, end, prevStart, prevEnd, since, unit, priorLabel } = await getRangeBounds(range);
  const isToday = range === 'today';
  const none = Promise.resolve({ rows: [] as Record<string, unknown>[] });

  const inCur = (col: string) => sql`${etDay(col)} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = (col: string) => prevStart
    ? sql`${etDay(col)} BETWEEN ${prevStart}::date AND ${prevEnd}::date`
    : sql`false`;
  const sinceTs = sql`(${since}::date - 1)::timestamp`;

  // One tagged stream of everything the tiles count.
  const eventsSince = (from: ReturnType<typeof sql>) => sql`
    SELECT 'signups' AS m, clerk_user_id AS u, created_at AS t FROM user_profiles WHERE created_at >= ${from}
    UNION ALL SELECT 'visits', clerk_user_id, created_at FROM visits WHERE created_at >= ${from} AND is_bucket_list = false AND visited_date IS NOT NULL
    UNION ALL SELECT 'posts', clerk_user_id, created_at FROM posts WHERE created_at >= ${from}
    UNION ALL SELECT 'likes', user_id, created_at FROM likes WHERE created_at >= ${from}
    UNION ALL SELECT 'comments', user_id, created_at FROM comments WHERE created_at >= ${from}
    UNION ALL SELECT 'friendships', requester_id, updated_at FROM friendships WHERE status = 'accepted' AND updated_at >= ${from}
    UNION ALL SELECT 'badges', clerk_user_id, earned_at FROM user_badges WHERE earned_at >= ${from}
    UNION ALL SELECT 'active', user_id, created_at FROM (${ACTIVE_EVENTS}) a WHERE created_at >= ${from}
  `;
  const events = eventsSince(sinceTs);

  const bucketStep = sql.raw(unit === 'week' ? `'1 week'` : `'1 day'`);
  const bucketOf = (expr: ReturnType<typeof sql>) =>
    unit === 'week' ? sql`date_trunc('week', ${expr})::date` : sql`${expr}`;
  // The members chart shows the last 7 days for Today: one day alone would be a single bar.
  const growthStart = isToday ? sql`(${end}::date - 6)` : bucketOf(sql`${start}::date`);

  const [
    periodsRes, seriesRes, membersRes, nowRes, appRes, devicesRes,
    funnelRes, reportsRes, lagRes, heatRes, calRes, parksRes, latestRes, neon, installRes,
    todayRes, joinedRes, weekRes, appLatestRes, growthRes, signupSteps,
  ] = await Promise.all([
    db.execute(sql`
      WITH ev AS (${events}), d AS (SELECT m, u, ${etDay('t')} AS day FROM ev)
      SELECT m,
        COUNT(*) FILTER (WHERE day BETWEEN ${start}::date AND ${end}::date)::int AS cur,
        COUNT(*) FILTER (WHERE ${prevStart ? sql`day BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS prev,
        COUNT(DISTINCT u) FILTER (WHERE day BETWEEN ${start}::date AND ${end}::date)::int AS cur_users,
        COUNT(DISTINCT u) FILTER (WHERE ${prevStart ? sql`day BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS prev_users
      FROM d GROUP BY m
    `),
    db.execute(sql`
      WITH buckets AS (
        SELECT generate_series(${bucketOf(sql`${start}::date`)}, ${end}::date, INTERVAL ${bucketStep})::date AS b
      ),
      ev AS (${events}),
      d AS (SELECT m, u, ${bucketOf(etDay('t'))} AS b FROM ev WHERE ${etDay('t')} BETWEEN ${start}::date AND ${end}::date),
      app AS (
        SELECT ${bucketOf(sql`report_date`)} AS b,
               SUM(COALESCE(first_time_downloads, units))::int AS downloads
        FROM app_store_daily_stats
        WHERE report_date BETWEEN ${start}::date AND ${end}::date
        GROUP BY 1
      )
      SELECT to_char(bk.b, 'YYYY-MM-DD') AS bucket,
        COUNT(*) FILTER (WHERE d.m = 'signups')::int AS signups,
        COUNT(DISTINCT d.u) FILTER (WHERE d.m = 'active')::int AS active,
        COUNT(*) FILTER (WHERE d.m = 'visits')::int AS visits,
        COUNT(*) FILTER (WHERE d.m = 'posts')::int AS posts,
        COUNT(*) FILTER (WHERE d.m = 'likes')::int AS likes,
        COUNT(*) FILTER (WHERE d.m = 'comments')::int AS comments,
        COUNT(*) FILTER (WHERE d.m = 'friendships')::int AS friendships,
        COUNT(*) FILTER (WHERE d.m = 'badges')::int AS badges,
        MAX(app.downloads) AS downloads
      FROM buckets bk
      LEFT JOIN d ON d.b = bk.b
      LEFT JOIN app ON app.b = bk.b
      GROUP BY bk.b ORDER BY bk.b
    `),
    db.execute(sql`SELECT COUNT(*)::int AS total FROM user_profiles`),
    db.execute(sql`
      SELECT
        COUNT(DISTINCT user_id) FILTER (WHERE created_at > NOW() - INTERVAL '15 minutes')::int AS m15,
        COUNT(DISTINCT user_id) FILTER (WHERE ${etDay('created_at')} = ${end}::date)::int AS today,
        COUNT(DISTINCT user_id) FILTER (WHERE ${etDay('created_at')} > ${end}::date - 7)::int AS d7
      FROM (${ACTIVE_EVENTS}) e
      WHERE created_at > NOW() - INTERVAL '8 days'
    `),
    db.execute(sql`
      SELECT
        SUM(COALESCE(first_time_downloads, units)) FILTER (WHERE report_date BETWEEN ${start}::date AND ${end}::date)::int AS dl_cur,
        SUM(COALESCE(first_time_downloads, units)) FILTER (WHERE ${prevStart ? sql`report_date BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS dl_prev,
        SUM(impressions) FILTER (WHERE report_date BETWEEN ${start}::date AND ${end}::date)::int AS imp_cur,
        SUM(impressions) FILTER (WHERE ${prevStart ? sql`report_date BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS imp_prev,
        SUM(product_page_views) FILTER (WHERE report_date BETWEEN ${start}::date AND ${end}::date)::int AS pv_cur,
        SUM(product_page_views) FILTER (WHERE ${prevStart ? sql`report_date BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS pv_prev,
        SUM(impressions_unique) FILTER (WHERE report_date BETWEEN ${start}::date AND ${end}::date)::int AS uimp_cur,
        SUM(impressions_unique) FILTER (WHERE ${prevStart ? sql`report_date BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS uimp_prev,
        SUM(COALESCE(first_time_downloads, 0) + COALESCE(redownloads, 0)) FILTER (WHERE impressions_unique IS NOT NULL AND report_date BETWEEN ${start}::date AND ${end}::date)::int AS conv_dl_cur,
        SUM(COALESCE(first_time_downloads, 0) + COALESCE(redownloads, 0)) FILTER (WHERE impressions_unique IS NOT NULL AND ${prevStart ? sql`report_date BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`})::int AS conv_dl_prev,
        COUNT(*) FILTER (WHERE impressions IS NOT NULL)::int AS analytics_rows
      FROM app_store_daily_stats
      WHERE report_date >= ${since}::date
    `),
    db.execute(sql`
      SELECT device, SUM(first_time_downloads + redownloads)::int AS downloads
      FROM app_store_device_downloads
      WHERE report_date BETWEEN ${start}::date AND ${end}::date
      GROUP BY device
      HAVING SUM(first_time_downloads + redownloads) > 0
      ORDER BY downloads DESC
    `),
    // Accounts made in the range → logged a first visit → came back in their
    // second week (days 7–13). Week 2 only counts accounts at least two weeks old.
    db.execute(sql`
      WITH acc AS (
        SELECT clerk_user_id AS u, created_at AS c FROM user_profiles WHERE ${inCur('created_at')}
      ),
      fv AS (
        SELECT a.u, a.c FROM acc a
        WHERE EXISTS (SELECT 1 FROM visits v WHERE v.clerk_user_id = a.u AND v.is_bucket_list = false AND v.visited_date IS NOT NULL)
      ),
      eligible AS (SELECT * FROM fv WHERE c <= NOW() - INTERVAL '14 days')
      SELECT
        (SELECT COUNT(*) FROM acc)::int AS accounts,
        (SELECT COUNT(*) FROM fv)::int AS first_visit,
        (SELECT COUNT(*) FROM eligible)::int AS week2_eligible,
        (SELECT COUNT(*) FROM eligible el WHERE EXISTS (
          SELECT 1 FROM (${ACTIVE_EVENTS}) e
          WHERE e.user_id = el.u AND e.created_at >= el.c + INTERVAL '7 days' AND e.created_at < el.c + INTERVAL '14 days'
        ))::int AS week2
    `),
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'open')::int AS open,
        COUNT(*) FILTER (WHERE ${inCur('created_at')})::int AS cur,
        COUNT(*) FILTER (WHERE ${inPrev('created_at')})::int AS prev,
        EXTRACT(DAY FROM NOW() - MIN(created_at) FILTER (WHERE status = 'open'))::int AS oldest_open_days
      FROM reports
    `),
    db.execute(sql`
      SELECT
        (SELECT to_char(MAX(report_date), 'YYYY-MM-DD') FROM app_store_daily_stats) AS app_latest,
        (SELECT to_char(MAX(report_date), 'YYYY-MM-DD') FROM app_store_daily_stats WHERE impressions IS NOT NULL) AS analytics_latest,
        (SELECT COALESCE(SUM(units), 0)::int FROM app_store_daily_stats WHERE report_date > CURRENT_DATE - 14) AS units_14d,
        (SELECT COALESCE(SUM(product_page_views), 0)::int FROM app_store_daily_stats WHERE report_date > CURRENT_DATE - 14) AS page_views_14d,
        (SELECT EXTRACT(EPOCH FROM NOW() - MAX(created_at))::int / 3600 FROM (${ACTIVE_EVENTS}) e) AS hours_since_activity
    `),
    db.execute(sql`
      SELECT EXTRACT(ISODOW FROM lt)::int AS dow, EXTRACT(HOUR FROM lt)::int AS hour, COUNT(*)::int AS count
      FROM (
        SELECT created_at AT TIME ZONE 'UTC' AT TIME ZONE ${ET} AS lt
        FROM (${ACTIVE_EVENTS}) e WHERE created_at >= ${sinceTs}
      ) t
      WHERE lt::date BETWEEN ${start}::date AND ${end}::date
      GROUP BY 1, 2
    `),
    // The 12-month calendar: one row per day, the active members that day.
    db.execute(sql`
      WITH days AS (
        SELECT generate_series(date_trunc('month', ${end}::date) - INTERVAL '11 months', ${end}::date, INTERVAL '1 day')::date AS day
      ),
      per AS (
        SELECT ${etDay('created_at')} AS day, COUNT(DISTINCT user_id)::int AS count
        FROM (${ACTIVE_EVENTS}) e
        WHERE created_at > NOW() - INTERVAL '13 months'
        GROUP BY 1
      )
      SELECT to_char(days.day, 'YYYY-MM-DD') AS day, COALESCE(per.count, 0)::int AS count
      FROM days LEFT JOIN per ON per.day = days.day
      ORDER BY days.day
    `),
    db.execute(sql`
      SELECT p.park_code, p.name, p.designation, p.states, p.image_url,
             COUNT(*)::int AS visits,
             ROUND(AVG(v.rating)::numeric, 1)::float AS rating,
             COUNT(v.rating)::int AS ratings
      FROM visits v JOIN parks p ON p.park_code = v.park_code
      WHERE v.is_bucket_list = false AND v.visited_date IS NOT NULL AND ${inCur('v.created_at')}
      GROUP BY p.park_code, p.name, p.designation, p.states, p.image_url
      ORDER BY visits DESC, p.name
      LIMIT 6
    `),
    db.execute(sql`
      WITH ev AS (
        (SELECT 'joined' AS type, created_at AS at, clerk_user_id AS actor_id, NULL::varchar AS target_id, NULL::varchar AS park_code, NULL::varchar AS badge_id, NULL::text AS detail
         FROM user_profiles ORDER BY created_at DESC LIMIT 10)
        UNION ALL
        (SELECT CASE WHEN is_bucket_list THEN 'bucket' ELSE 'visit' END, created_at, clerk_user_id, NULL, park_code, NULL, NULL
         FROM visits ORDER BY created_at DESC LIMIT 10)
        UNION ALL
        (SELECT 'post', created_at, clerk_user_id, NULL, park_code, NULL, LEFT(caption, 80)
         FROM posts WHERE badge_id IS NULL ORDER BY created_at DESC LIMIT 10)
        UNION ALL
        (SELECT 'comment', c.created_at, c.user_id, po.clerk_user_id, po.park_code, NULL, LEFT(c.content, 80)
         FROM comments c JOIN posts po ON po.id = c.post_id ORDER BY c.created_at DESC LIMIT 10)
        UNION ALL
        -- The recipient is the one who accepted, as in lib/adminActivity.ts.
        (SELECT 'friends', updated_at, recipient_id, requester_id, NULL, NULL, NULL
         FROM friendships WHERE status = 'accepted' ORDER BY updated_at DESC LIMIT 10)
        UNION ALL
        (SELECT 'badge', earned_at, clerk_user_id, NULL, NULL, badge_id, NULL
         FROM user_badges ORDER BY earned_at DESC LIMIT 10)
        UNION ALL
        (SELECT 'report', created_at, reporter_id, NULL, NULL, NULL, target_type
         FROM reports ORDER BY created_at DESC LIMIT 10)
      )
      SELECT ev.type, to_char(ev.at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at, au.username AS actor, tu.username AS target,
             p.name AS park, ev.park_code, cb.name AS badge, ev.detail
      FROM ev
      LEFT JOIN user_profiles au ON au.clerk_user_id = ev.actor_id
      LEFT JOIN user_profiles tu ON tu.clerk_user_id = ev.target_id
      LEFT JOIN parks p ON p.park_code = ev.park_code
      LEFT JOIN custom_badges cb ON cb.badge_id = ev.badge_id
      ORDER BY ev.at DESC
      LIMIT 40
    `),
    getNeonUsage(),
    // Install links (lib/installLinks.ts): taps we counted, beside Apple's
    // first-time downloads for the same campaign, in the range.
    db.execute(sql`
      WITH taps AS (
        SELECT campaign,
               SUM(clicks) FILTER (WHERE device = 'ios')::int AS ios,
               SUM(clicks) FILTER (WHERE device = 'android')::int AS android,
               SUM(clicks) FILTER (WHERE device = 'other')::int AS other
        FROM install_link_clicks
        WHERE day BETWEEN ${start}::date AND ${end}::date
        GROUP BY campaign
      ), installs AS (
        SELECT campaign, SUM(first_time_downloads)::int AS downloads
        FROM app_store_campaign_downloads
        WHERE report_date BETWEEN ${start}::date AND ${end}::date
        GROUP BY campaign
      )
      SELECT COALESCE(t.campaign, i.campaign) AS campaign,
             COALESCE(t.ios, 0) AS ios, COALESCE(t.android, 0) AS android, COALESCE(t.other, 0) AS other,
             COALESCE(i.downloads, 0) AS downloads
      FROM taps t FULL JOIN installs i ON i.campaign = t.campaign
    `).catch(() => ({ rows: [] })),
    // Today so far, and yesterday up to the same time (timestamps are naive UTC).
    !isToday ? none : db.execute(sql`
      WITH ev AS (${eventsSince(sql`(NOW() AT TIME ZONE 'UTC') - INTERVAL '3 days'`)}),
      d AS (SELECT m, u, t, ${etDay('t')} AS day FROM ev)
      SELECT m,
        COUNT(*) FILTER (WHERE day = ${end}::date)::int AS cur,
        COUNT(*) FILTER (WHERE day = ${end}::date - 1 AND t <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day')::int AS prev,
        COUNT(DISTINCT u) FILTER (WHERE day = ${end}::date)::int AS cur_users,
        COUNT(DISTINCT u) FILTER (WHERE day = ${end}::date - 1 AND t <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day')::int AS prev_users
      FROM d GROUP BY m
    `),
    !isToday ? none : db.execute(sql`
      SELECT clerk_user_id, username, display_name, avatar_url, signup_platform, to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at
      FROM user_profiles
      WHERE created_at > (NOW() AT TIME ZONE 'UTC') - INTERVAL '2 days' AND ${etDay('created_at')} = ${end}::date
      ORDER BY created_at DESC
      LIMIT 20
    `),
    !isToday ? none : db.execute(sql`
      SELECT to_char(g.b, 'YYYY-MM-DD') AS bucket, COUNT(DISTINCT e.user_id)::int AS active
      FROM generate_series(${end}::date - 6, ${end}::date, INTERVAL '1 day') AS g(b)
      LEFT JOIN (
        SELECT user_id, ${etDay('created_at')} AS day FROM (${ACTIVE_EVENTS}) a WHERE created_at > NOW() - INTERVAL '8 days'
      ) e ON e.day = g.b::date
      GROUP BY g.b ORDER BY g.b
    `),
    // Newest first: Apple's latest complete day, then the one before it.
    !isToday ? none : db.execute(sql`
      WITH latest AS (SELECT MAX(report_date) AS day FROM app_store_daily_stats WHERE report_date <= ${end}::date - 2)
      SELECT to_char(s.report_date, 'YYYY-MM-DD') AS day, COALESCE(s.first_time_downloads, s.units)::int AS downloads,
             s.impressions_unique AS uimp, (COALESCE(s.first_time_downloads, 0) + COALESCE(s.redownloads, 0))::int AS conv_dl
      FROM app_store_daily_stats s, latest
      WHERE s.report_date BETWEEN latest.day - 1 AND latest.day
      ORDER BY s.report_date DESC
    `),
    db.execute(sql`
      WITH joined AS (SELECT ${etDay('created_at')} AS day, COUNT(*)::int AS n FROM user_profiles GROUP BY 1),
      b AS (
        SELECT g::date AS b, (g + INTERVAL ${bucketStep})::date AS until
        FROM generate_series(${growthStart}, ${end}::date, INTERVAL ${bucketStep}) AS g
      ),
      act AS (
        SELECT ${bucketOf(sql`day`)} AS b, COUNT(DISTINCT u)::int AS n
        FROM (
          SELECT user_id AS u, ${etDay('created_at')} AS day FROM (${ACTIVE_EVENTS}) a
          UNION ALL SELECT clerk_user_id, ${etDay('created_at')} FROM user_profiles
        ) e
        WHERE day >= ${growthStart} - ${sql.raw(unit === 'week' ? '21' : '6')}
        GROUP BY 1
      ),
      -- From before the range, but not from before the first member.
      avgs AS (
        SELECT g::date AS b, COALESCE(act.n, 0) AS active,
          AVG(COALESCE(act.n, 0)) OVER (ORDER BY g ROWS ${sql.raw(unit === 'week' ? '3' : '6')} PRECEDING)::float AS active_avg
        FROM generate_series(
          GREATEST(${growthStart} - ${sql.raw(unit === 'week' ? '21' : '6')}, (SELECT ${bucketOf(sql`MIN(day)`)} FROM joined)),
          ${end}::date, INTERVAL ${bucketStep}
        ) AS g LEFT JOIN act ON act.b = g::date
      )
      SELECT to_char(b.b, 'YYYY-MM-DD') AS bucket,
        COALESCE(SUM(j.n), 0)::int AS members,
        COALESCE(SUM(j.n) FILTER (WHERE j.day >= b.b), 0)::int AS signups,
        COALESCE(MAX(v.active), 0)::int AS active,
        CASE WHEN b.until <= ${end}::date THEN MAX(v.active_avg) END AS active_avg
      FROM b LEFT JOIN joined j ON j.day < b.until LEFT JOIN avgs v ON v.b = b.b
      GROUP BY b.b, b.until ORDER BY b.b
    `),
    // Never takes the rest of the dashboard down with it.
    getSignupStepStats(inCur('started_at')).catch(error => {
      console.error('Error loading sign-up steps:', error);
      return [] as SignupStepStats[];
    }),
  ]);

  // ── Tiles ──
  type PeriodRow = { m: Metric; cur: number; prev: number; cur_users: number; prev_users: number };
  const toPeriods = (rows: PeriodRow[], hasPrev: boolean) => {
    const out = {} as Record<Metric, Period>;
    for (const m of ['signups', 'active', 'visits', 'posts', 'likes', 'comments', 'friendships', 'badges'] as Metric[]) {
      const row = rows.find(r => r.m === m);
      // Active counts people, not events.
      const cur = m === 'active' ? num(row?.cur_users) : num(row?.cur);
      const prev = m === 'active' ? num(row?.prev_users) : num(row?.prev);
      out[m] = { cur, prev: hasPrev ? prev : null };
    }
    return out;
  };
  const periods = toPeriods(periodsRes.rows as PeriodRow[], !!prevStart);
  const joinedRows = joinedRes.rows as Record<string, unknown>[];
  const joinedSignIns = isToday ? await signInsFor(joinedRows.map(r => String(r.clerk_user_id))) : new Map();
  const today: TodayStats | null = !isToday ? null : {
    day: end,
    counts: toPeriods(todayRes.rows as PeriodRow[], true),
    joined: joinedRows.map(r => ({
      clerk_user_id: String(r.clerk_user_id),
      signup_platform: (r.signup_platform as SignupPlatform) ?? null,
      sign_in: joinedSignIns.get(String(r.clerk_user_id)) ?? null,
      username: (r.username as string) ?? null,
      display_name: (r.display_name as string) ?? null,
      avatar_url: (r.avatar_url as string) ?? null,
      at: String(r.at),
    })),
  };

  const series = (seriesRes.rows as Record<string, unknown>[]).map(r => ({
    bucket: String(r.bucket),
    signups: num(r.signups), active: num(r.active), visits: num(r.visits), posts: num(r.posts),
    likes: num(r.likes), comments: num(r.comments), friendships: num(r.friendships), badges: num(r.badges),
    downloads: numOrNull(r.downloads),
  }));

  const now = nowRes.rows[0] as { m15: number; today: number; d7: number };
  // Stickiness: the average day's active members ÷ everyone active in the range.
  const dailyActive = unit === 'day' ? series.map(s => s.active) : [];
  const avgDay = dailyActive.length ? dailyActive.reduce((a, b) => a + b, 0) / dailyActive.length : null;
  const stickiness = avgDay != null && periods.active.cur > 0 ? Math.round((avgDay / periods.active.cur) * 100) : null;

  // ── App Store ──
  const a = appRes.rows[0] as Record<string, unknown>;
  const pct = (dl: unknown, imp: unknown) => (num(imp) > 0 ? Math.round((num(dl) / num(imp)) * 1000) / 10 : null);
  const appStore = {
    downloads: { cur: num(a.dl_cur), prev: prevStart ? num(a.dl_prev) : null },
    impressions: { cur: num(a.imp_cur), prev: prevStart ? num(a.imp_prev) : null },
    pageViews: { cur: num(a.pv_cur), prev: prevStart ? num(a.pv_prev) : null },
    conversion: { cur: pct(a.conv_dl_cur, a.uimp_cur), prev: prevStart ? pct(a.conv_dl_prev, a.uimp_prev) : null },
    hasAnalytics: num(a.analytics_rows) > 0,
    devices: devicesRes.rows as { device: string; downloads: number }[],
  };

  const [lastDay, dayBefore] = appLatestRes.rows as Record<string, unknown>[];
  const appStoreLatest: AdminDashboard['appStoreLatest'] = !lastDay ? null : {
    day: String(lastDay.day),
    downloads: { cur: num(lastDay.downloads), prev: dayBefore ? num(dayBefore.downloads) : null },
    conversion: { cur: pct(lastDay.conv_dl, lastDay.uimp), prev: dayBefore ? pct(dayBefore.conv_dl, dayBefore.uimp) : null },
  };

  const f = funnelRes.rows[0] as { accounts: number; first_visit: number; week2_eligible: number; week2: number };
  const funnel = {
    impressions: appStore.impressions.cur,
    downloads: appStore.downloads.cur,
    accounts: num(f.accounts),
    firstVisit: num(f.first_visit),
    week2: num(f.week2),
    week2Eligible: num(f.week2_eligible),
  };

  const rep = reportsRes.rows[0] as { open: number; cur: number; prev: number; oldest_open_days: number | null };
  const reports = {
    open: num(rep.open),
    added: { cur: num(rep.cur), prev: prevStart ? num(rep.prev) : null },
    oldestOpenDays: numOrNull(rep.oldest_open_days),
  };

  // ── Needs attention: real checks, worst first ──
  const lag = lagRes.rows[0] as { app_latest: string | null; analytics_latest: string | null; units_14d: number; page_views_14d: number; hours_since_activity: number | null };
  const daysBehind = (d: string | null) => (d ? Math.round((Date.parse(end) - Date.parse(d)) / 86_400_000) : null);
  const attention: AttentionCheck[] = [];

  attention.push(reports.open > 0
    ? {
        id: 'reports', status: 'bad', href: '/admin/reports',
        label: `${reports.open} report${reports.open === 1 ? '' : 's'} waiting`,
        detail: reports.oldestOpenDays != null && reports.oldestOpenDays > 0
          ? `Oldest has waited ${reports.oldestOpenDays} day${reports.oldestOpenDays === 1 ? '' : 's'}`
          : 'Came in today',
      }
    : { id: 'reports', status: 'ok', label: 'Report queue is clear', href: '/admin/reports' });

  const salesLag = daysBehind(lag.app_latest);
  attention.push(salesLag == null
    ? { id: 'app-sales', status: 'bad', label: 'No App Store sales data yet', detail: 'The daily App Store import has never stored a day' }
    : salesLag > 3
      ? { id: 'app-sales', status: 'warn', label: `App Store sales are ${salesLag} days behind`, detail: `Latest day stored: ${lag.app_latest}. Apple usually publishes within 2 days.` }
      : { id: 'app-sales', status: 'ok', label: 'App Store sales are up to date', detail: `Latest day: ${lag.app_latest}` });

  const analyticsLag = daysBehind(lag.analytics_latest);
  if (analyticsLag == null) {
    attention.push({ id: 'app-analytics', status: 'warn', label: 'App Store analytics not reporting', detail: 'No impressions or page views stored yet' });
  } else if (num(lag.units_14d) > 0 && num(lag.page_views_14d) === 0) {
    attention.push({ id: 'app-analytics', status: 'warn', label: 'App Store page views reading 0', detail: 'Downloads came in over the last 14 days but page views stayed at 0' });
  } else if (analyticsLag > 4) {
    attention.push({ id: 'app-analytics', status: 'warn', label: `App Store analytics are ${analyticsLag} days behind`, detail: `Latest day stored: ${lag.analytics_latest}` });
  } else {
    attention.push({ id: 'app-analytics', status: 'ok', label: 'App Store analytics are reporting' });
  }

  const quietHours = numOrNull(lag.hours_since_activity);
  attention.push(quietHours != null && quietHours >= 24
    ? { id: 'activity', status: 'warn', label: `Nothing recorded for ${quietHours} hours`, detail: 'No visits, posts, likes or app opens. Check that activity is still being recorded.' }
    : { id: 'activity', status: 'ok', label: 'Activity is being recorded', detail: quietHours != null ? `Last activity ${quietHours < 1 ? 'within the hour' : `${quietHours}h ago`}` : undefined });

  attention.push(neon.ok
    ? { id: 'db-size', status: 'ok', label: 'Database size is reporting' }
    : {
        id: 'db-size', status: 'warn', label: 'Database size not reporting',
        detail: neon.reason === 'no-key'
          ? 'NEON_API_KEY or NEON_PROJECT_ID isn’t set. The meter shows this database’s live size only.'
          : neon.reason === 'zero'
            ? 'Neon answers 0 bytes. The meter shows this database’s live size instead.'
            : 'Neon didn’t answer. The meter shows this database’s live size instead.',
      });


  // Email, sign-in, the API and the rest are App health (lib/appHealth.ts).

  const order: Record<CheckStatus, number> = { bad: 0, warn: 1, ok: 2 };
  attention.sort((x, y) => order[x.status] - order[y.status]);

  return {
    range,
    rangeLabel: def.label,
    priorLabel,
    start,
    end,
    unit,
    members: { total: num((membersRes.rows[0] as { total: number }).total), added: periods.signups },
    periods,
    series,
    activeNow: { m15: num(now.m15), today: num(now.today), d7: num(now.d7), stickiness },
    appStore,
    funnel,
    signupSteps,
    reports,
    attention,
    heatmap: heatRes.rows as { dow: number; hour: number; count: number }[],
    calendar: calRes.rows as { day: string; count: number }[],
    topParks: parksRes.rows as AdminDashboard['topParks'],
    latest: (latestRes.rows as Record<string, unknown>[]).map(r => ({
      type: r.type as LatestEvent['type'],
      at: String(r.at),
      actor: (r.actor as string) ?? null,
      target: (r.target as string) ?? null,
      park: (r.park as string) ?? null,
      park_code: (r.park_code as string) ?? null,
      badge: (r.badge as string) ?? null,
      detail: (r.detail as string) ?? null,
    })),
    installLinks: installLinkRows(installRes.rows as { campaign: string; ios: number; android: number; other: number; downloads: number }[]),
    today,
    growth: (growthRes.rows as Record<string, unknown>[]).map(g => ({
      bucket: String(g.bucket), members: num(g.members), active: num(g.active), signups: num(g.signups), activeAvg: numOrNull(g.active_avg),
    })),
    activeWeek: !isToday ? null : (weekRes.rows as Record<string, unknown>[]).map(w => ({ bucket: String(w.bucket), active: num(w.active) })),
    appStoreLatest,
  };
}

/** Every one of our links, zeros included so a new one shows before its first tap, then any other campaign Apple reports. */
function installLinkRows(rows: { campaign: string; ios: number; android: number; other: number; downloads: number }[]): InstallLinkRow[] {
  const ours = new Set<string>(Object.values(INSTALL_LINKS).map(l => l.campaign));
  const row = (word: string | null, where: string, campaign: string): InstallLinkRow => {
    const r = rows.find(x => x.campaign === campaign);
    return { word, where, campaign, taps: { ios: num(r?.ios), android: num(r?.android), other: num(r?.other) }, downloads: num(r?.downloads) };
  };
  return [
    ...Object.entries(INSTALL_LINKS).map(([word, l]) => row(word, l.where, l.campaign)),
    ...rows.filter(r => !ours.has(r.campaign)).map(r => row(null, 'Other App Store campaign', r.campaign)),
  ];
}
