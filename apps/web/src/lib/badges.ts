// ─── Badge system ─────────────────────────────────────────────────────────────
// Every badge — the original launch set and anything an admin adds later — is a
// row in the custom_badges table, evaluated through the condition engine below.
// There's no code-defined badge list; add/edit/delete all happen through
// /api/admin/badges.
//
// This module is import-safe from client components (admin badge editor UI) —
// it must never pull in `@/lib/db` or anything else that touches env vars only
// set server-side. DB-touching badge logic lives in badgeRevocation.ts instead.

import type { BadgeCondition, BadgeParkScope } from '@parkquest/types';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'legendary';

const DEFAULT_SCOPE: BadgeParkScope = 'national_park';

export interface ParkScopeStats {
  visited: number;
  total: number;
}

export interface UserStats {
  // Visited/total pairs per BadgeParkScope — 'national_park' is the curated
  // National Parks, 'historic_park'/'monument' match designation exactly, 'all' is every
  // row. See computeStats for how each is derived.
  parkScopes: Record<BadgeParkScope, ParkScopeStats>;
  statesVisited: number;
  bucketListCount: number;
  parksThisYear: number;
  maxParksInAYear: number;
  // Extended stats for admin-defined badge conditions
  totalVisits: number;             // all visit logs (trips), repeat parks counted
  maxVisitsToOnePark: number;      // most trips logged to any single park
  maxVisitsInAYear: number;        // most visit logs in one calendar year
  maxUniqueParksInAYear: number;   // most distinct parks visited in one calendar year
  maxUniqueParksInAYearInOneState: number; // the same, counting one state's parks
  visitedParkCodes: string[];      // distinct parks visited
  maxParksInOneDay: number;        // most distinct parks on one day (days of a trip count)
  seasonsVisited: number;          // seasons (0-4) with a trip of known month
  maxSeasonsAtOnePark: number;     // most seasons at any single park
  // Calendar days ('YYYY-MM-DD') and months ('YYYY-MM') with a trip, for
  // visit_on_date. Days only from trips with a known day; months from trips
  // with at least a known month.
  tripDays: string[];
  tripMonths: string[];
  // visited/total for each Explore collection, by slug (completed_collection).
  collections: Record<string, ParkScopeStats>;
}

/** A collection's parks, for completed_collection. */
export interface CollectionParks {
  slug: string;
  parkCodes: string[];
}

// ─── Tier visual config ────────────────────────────────────────────────────────

export const TIER_CONFIG: Record<BadgeTier, {
  gradient: string;
  cssGradient: string;
  shadow: string;
  ring: string;
  label: string;
  labelColor: string;
}> = {
  bronze: {
    gradient: 'from-amber-700 via-orange-500 to-amber-600',
    cssGradient: 'linear-gradient(135deg, #b45309, #f97316, #d97706)',
    shadow: 'shadow-amber-500/60',
    ring: 'ring-amber-400/40',
    label: 'Bronze',
    labelColor: 'text-amber-700',
  },
  silver: {
    gradient: 'from-slate-500 via-gray-300 to-slate-400',
    cssGradient: 'linear-gradient(135deg, #64748b, #d1d5db, #94a3b8)',
    shadow: 'shadow-slate-400/60',
    ring: 'ring-slate-300/40',
    label: 'Silver',
    labelColor: 'text-slate-500',
  },
  gold: {
    gradient: 'from-yellow-500 via-amber-300 to-yellow-500',
    cssGradient: 'linear-gradient(135deg, #eab308, #fcd34d, #eab308)',
    shadow: 'shadow-yellow-400/60',
    ring: 'ring-yellow-300/40',
    label: 'Gold',
    labelColor: 'text-yellow-600',
  },
  platinum: {
    gradient: 'from-cyan-500 via-teal-300 to-blue-500',
    cssGradient: 'linear-gradient(135deg, #06b6d4, #5eead4, #3b82f6)',
    shadow: 'shadow-cyan-400/60',
    ring: 'ring-cyan-300/40',
    label: 'Platinum',
    labelColor: 'text-cyan-600',
  },
  legendary: {
    gradient: 'from-purple-600 via-pink-500 to-rose-500',
    cssGradient: 'linear-gradient(135deg, #9333ea, #ec4899, #f43f5e)',
    shadow: 'shadow-purple-500/60',
    ring: 'ring-purple-400/40',
    label: 'Legendary',
    labelColor: 'text-purple-600',
  },
};

