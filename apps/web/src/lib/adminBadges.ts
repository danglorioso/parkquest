import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';
import type { BadgeColorFamily, BadgeColors, BadgeCondition, BadgeLevel } from '@parkquest/types';

// The v2.1 redesign's admin Badges page (session 43): every badge with how
// many people earned it, all time and in the range.

export interface AdminBadge {
  id: number;
  badge_id: string;
  name: string;
  description: string;
  emoji: string;
  tier: string;
  colors: BadgeColors | null;
  conditions: BadgeCondition[];
  level: BadgeLevel | null;
  color_family: BadgeColorFamily | null;
  icon: string | null;
  enabled: boolean;
  /** ISO time it goes live, or null if it's live (see custom_badges.release_at). */
  release_at: string | null;
  earned: number;
  earned_in_range: number;
}

export interface AdminBadges {
  bounds: RangeBounds;
  badges: AdminBadge[];
  members: number;
  membersWithBadge: number;
  earned: { cur: number; prev: number | null };
  parks: { park_code: string; name: string }[];
  /** Every collection, for the Complete a collection rule. */
  collections: { slug: string; name: string }[];
}

export async function getAdminBadges(range: AdminRange): Promise<AdminBadges> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = sql`${etDay('earned_at')} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = prevStart ? sql`${etDay('earned_at')} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`;
  const [rowsRes, totalsRes, parksRes, collectionsRes] = await Promise.all([
    db.execute(sql`
      SELECT cb.id, cb.badge_id, cb.name, cb.description, cb.emoji, cb.tier, cb.colors, cb.conditions,
             cb.level, cb.color_family, cb.icon, cb.enabled,
             to_char(cb.release_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS release_at,
             COUNT(ub.id)::int AS earned,
             COUNT(ub.id) FILTER (WHERE ${inCur})::int AS earned_in_range
      FROM custom_badges cb LEFT JOIN user_badges ub ON ub.badge_id = cb.badge_id
      GROUP BY cb.id
      ORDER BY COUNT(ub.id) DESC, cb.name
    `),
    db.execute(sql`
      SELECT (SELECT COUNT(*)::int FROM user_profiles) AS members,
             (SELECT COUNT(DISTINCT clerk_user_id)::int FROM user_badges) AS with_badge,
             (SELECT COUNT(*)::int FROM user_badges WHERE ${inCur}) AS cur,
             (SELECT COUNT(*)::int FROM user_badges WHERE ${inPrev}) AS prev
    `),
    db.execute(sql`SELECT park_code, name FROM parks ORDER BY name`),
    db.execute(sql`SELECT slug, name FROM collections ORDER BY sort_order, name`),
  ]);
  const t = totalsRes.rows[0] as Record<string, number>;
  return {
    bounds,
    badges: (rowsRes.rows as unknown as AdminBadge[]).map(b => ({
      ...b, id: Number(b.id), earned: Number(b.earned), earned_in_range: Number(b.earned_in_range),
      level: b.level == null ? null : (Number(b.level) as BadgeLevel),
    })),
    members: Number(t.members),
    membersWithBadge: Number(t.with_badge),
    earned: { cur: Number(t.cur), prev: prevStart ? Number(t.prev) : null },
    parks: parksRes.rows as { park_code: string; name: string }[],
    collections: collectionsRes.rows as { slug: string; name: string }[],
  };
}
