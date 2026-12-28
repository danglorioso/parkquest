// Where a plan limit is heading: compares the share of the allowance used with
// the share of the billing cycle gone, and assumes the rest of the cycle goes
// like the part so far.

/** 0 fine, 1 heading close to the limit, 2 heading past it, 3 already there. */
export type PaceLevel = 0 | 1 | 2 | 3;

export interface UsagePace {
  /** Share of the cycle gone, 0 to 1: where an even pace would be by now. */
  elapsed: number;
  /** Share of the allowance used by the end at this rate. Null when it's too early to say. */
  projected: number | null;
  text: string;
  level: PaceLevel;
  /** When the cycle ends, as an ISO time. */
  resets: string;
}

/** Before this share of the cycle, one busy day would look like a trend. */
const TOO_EARLY = 0.1;
/** A projection this close to the limit counts as approaching it. */
const CLOSE = 0.9;
const DAY_MS = 86_400_000;

const day = (at: number, timeZone: string) =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone });
const percent = (share: number) => (share > 0 && share < 0.01 ? 'under 1%' : `${Math.floor(share * 100)}%`);

export function usagePace(used: number, start: number, end: number, { now = Date.now(), timeZone = 'UTC' } = {}): UsagePace {
  const elapsed = Math.min(Math.max((now - start) / (end - start), 0), 1);
  const projected = elapsed >= TOO_EARLY ? used / elapsed : null;
  const base = { elapsed, projected, resets: new Date(end).toISOString() };
  if (used >= 1) return { ...base, level: 3, text: `Limit reached; resets ${day(end, timeZone)}` };
  if (projected === null) return { ...base, level: 0, text: 'Too early in the cycle to project' };
  if (projected >= 1) {
    return { ...base, level: 2, text: `On pace to reach the limit ${day(start + (now - start) / used, timeZone)}` };
  }
  return { ...base, level: projected >= CLOSE ? 1 : 0, text: `On pace for ${percent(projected)} by ${day(end, timeZone)}` };
}

/**
 * For a limit that resets every day. Hours are too bursty to project, so this
 * only marks the time of day and warns from what's already used.
 */
export function dailyPace(used: number, now = Date.now()): UsagePace {
  const start = now - (now % DAY_MS);
  return {
    elapsed: (now - start) / DAY_MS, projected: null, resets: new Date(start + DAY_MS).toISOString(),
    level: used >= 1 ? 3 : used >= 0.8 ? 1 : 0,
    text: used >= 1 ? 'Today’s limit reached' : used >= 0.8 ? 'Close to today’s limit' : '',
  };
}