// ─── Condition engine ───────────────────────────────────────────────────────────
// Every badge stores an array of BadgeCondition (AND semantics) in the
// custom_badges table; this evaluates them against a user's stats.

/** current/target progress for one condition against the user's stats */
export function conditionProgress(c: BadgeCondition, stats: UserStats): { current: number; target: number } {
  switch (c.type) {
    case 'parks_visited': {
      const s = stats.parkScopes[c.scope ?? DEFAULT_SCOPE];
      return { current: s.visited, target: c.count ?? 1 };
    }
    case 'all_parks_visited': {
      const s = stats.parkScopes[c.scope ?? DEFAULT_SCOPE];
      return { current: s.visited, target: s.total };
    }
    case 'states_visited':        return { current: stats.statesVisited,         target: c.count ?? 1 };
    case 'bucket_list_count':     return { current: stats.bucketListCount,       target: c.count ?? 1 };
    case 'total_visits':          return { current: stats.totalVisits,           target: c.count ?? 1 };
    case 'visits_to_single_park': return { current: stats.maxVisitsToOnePark,    target: c.count ?? 1 };
    case 'parks_in_year':
      return { current: c.sameState ? stats.maxUniqueParksInAYearInOneState : stats.maxUniqueParksInAYear, target: c.count ?? 1 };
    case 'visits_in_year':        return { current: stats.maxVisitsInAYear,      target: c.count ?? 1 };
    case 'specific_parks': {
      const wanted = c.parkCodes ?? [];
      const visited = new Set(stats.visitedParkCodes);
      const matched = wanted.filter(code => visited.has(code)).length;
      const target = c.mode === 'any' ? Math.min(c.count ?? wanted.length, wanted.length) : wanted.length;
      return { current: Math.min(matched, target), target };
    }
    case 'completed_collection': {
      // A collection that's gone (or has no parks) can't be earned: target 0.
      const s = stats.collections[c.collectionSlug ?? ''];
      return s ? { current: s.visited, target: s.total } : { current: 0, target: 0 };
    }
    case 'parks_in_one_day':      return { current: stats.maxParksInOneDay, target: c.count ?? 2 };
    case 'seasons_visited':
      return { current: c.samePark ? stats.maxSeasonsAtOnePark : stats.seasonsVisited, target: Math.min(c.count ?? 4, 4) };
    case 'visit_on_date': {
      if (!c.month) return { current: 0, target: 0 };
      const mm = String(c.month).padStart(2, '0');
      // Different years with a trip on the date (or in the month).
      const years = new Set(
        c.day
          ? stats.tripDays.filter(d => d.slice(5) === `${mm}-${String(c.day).padStart(2, '0')}`).map(d => d.slice(0, 4))
          : stats.tripMonths.filter(m => m.slice(5) === mm).map(m => m.slice(0, 4)),
      );
      return { current: years.size, target: c.count ?? 1 };
    }
  }
}

export function conditionMet(c: BadgeCondition, stats: UserStats): boolean {
  const { current, target } = conditionProgress(c, stats);
  return target > 0 && current >= target;
}

/** All conditions must hold. Empty condition lists never award. */
export function conditionsMet(conditions: BadgeCondition[], stats: UserStats): boolean {
  return conditions.length > 0 && conditions.every(c => conditionMet(c, stats));
}

