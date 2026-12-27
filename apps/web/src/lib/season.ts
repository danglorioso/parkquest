// A collection's yearly season: the days it's on Explore, as MM-DD, both
// included, the same every year. It can run over New Year (12-09 to 03-15).
// No season = all year. Days are Eastern time, like the app's other dates.

export interface Season { season_start: string | null; season_end: string | null }

export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isMonthDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{2}-\d{2}$/.test(v)) return false;
  const [m, d] = v.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= DAYS_IN_MONTH[m - 1];
}

/** Today as MM-DD in Eastern time. */
export function easternMonthDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return `${get("month")}-${get("day")}`;
}

export function inSeason({ season_start: from, season_end: to }: Season, today = easternMonthDay()): boolean {
  if (!from || !to) return true;
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/** "09-09" -> "Sep 9" */
export function monthDayText(v: string): string {
  const [m, d] = v.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}
