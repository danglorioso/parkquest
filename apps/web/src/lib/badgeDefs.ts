import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import type { BadgeDef, BadgeTier } from '@parkquest/types';
import { db } from '@/lib/db';
import { customBadges, type CustomBadgeRow } from '@/lib/db/schema';

export function badgeToDef(b: CustomBadgeRow): BadgeDef {
  return {
    id: b.badge_id,
    name: b.name,
    description: b.description,
    emoji: b.emoji,
    tier: b.tier as BadgeTier,
    colors: b.colors ?? null,
    level: b.level,
    color_family: b.color_family,
    icon: b.icon,
  };
}

// Released: no release time, or one that has passed. release_at is stored
// as UTC without a time zone, so it's compared with now in UTC.
const released = or(isNull(customBadges.release_at), lte(customBadges.release_at, sql`(now() at time zone 'utc')`));

/** Enabled, released badges only — the set that gets evaluated and awarded.
    A scheduled badge joins it, and starts being earned, once its release
    time passes. */
export function getEnabledBadges(): Promise<CustomBadgeRow[]> {
  return db.select().from(customBadges).where(and(eq(customBadges.enabled, true), released));
}

/**
 * Display info for every badge id that may appear in user_badges or on badge
 * share posts, including disabled ones so existing awards/posts keep
 * rendering after a badge is turned off.
 */
export async function getBadgeDisplayMap(): Promise<Map<string, BadgeDef>> {
  // Not scheduled ones: nobody holds them yet, and the public badge list
  // shouldn't show them before they're out.
  const rows = await db.select().from(customBadges).where(released);
  return new Map(rows.map(b => [b.badge_id, badgeToDef(b)]));
}