/** Progress of the least-complete (binding) condition, for locked-badge display. */
export function conditionsProgress(conditions: BadgeCondition[], stats: UserStats): { current: number; target: number } | null {
  if (conditions.length === 0) return null;
  let worst: { current: number; target: number } | null = null;
  let worstRatio = Infinity;
  for (const c of conditions) {
    const p = conditionProgress(c, stats);
    const ratio = p.target > 0 ? p.current / p.target : 1;
    if (ratio < worstRatio) { worstRatio = ratio; worst = p; }
  }
  return worst;
}

// Only non-default scopes get named explicitly — 'national_park' (the
// default) keeps the plain "park"/"parks" wording every existing badge
// description already uses, so nothing already written changes.
function scopeNoun(scope: BadgeParkScope | undefined, plural: boolean): string {
  if (scope === 'historic_park') return plural ? 'National Historical Parks' : 'National Historical Park';
  if (scope === 'monument') return plural ? 'National Monuments' : 'National Monument';
  if (scope === 'historic_site') return plural ? 'National Historic Sites' : 'National Historic Site';
  if (scope === 'preserve') return plural ? 'National Preserves' : 'National Preserve';
  if (scope === 'recreation_area') return plural ? 'National Recreation Areas' : 'National Recreation Area';
  if (scope === 'seashore') return plural ? 'National Seashores' : 'National Seashore';
  if (scope === 'all') return plural ? 'park areas' : 'park area';
  return plural ? 'parks' : 'park';
}

