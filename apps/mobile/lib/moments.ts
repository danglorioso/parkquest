import { DeviceEventEmitter } from 'react-native';
import { NATIONAL_PARK_COUNT } from '@parkquest/types';
import type { Badge, BadgesResponse, DatePrecision } from '@parkquest/types';

// Logging moments (v2.1 redesign): full-screen moments shown after logging,
// replacing the old "Visit logged!" toast. MomentsHost (components/) listens
// for these at the app's root.
// - Stamped: the park stamp (or stamps) landing on a passport page, the
//   National Parks count and the bar of one tick each, and a "New badge" row.
// - Badge earned: from that row, or on its own when a badge comes without a
//   new stamp (an edit, say).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const EVENT = 'pq.moment';

export interface StampedPark {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean;
}

export interface StampedMoment {
  kind: 'stamped';
  parks: StampedPark[];
  /** One park: the visit's date, typed under the stamp. */
  date?: { iso: string; precision: DatePrecision };
  /** National Parks stamped now, and how many there are. */
  npVisited: number;
  npTotal: number;
  /** How many of npVisited are new with this log (their ticks pop in amber). */
  newNp: number;
  badges: Badge[];
  /** Stamped with no signal: it's in the outbox (lib/outbox.ts) and posts on its own. */
  waiting?: boolean;
}

export interface BadgeMoment {
  kind: 'badge';
  badges: Badge[];
}

export type Moment = StampedMoment | BadgeMoment;

export function showMoment(m: Moment) {
  DeviceEventEmitter.emit(EVENT, m);
}

export function onMoment(cb: (m: Moment) => void) {
  const sub = DeviceEventEmitter.addListener(EVENT, cb);
  return () => sub.remove();
}

/**
 * After a log: runs the badge check (GET /api/badges awards new badges) and
 * returns what was just earned, plus the National Parks count.
 */
export async function badgeOutcome(token: string): Promise<{ badges: Badge[]; npVisited: number; npTotal: number }> {
  try {
    const res = await fetch(`${BASE}/api/badges`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json() as BadgesResponse & {
      stats: { parkScopes?: { national_park?: { visited: number; total: number } } };
    };
    const np = body.stats?.parkScopes?.national_park;
    const fresh = new Set(body.newly_earned ?? []);
    return {
      badges: body.badges.filter(b => fresh.has(b.id)),
      npVisited: np?.visited ?? 0,
      npTotal: np?.total ?? NATIONAL_PARK_COUNT,
    };
  } catch {
    return { badges: [], npVisited: 0, npTotal: NATIONAL_PARK_COUNT };
  }
}
