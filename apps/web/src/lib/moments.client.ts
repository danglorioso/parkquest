import { NATIONAL_PARK_COUNT } from "@parkquest/types";
import type { DatePrecision } from "@parkquest/types";
import type { WebBadge } from "@/components/badges/BadgeGrid";
import { forgetNearBadges } from "@/lib/nearBadge.client";

// Logging moments on the web (v2.1 redesign, session 37), the app's
// lib/moments.ts: after a log, the Stamped moment (the stamp landing on a
// passport page, the National Parks count, a "New badge" row) and the Badge
// earned moment. MomentsHost (in DesktopShell) shows them.

const EVENT = "pq:moment";

export interface StampedPark {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean;
}

export interface StampedData {
  kind: "stamped";
  parks: StampedPark[];
  /** One park: the visit's date, typed under the stamp. */
  date?: { iso: string; precision: DatePrecision };
  npVisited: number;
  npTotal: number;
  /** How many of npVisited are new with this log (their ticks pop in amber). */
  newNp: number;
  badges: WebBadge[];
}

export interface BadgeData {
  kind: "badge";
  badges: WebBadge[];
}

export type Moment = StampedData | BadgeData;

export function showMoment(m: Moment) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: m }));
}

const QUEUED = "pq_queued_moment";

/** For a moment that should play on the next page (onboarding → Explore). */
export function queueMoment(m: Moment) {
  try { sessionStorage.setItem(QUEUED, JSON.stringify(m)); } catch { /* blocked */ }
}

/** The queued moment, once. */
export function takeQueuedMoment(): Moment | null {
  try {
    const raw = sessionStorage.getItem(QUEUED);
    sessionStorage.removeItem(QUEUED);
    return raw ? (JSON.parse(raw) as Moment) : null;
  } catch { return null; }
}

export function onMoment(cb: (m: Moment) => void) {
  const h = (e: Event) => cb((e as CustomEvent<Moment>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/**
 * After a log: runs the badge check (GET /api/badges awards new badges) and
 * returns what was just earned, plus the National Parks count.
 */
export async function badgeOutcome(): Promise<{ badges: WebBadge[]; npVisited: number; npTotal: number }> {
  try {
    forgetNearBadges();
    const res = await fetch("/api/badges");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json() as {
      badges: WebBadge[];
      newly_earned?: string[];
      stats?: { parkScopes?: { national_park?: { visited: number; total: number } } };
    };
    const np = body.stats?.parkScopes?.national_park;
    const fresh = new Set(body.newly_earned ?? []);
    return { badges: body.badges.filter(b => fresh.has(b.id)), npVisited: np?.visited ?? 0, npTotal: np?.total ?? NATIONAL_PARK_COUNT };
  } catch {
    return { badges: [], npVisited: 0, npTotal: NATIONAL_PARK_COUNT };
  }
}