/** Human-readable summary of one condition (admin UI + badge descriptions). */
export function describeCondition(c: BadgeCondition, parkNames?: Map<string, string>, collectionNames?: Map<string, string>): string {
  const n = c.count ?? 1;
  switch (c.type) {
    case 'parks_visited':         return `Visit ${n} ${scopeNoun(c.scope, n !== 1)}`;
    case 'all_parks_visited':     return `Visit every ${scopeNoun(c.scope, false)}`;
    case 'states_visited':        return `Visit parks in ${n} state${n === 1 ? '' : 's'}`;
    case 'bucket_list_count':     return `Add ${n} park${n === 1 ? '' : 's'} to your bucket list`;
    case 'total_visits':          return `Log ${n} total trip${n === 1 ? '' : 's'}`;
    case 'visits_to_single_park': return `Log ${n} trip${n === 1 ? '' : 's'} to the same park`;
    case 'parks_in_year':
      return c.sameState
        ? `Visit ${n} different park${n === 1 ? '' : 's'} in one state in one calendar year`
        : `Visit ${n} different park${n === 1 ? '' : 's'} in one calendar year`;
    case 'visits_in_year':        return `Log ${n} trip${n === 1 ? '' : 's'} in one calendar year`;
    case 'specific_parks': {
      const codes = c.parkCodes ?? [];
      const names = codes.map(code => parkNames?.get(code) ?? code.toUpperCase());
      const list = names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;
      return c.mode === 'any'
        ? `Visit any ${Math.min(c.count ?? codes.length, codes.length)} of: ${list}`
        : `Visit all of: ${list}`;
    }
    case 'completed_collection': {
      const name = collectionNames?.get(c.collectionSlug ?? '') ?? c.collectionSlug ?? 'a collection';
      return `Visit every park in ${name}`;
    }
    case 'parks_in_one_day': {
      const k = c.count ?? 2;
      return `Visit ${k} different park${k === 1 ? '' : 's'} in one day`;
    }
    case 'seasons_visited': {
      const k = Math.min(c.count ?? 4, 4);
      const what = k === 4 ? 'all four seasons' : `${k} different season${k === 1 ? '' : 's'}`;
      return c.samePark ? `Visit one park in ${what}` : `Take a trip in ${what}`;
    }
    case 'visit_on_date': {
      const when = describeDate(c);
      const k = c.count ?? 1;
      return k > 1 ? `Visit a park ${when} in ${k} different years` : `Visit a park ${when}`;
    }
  }
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "on August 25" or "in January". */
function describeDate(c: BadgeCondition): string {
  const month = MONTH_NAMES[(c.month ?? 1) - 1] ?? 'January';
  return c.day ? `on ${month} ${c.day}` : `in ${month}`;
}

/**
 * "What counts" for one condition, for the v2.1 redesign's badge lightbox: what
 * the badge counts, not the goal (the description already says that).
 */
export function whatCounts(
  c: BadgeCondition,
  ctx: { nationalParkTotal: number; parkNames?: Map<string, string> },
): string {
  switch (c.type) {
    case 'parks_visited':
    case 'all_parks_visited': {
      const scope = c.scope ?? DEFAULT_SCOPE;
      if (scope === 'national_park') {
        return ctx.nationalParkTotal > 0
          ? `Any of the ${ctx.nationalParkTotal} National Parks counts.`
          : 'Any National Park counts.';
      }
      if (scope === 'all') return 'Every NPS site counts: National Parks plus monuments, historic sites, seashores and more.';
      return `Any ${scopeNoun(scope, false)} counts.`;
    }
    case 'states_visited':        return 'Each state you’ve logged a park in counts once.';
    case 'bucket_list_count':     return 'Parks you save to your bucket list.';
    case 'total_visits':          return 'Every trip you log counts, including return trips to the same park.';
    case 'visits_to_single_park': return 'Trips you log to one park. Each trip counts separately.';
    case 'parks_in_year':
      return c.sameState
        ? 'Different parks in one state whose trip dates fall in the same calendar year. A park in two states counts for both.'
        : 'Different parks whose trip dates fall in the same calendar year.';
    case 'visits_in_year':        return 'Trips whose dates fall in the same calendar year. Return trips count too.';
    case 'specific_parks': {
      const names = (c.parkCodes ?? []).map(code => {
        const name = ctx.parkNames?.get(code) ?? code.toUpperCase();
        // "Denali National Park & Preserve" → "Denali", "National Park of
        // American Samoa" → "American Samoa".
        return name
          .replace(/\s+National( and State)? Parks?(\s+(&|and)\s+Preserve)?$/, '')
          .replace(/^National Park of (the )?/, '');
      });
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
      if (c.mode === 'any') {
        const n = Math.min(c.count ?? names.length, names.length);
        return `Any ${n} of these count: ${list}.`;
      }
      return `Only these parks count: ${list}.`;
    }
    case 'completed_collection': return 'Every park in the collection counts once, whenever you visited it.';
    case 'parks_in_one_day':     return 'Different parks with a trip on the same day. Every day of a longer trip counts. Trips need their exact day.';
    case 'seasons_visited':
      return c.samePark
        ? 'Trips to one park in winter (Dec–Feb), spring (Mar–May), summer (Jun–Aug), and fall (Sep–Nov). Trips need at least their month.'
        : 'Trips in winter (Dec–Feb), spring (Mar–May), summer (Jun–Aug), and fall (Sep–Nov), at any parks. Trips need at least their month.';
    case 'visit_on_date':
      return c.day
        ? `Any trip that includes ${describeDate(c).slice(3)}, at any park. Trips need their exact day.`
        : `Any trip ${describeDate(c)}, at any park. Trips need at least their month.`;
  }
}

// ─── Stats computation ─────────────────────────────────────────────────────────

// Designation-matched scopes compare the designation exactly (single clean
// NPS strings, unlike "National Park" which spans several variant spellings —
// see is_national_park for why that one's a curated flag, not a match).
const SCOPE_DESIGNATIONS: Record<Exclude<BadgeParkScope, 'national_park' | 'all'>, string> = {
  historic_park: 'National Historical Park',
  monument: 'National Monument',
  historic_site: 'National Historic Site',
  preserve: 'National Preserve',
  recreation_area: 'National Recreation Area',
  seashore: 'National Seashore',
};

export const BADGE_PARK_SCOPES: BadgeParkScope[] = [
  'national_park',
  ...(Object.keys(SCOPE_DESIGNATIONS) as BadgeParkScope[]),
  'all',
];

export function parkInScope(scope: BadgeParkScope, p: { is_national_park: boolean; designation: string | null }): boolean {
  if (scope === 'all') return true;
  if (scope === 'national_park') return p.is_national_park;
  return p.designation === SCOPE_DESIGNATIONS[scope];
}

// Visit dates are stored as the person's local midnight, as UTC (04:00 to
// 10:00 UTC across US time zones). Twelve hours later is the same calendar
// day in UTC for any time zone from UTC-11 to UTC+12, so that's how a
// stored date is turned back into the day the person picked.
const HALF_DAY_MS = 12 * 60 * 60 * 1000;
function calendarDay(d: Date): string {
  return new Date(d.getTime() + HALF_DAY_MS).toISOString().slice(0, 10);
}
/** Meteorological seasons: 0 winter (Dec-Feb), 1 spring, 2 summer, 3 fall. */
function seasonOf(month: number): number {
  return Math.floor((month % 12) / 3);
}
// The longest trip whose days are each counted (parks_in_one_day,
// visit_on_date), so a mistyped end date can't make a year of days.
const MAX_TRIP_DAYS = 31;

/** A visit as the badge engine reads it. The date fields after visited_date
    are optional: without them every date counts as an exact single day. */
export interface BadgeVisit {
  park_code: string;
  is_bucket_list: boolean | null;
  visited_date: Date | null;
  end_date?: Date | null;
  visited_date_exact?: boolean | null;
  visited_date_precision?: string | null;
  end_date_exact?: boolean | null;
}

export function computeStats(
  userVisits: BadgeVisit[],
  allParks: Array<{ park_code: string; states: string; is_national_park: boolean; designation: string | null }>,
  collections: CollectionParks[] = [],
): UserStats {
  const parksMap = new Map(allParks.map(p => [p.park_code, p.states]));

  const actualVisits = userVisits.filter(v => !v.is_bucket_list && v.visited_date);
  const bucketListItems = userVisits.filter(v => v.is_bucket_list);

  const visitedCodes = new Set(actualVisits.map(v => v.park_code));

  // parks_visited/all_parks_visited need a visited/total pair per scope.
  const parkScopes = Object.fromEntries(
    BADGE_PARK_SCOPES.map(scope => {
      const codes = new Set(allParks.filter(p => parkInScope(scope, p)).map(p => p.park_code));
      return [scope, { total: codes.size, visited: [...visitedCodes].filter(c => codes.has(c)).length }];
    })
  ) as Record<BadgeParkScope, ParkScopeStats>;

  const statesSet = new Set<string>();
  visitedCodes.forEach(code => {
    const states = parksMap.get(code);
    if (states) states.split(',').forEach(s => { const t = s.trim(); if (t) statesSet.add(t); });
  });

  const thisYear = new Date().getFullYear();
  const parksThisYear = actualVisits.filter(
    v => v.visited_date && new Date(v.visited_date).getFullYear() === thisYear
  ).length;

  const byYear: Record<number, number> = {};
  const parksByYear: Record<number, Set<string>> = {};
  actualVisits.forEach(v => {
    if (v.visited_date) {
      const y = new Date(v.visited_date).getFullYear();
      byYear[y] = (byYear[y] ?? 0) + 1;
      (parksByYear[y] ??= new Set()).add(v.park_code);
    }
  });
  const maxParksInAYear = Object.values(byYear).length > 0 ? Math.max(...Object.values(byYear)) : 0;
  const maxUniqueParksInAYear = Object.values(parksByYear).reduce((m, s) => Math.max(m, s.size), 0);

  const byPark: Record<string, number> = {};
  actualVisits.forEach(v => { byPark[v.park_code] = (byPark[v.park_code] ?? 0) + 1; });
  const maxVisitsToOnePark = Object.values(byPark).reduce((m, n) => Math.max(m, n), 0);

  // Parks in one year within one state: a park in two states counts for both.
  const parksByYearState = new Map<string, Set<string>>();
  actualVisits.forEach(v => {
    const y = new Date(v.visited_date!).getFullYear();
    (parksMap.get(v.park_code) ?? '').split(',').map(t => t.trim()).filter(Boolean).forEach(st => {
      const key = `${y}:${st}`;
      if (!parksByYearState.has(key)) parksByYearState.set(key, new Set());
      parksByYearState.get(key)!.add(v.park_code);
    });
  });
  const maxUniqueParksInAYearInOneState = [...parksByYearState.values()].reduce((m, set) => Math.max(m, set.size), 0);

  // Days, months and seasons. A trip's precision decides what it can count
  // for: 'year' trips none of these, 'month' trips months and seasons, 'day'
  // trips everything, with each day of the trip when the end date is exact too.
  const parksByDay = new Map<string, Set<string>>();
  const months = new Set<string>();
  const seasons = new Set<number>();
  const seasonsByPark = new Map<string, Set<number>>();
  actualVisits.forEach(v => {
    const precision = v.visited_date_precision === 'year' ? 'year' : v.visited_date_exact === false ? 'month' : 'day';
    if (precision === 'year') return;
    const start = calendarDay(new Date(v.visited_date!));
    const days = [start];
    if (precision === 'day' && v.end_date && v.end_date_exact !== false) {
      const end = calendarDay(new Date(v.end_date));
      const cursor = new Date(`${start}T12:00:00Z`);
      for (let i = 1; i < MAX_TRIP_DAYS; i++) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        const day = cursor.toISOString().slice(0, 10);
        if (day > end) break;
        days.push(day);
      }
    }
    days.forEach(day => {
      const month = Number(day.slice(5, 7));
      months.add(day.slice(0, 7));
      const season = seasonOf(month);
      seasons.add(season);
      if (!seasonsByPark.has(v.park_code)) seasonsByPark.set(v.park_code, new Set());
      seasonsByPark.get(v.park_code)!.add(season);
      if (precision === 'day') {
        if (!parksByDay.has(day)) parksByDay.set(day, new Set());
        parksByDay.get(day)!.add(v.park_code);
      }
    });
  });
  const maxParksInOneDay = [...parksByDay.values()].reduce((m, set) => Math.max(m, set.size), 0);
  const maxSeasonsAtOnePark = [...seasonsByPark.values()].reduce((m, set) => Math.max(m, set.size), 0);

  // Collections: parks that aren't parks anymore don't count toward the total.
  const knownParks = new Set(allParks.map(p => p.park_code));
  const collectionStats = Object.fromEntries(collections.map(col => {
    const codes = [...new Set(col.parkCodes)].filter(c => knownParks.has(c));
    return [col.slug, { total: codes.length, visited: codes.filter(c => visitedCodes.has(c)).length }];
  })) as Record<string, ParkScopeStats>;

  return {
    parkScopes,
    statesVisited: statesSet.size,
    bucketListCount: bucketListItems.length,
    parksThisYear,
    maxParksInAYear,
    totalVisits: actualVisits.length,
    maxVisitsToOnePark,
    maxVisitsInAYear: maxParksInAYear, // byYear counts visit logs per year
    maxUniqueParksInAYear,
    maxUniqueParksInAYearInOneState,
    visitedParkCodes: Array.from(visitedCodes),
    maxParksInOneDay,
    seasonsVisited: seasons.size,
    maxSeasonsAtOnePark,
    tripDays: [...parksByDay.keys()],
    tripMonths: [...months],
    collections: collectionStats,
  };
}
