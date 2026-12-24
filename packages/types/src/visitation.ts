/** GET /api/parks/:park_code/visitation — NPS recreation visits by month. */
export interface ParkVisitation {
  park_code: string;
  /** Average visits for each month, January first; null when NPS has no counts. */
  months: number[] | null;
  /** The full years averaged, oldest first. */
  years: number[];
}

export type BusyLevel = 'busy' | 'shoulder' | 'quiet';

/** A month's level against the park's busiest month: busy from 75%, shoulder from 40%. */
export function busyLevel(months: number[], i: number): BusyLevel {
  const max = Math.max(...months);
  const share = max > 0 ? months[i] / max : 0;
  return share >= 0.75 ? 'busy' : share >= 0.4 ? 'shoulder' : 'quiet';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The busy months as ranges: "May–Sep", or "Mar–Apr and Oct–Nov". Runs wrap
 * around the new year ("Dec–Feb").
 */
export function busyRanges(months: number[]): string {
  const busy = months.map((_, i) => busyLevel(months, i) === 'busy');
  if (busy.every(Boolean)) return 'all year';
  // Start just after a quiet month so a run across December–January stays whole.
  const start = busy.findIndex(b => !b);
  const runs: [number, number][] = [];
  let runStart = -1;
  for (let k = 1; k <= 12; k++) {
    const i = (start + k) % 12;
    if (busy[i] && runStart < 0) runStart = i;
    if (!busy[i] && runStart >= 0) { runs.push([runStart, (i + 11) % 12]); runStart = -1; }
  }
  if (runStart >= 0) runs.push([runStart, start]);
  const parts = runs.map(([a, b]) => (a === b ? MONTHS[a] : `${MONTHS[a]}–${MONTHS[b]}`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}
