import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { sql } from 'drizzle-orm';
import type { RankMetric, StatRank, StatsRanks } from '@parkquest/types';
import { db } from '@/lib/db';

// GET /api/stats/ranks — how the signed-in user ranks among explorers, for
// Your stats (v2.1 redesign). Only people with at least one logged visit are
// ranked. The response never says how many people that is: places only for
// the top three, a "top N%" band after that, and nothing below the top half.

const METRICS: RankMetric[] = ['parks', 'areas', 'states', 'visits', 'days', 'badges'];
// Fewer explorers than this and a rank means nothing (and gives too much away).
const MIN_EXPLORERS = 5;
const BANDS = [5, 10, 25, 50];
// A rarest stamp only counts as rare when this few explorers have it.
const RARE_MAX = 5;

type Totals = Record<RankMetric, number> & { clerk_user_id: string };

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [totals, firsts, rarest] = await Promise.all([
      // Everyone's counts. Days: each trip's length, a day at least and a
      // year at most, so one bad end date can't dominate.
      db.execute(sql`
        WITH v AS (
          SELECT v.clerk_user_id, v.park_code, v.visited_date, v.end_date, p.is_national_park, p.states
          FROM visits v JOIN parks p ON p.park_code = v.park_code
          WHERE v.visited_date IS NOT NULL AND v.is_bucket_list = false
        ),
        per AS (
          SELECT clerk_user_id,
            COUNT(DISTINCT park_code) FILTER (WHERE is_national_park) AS parks,
            COUNT(DISTINCT park_code) AS areas,
            COUNT(*) AS visits,
            SUM(LEAST(365, GREATEST(1, (COALESCE(end_date, visited_date)::date - visited_date::date) + 1))) AS days
          FROM v GROUP BY clerk_user_id
        ),
        st AS (
          SELECT x.clerk_user_id, COUNT(DISTINCT trim(s)) AS states
          FROM (SELECT DISTINCT clerk_user_id, park_code, states FROM v) x,
            unnest(string_to_array(x.states, ',')) AS s
          WHERE trim(s) <> ''
          GROUP BY x.clerk_user_id
        ),
        b AS (SELECT clerk_user_id, COUNT(*) AS badges FROM user_badges GROUP BY clerk_user_id)
        SELECT per.clerk_user_id, per.parks::int, per.areas::int, per.visits::int, per.days::int,
          COALESCE(st.states, 0)::int AS states, COALESCE(b.badges, 0)::int AS badges
        FROM per
        LEFT JOIN st ON st.clerk_user_id = per.clerk_user_id
        LEFT JOIN b ON b.clerk_user_id = per.clerk_user_id
      `),
      // Parks this user logged before anyone else on ParkQuest.
      db.execute(sql`
        SELECT f.park_code, p.name
        FROM (
          SELECT DISTINCT ON (park_code) park_code, clerk_user_id
          FROM visits
          WHERE visited_date IS NOT NULL AND is_bucket_list = false
          ORDER BY park_code, created_at, id
        ) f
        JOIN parks p ON p.park_code = f.park_code
        WHERE f.clerk_user_id = ${userId}
        ORDER BY p.is_national_park DESC, p.name
      `),
      // This user's stamp the fewest explorers share.
      db.execute(sql`
        SELECT p.park_code, p.name, COUNT(DISTINCT v.clerk_user_id)::int AS explorers
        FROM visits v JOIN parks p ON p.park_code = v.park_code
        WHERE v.visited_date IS NOT NULL AND v.is_bucket_list = false
          AND v.park_code IN (
            SELECT park_code FROM visits
            WHERE clerk_user_id = ${userId} AND visited_date IS NOT NULL AND is_bucket_list = false
          )
        GROUP BY p.park_code, p.name, p.is_national_park
        ORDER BY explorers, p.is_national_park DESC, p.name
        LIMIT 1
      `),
    ]);

    const rows = totals.rows as unknown as Totals[];
    const me = rows.find(r => r.clerk_user_id === userId);
    const ranks: StatRank[] = [];
    if (me && rows.length >= MIN_EXPLORERS) {
      for (const metric of METRICS) {
        const value = me[metric];
        if (!value) continue;
        const above = rows.filter(r => r[metric] > value);
        const place = above.length + 1;
        const pct = (place / rows.length) * 100;
        const nextUp = above.length ? Math.min(...above.map(r => r[metric])) : null;
        ranks.push({
          metric,
          value,
          place: place <= 3 ? place : null,
          topPercent: place <= 3 ? null : BANDS.find(b => pct <= b) ?? null,
          tied: rows.filter(r => r[metric] === value).length > 1,
          toNext: nextUp === null ? null : nextUp - value,
        });
      }
    }

    const firstRows = firsts.rows as unknown as { park_code: string; name: string }[];
    const rare = (rarest.rows as unknown as { park_code: string; name: string; explorers: number }[])[0];

    const body: StatsRanks = {
      ranks,
      firsts: firstRows.slice(0, 3),
      firstsCount: firstRows.length,
      rarest: rare && rare.explorers <= RARE_MAX ? rare : null,
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error('Error ranking stats:', error);
    return NextResponse.json({ error: 'Failed to rank stats' }, { status: 500 });
  }
}
