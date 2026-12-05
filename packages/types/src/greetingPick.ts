import type { Greeting, GreetingKind } from './greetings';

// The pure part of Explore's greeting pick, shared by the app
// (apps/mobile/lib/greeting.ts) and the web (apps/web/src/lib/greeting.ts).
// Kept free of React Native and the DOM so it can be tested on its own.

const MAX_CHARS = 28;
const FUN_CHANCE = 0.25;
export const DEFAULT_GREETING = 'Where to next?';

export interface GreetingContext {
  now: Date;
  /** 'web' allows web_only lines and fills {first_name} (design doc: first name only on web). */
  platform?: 'app' | 'web';
  firstName?: string | null;
  /** Short park name ("Zion") when the person is in a park right now. */
  inPark?: string | null;
  /** The badge they're one park away from. */
  nearMilestone?: string | null;
  /** Short names of parks on their bucket list. */
  bucketParks: string[];
  /** National Parks they haven't visited. */
  toGo: number | null;
  /** ISO date the account was made. */
  joinedAt?: string | null;
  /** Their first visit. */
  firstStamp?: { date: string; park: string } | null;
}

const ORDER: GreetingKind[] = ['context', 'special', 'season', 'time', 'default'];

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthDay = (d: Date) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Same month and day as `iso`, at least a year later. */
function isAnniversary(iso: string | null | undefined, now: Date) {
  if (!iso) return false;
  const d = new Date(iso);
  return monthDay(d) === monthDay(now) && now.getFullYear() > d.getFullYear();
}

function inHours(hours: [number, number], h: number) {
  const [from, to] = hours;
  return from <= to ? h >= from && h < to : h >= from || h < to;
}

function matches(g: Greeting, ctx: GreetingContext) {
  const c = g.conditions ?? {};
  const now = ctx.now;
  if (c.web_only && ctx.platform !== 'web') return false;
  if (c.situation === 'in_park' && !ctx.inPark) return false;
  if (c.situation === 'near_milestone' && !ctx.nearMilestone) return false;
  // No trips or trip detection in the app yet.
  if (c.situation === 'just_back' || c.situation === 'trip_soon') return false;
  if (c.occasion === 'joined_anniversary' && !isAnniversary(ctx.joinedAt, now)) return false;
  if (c.occasion === 'first_stamp_anniversary' && !isAnniversary(ctx.firstStamp?.date, now)) return false;
  if (c.dates && !c.dates.some(d => d === monthDay(now) || d === dayKey(now))) return false;
  if (c.months && !c.months.includes(now.getMonth() + 1)) return false;
  if (c.hours && !inHours(c.hours, now.getHours())) return false;
  return true;
}

/** The line with its placeholders filled, or null if one can't be. */
function fill(g: Greeting, ctx: GreetingContext, random: () => number): string | null {
  const c = g.conditions ?? {};
  const park =
    c.situation === 'in_park' ? ctx.inPark
    : c.occasion === 'first_stamp_anniversary' ? ctx.firstStamp?.park
    : ctx.bucketParks.length ? ctx.bucketParks[Math.floor(random() * ctx.bucketParks.length)]
    : null;
  const values: Record<string, string | null | undefined> = {
    park,
    badge: ctx.nearMilestone,
    to_go: ctx.toGo ? String(ctx.toGo) : null,
    first_name: ctx.platform === 'web' ? ctx.firstName : null,
    days: null,
  };
  let missing = false;
  const text = g.text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const v = values[key];
    if (!v) missing = true;
    return v ?? '';
  });
  if (missing || text.length > MAX_CHARS) return null;
  return text;
}

export function pickGreeting(
  lines: Greeting[],
  ctx: GreetingContext,
  yesterdayId: number | null,
  random: () => number = Math.random,
): { id: number | null; text: string } {
  const usable = (kind: GreetingKind) => lines
    .filter(g => g.kind === kind && matches(g, ctx) && (kind === 'default' || g.id !== yesterdayId))
    .map(g => ({ id: g.id, text: fill(g, ctx, random) }))
    .filter((g): g is { id: number; text: string } => g.text != null);

  for (const kind of ORDER) {
    const found = usable(kind);
    if (found.length === 0) continue;
    if ((kind === 'time' || kind === 'default') && random() < FUN_CHANCE) {
      const fun = usable('fun');
      if (fun.length) return fun[Math.floor(random() * fun.length)];
    }
    return found[Math.floor(random() * found.length)];
  }
  return { id: null, text: DEFAULT_GREETING };
}
