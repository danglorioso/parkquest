import type { BadgeColorFamily, BadgeColors, BadgeCondition, BadgeConditionType, BadgeLevel, BadgeParkScope, BadgeTier } from '@parkquest/types';

const TIERS: BadgeTier[] = ['bronze', 'silver', 'gold', 'platinum', 'legendary'];

const NUMERIC_TYPES: BadgeConditionType[] = [
  'parks_visited', 'states_visited', 'bucket_list_count', 'total_visits',
  'visits_to_single_park', 'visits_in_year',
];

/** Days in each month, with February's leap day allowed. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SLUG = /^[a-z0-9-]{1,80}$/;

const SCOPES: BadgeParkScope[] = ['national_park', 'historic_park', 'monument', 'historic_site', 'preserve', 'recreation_area', 'seashore', 'all'];
/** Undefined (not a stored default) falls back to 'national_park' — see BadgeParkScope. */
function validateScope(raw: unknown): BadgeParkScope | undefined {
  return typeof raw === 'string' && (SCOPES as string[]).includes(raw) ? (raw as BadgeParkScope) : undefined;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const FAMILIES: BadgeColorFamily[] = ['forest', 'canyon', 'glacier', 'gold', 'ember', 'legend'];
const ICON_NAME = /^[a-z][a-z0-9_]{0,39}$/;

/**
 * The v2.1 redesign's patch fields. Each is only present when the request sent
 * it, so a client that doesn't know about them (the app's older admin) leaves
 * them as they are.
 */
export interface BadgeDesignInput {
  level?: BadgeLevel | null;
  color_family?: BadgeColorFamily | null;
  icon?: string | null;
}

export interface BadgeInput {
  name: string;
  description: string;
  /** Undefined when the request didn't send one (the v2.1 editor picks an icon instead). */
  emoji: string | undefined;
  design: BadgeDesignInput;
  tier: BadgeTier;
  colors: BadgeColors | null;
  conditions: BadgeCondition[];
  enabled: boolean;
  /** Only present when the request sent it: null = live now. */
  release_at?: Date | null;
}

/** null/undefined = use tier colors. Returns a string describing what's wrong. */
export function validateColors(raw: unknown): BadgeColors | null | string {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object') return 'Invalid colors';
  const c = raw as Record<string, unknown>;
  if (typeof c.fill !== 'string' || !HEX_COLOR.test(c.fill)) return 'Colors need a hex fill like #B27339';
  if (typeof c.light !== 'string' || !HEX_COLOR.test(c.light)) return 'Colors need a hex light like #D4A070';
  return { fill: c.fill, light: c.light };
}

/** Validates a non-empty condition list. Returns a string describing what's wrong. */
export function validateConditions(raw: unknown): BadgeCondition[] | string {
  if (!Array.isArray(raw) || raw.length === 0) return 'At least one condition is required';
  const conditions: BadgeCondition[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return 'Invalid condition';
    const c = item as Record<string, unknown>;
    const type = c.type as BadgeConditionType;

    if (type === 'parks_visited') {
      const count = Number(c.count);
      if (!Number.isInteger(count) || count < 1) return `Condition "${type}" needs a count of at least 1`;
      conditions.push({ type, count, scope: validateScope(c.scope) });
    } else if (type === 'parks_in_year') {
      const count = Number(c.count);
      if (!Number.isInteger(count) || count < 1) return `Condition "${type}" needs a count of at least 1`;
      conditions.push(c.sameState === true ? { type, count, sameState: true } : { type, count });
    } else if (type === 'completed_collection') {
      if (typeof c.collectionSlug !== 'string' || !SLUG.test(c.collectionSlug)) return 'Pick a collection';
      conditions.push({ type, collectionSlug: c.collectionSlug });
    } else if (type === 'parks_in_one_day') {
      const count = Number(c.count);
      if (!Number.isInteger(count) || count < 2) return 'Parks in one day needs a count of at least 2';
      conditions.push({ type, count });
    } else if (type === 'seasons_visited') {
      const count = Number(c.count);
      if (!Number.isInteger(count) || count < 1 || count > 4) return 'Seasons needs a count from 1 to 4';
      conditions.push(c.samePark === true ? { type, count, samePark: true } : { type, count });
    } else if (type === 'visit_on_date') {
      const month = Number(c.month);
      if (!Number.isInteger(month) || month < 1 || month > 12) return 'Pick a month';
      const hasDay = c.day !== undefined && c.day !== null && c.day !== '';
      const day = Number(c.day);
      if (hasDay && (!Number.isInteger(day) || day < 1 || day > MONTH_DAYS[month - 1])) return 'That day isn\'t in the month';
      const count = c.count === undefined || c.count === null || c.count === '' ? 1 : Number(c.count);
      if (!Number.isInteger(count) || count < 1) return 'Date condition needs a count of at least 1 year';
      conditions.push(hasDay ? { type, month, day, count } : { type, month, count });
    } else if (NUMERIC_TYPES.includes(type)) {
      const count = Number(c.count);
      if (!Number.isInteger(count) || count < 1) return `Condition "${type}" needs a count of at least 1`;
      conditions.push({ type, count });
    } else if (type === 'all_parks_visited') {
      conditions.push({ type, scope: validateScope(c.scope) });
    } else if (type === 'specific_parks') {
      const parkCodes = Array.isArray(c.parkCodes)
        ? c.parkCodes.filter((p): p is string => typeof p === 'string' && p.length > 0)
        : [];
      if (parkCodes.length === 0) return 'Specific-parks condition needs at least one park';
      const mode = c.mode === 'any' ? 'any' : 'all';
      if (mode === 'any') {
        const count = Number(c.count);
        if (!Number.isInteger(count) || count < 1 || count > parkCodes.length) {
          return '"Any of" condition needs a count between 1 and the number of selected parks';
        }
        conditions.push({ type, parkCodes, mode, count });
      } else {
        conditions.push({ type, parkCodes, mode });
      }
    } else {
      return `Unknown condition type: ${String(c.type)}`;
    }
  }
  return conditions;
}

/** Returns a normalized payload, or a string describing what's wrong. */
export function validateBadge(body: unknown): BadgeInput | string {
  if (typeof body !== 'object' || body === null) return 'Invalid payload';
  const b = body as Record<string, unknown>;

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name || name.length > 100) return 'Name is required (max 100 chars)';

  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (!description) return 'Description is required';

  const emoji = typeof b.emoji === 'string' ? b.emoji.trim() : '';
  if (emoji.length > 20) return 'Emoji is too long';
  if (!emoji && (typeof b.icon !== 'string' || !b.icon)) return 'Pick an icon (or an emoji)';

  const design: BadgeDesignInput = {};
  if ('level' in b) {
    if (b.level === null) design.level = null;
    else if (b.level === 1 || b.level === 2 || b.level === 3) design.level = b.level;
    else return 'Level must be 1, 2 or 3';
  }
  if ('color_family' in b) {
    if (b.color_family === null) design.color_family = null;
    else if (FAMILIES.includes(b.color_family as BadgeColorFamily)) design.color_family = b.color_family as BadgeColorFamily;
    else return `Color family must be one of: ${FAMILIES.join(', ')}`;
  }
  if ('icon' in b) {
    if (b.icon === null || b.icon === '') design.icon = null;
    else if (typeof b.icon === 'string' && ICON_NAME.test(b.icon)) design.icon = b.icon;
    else return 'Invalid icon name';
  }

  const tier = b.tier as BadgeTier;
  if (!TIERS.includes(tier)) return `Tier must be one of: ${TIERS.join(', ')}`;

  const colors = validateColors(b.colors);
  if (typeof colors === 'string') return colors;

  const conditions = validateConditions(b.conditions);
  if (typeof conditions === 'string') return conditions;

  // An ISO time, or null to release now. Left out = unchanged.
  let release_at: Date | null | undefined;
  if ('release_at' in b) {
    if (b.release_at === null || b.release_at === '') release_at = null;
    else if (typeof b.release_at === 'string' && !Number.isNaN(Date.parse(b.release_at))) release_at = new Date(b.release_at);
    else return 'Release time must be a date and time';
  }

  return {
    name, description, emoji: emoji || undefined, design, tier, colors, conditions, enabled: b.enabled !== false,
    ...(release_at !== undefined ? { release_at } : {}),
  };
}

/** 'Weekend Warrior' -> 'weekend_warrior' */
export function slugifyBadgeId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return slug || 'badge';
}
