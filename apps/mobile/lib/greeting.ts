import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Greeting } from '@parkquest/types';
import { dayKey, pickGreeting, type GreetingContext } from '@/lib/greetingPick';

export { DEFAULT_GREETING, type GreetingContext } from '@/lib/greetingPick';

// Picks Explore's greeting line (v2.1 redesign) from GET /api/greetings, on the
// device, following the rules in packages/types/src/greetings.ts:
// - The first kind with a match wins: context, special, season, time, default.
// - Now and then 'fun' stands in, only where time or default would have won.
// - One pick per app open, never the same line two days running (the default
//   may repeat, so there's always a greeting).
// - Lines with a placeholder we can't fill, or over 28 characters once
//   filled, are skipped.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const LAST_KEY = 'pq.greeting.last';

// One pick per app open: kept for the rest of this JS session.
let chosen: string | null = null;

/** Picks (or returns this app open's) greeting, and remembers it for tomorrow's check. */
export async function chooseGreeting(ctx: GreetingContext): Promise<string> {
  if (chosen) return chosen;
  let lines: Greeting[] = [];
  try {
    const res = await fetch(`${BASE}/api/greetings`);
    if (res.ok) lines = (await res.json()).greetings ?? [];
  } catch { /* offline: the default */ }

  let last: { day: string; id: number | null } | null = null;
  try {
    const raw = await AsyncStorage.getItem(LAST_KEY);
    last = raw ? JSON.parse(raw) : null;
  } catch { /* no history */ }
  const today = dayKey(ctx.now);
  const yesterday = dayKey(new Date(ctx.now.getTime() - 86400000));
  const yesterdayId = last && last.day === yesterday ? last.id : null;

  const pick = pickGreeting(lines, ctx, yesterdayId);
  chosen = pick.text;
  // Keep the first pick of each day as "the day's line" for tomorrow's check.
  if (!last || last.day !== today) {
    AsyncStorage.setItem(LAST_KEY, JSON.stringify({ day: today, id: pick.id })).catch(() => {});
  }
  return chosen;
}
