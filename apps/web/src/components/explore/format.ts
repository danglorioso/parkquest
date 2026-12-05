import type { DatePrecision } from "@parkquest/types";
import { fullStateName } from "@/lib/stateNames";

// Small formatting helpers for the web Explore and collection pages, matching
// the app's (apps/mobile/lib/dates.ts, ExploreMore's shortPark).

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_ABB = MONTHS.map(m => m.slice(0, 3));

/** "Jun 27, 2026", "June 2026" or "2026". */
export function fmtDate(iso: string | null, precision: DatePrecision = "day"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (precision === "year") return String(d.getUTCFullYear());
  if (precision === "month") return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${MONTHS_ABB[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "Zion National Park" → "Zion", "Abraham Lincoln Birthplace National Historical Park" → "Abraham Lincoln Birthplace". */
export const shortPark = (name: string) => name
  .replace(/^National Park of /i, "")
  .replace(/\s+National(\s+and\s+State)?\s+(Parks?|Historical Parks?|Historic Sites?|Monument|Preserve|Recreation Area|Seashore|Lakeshore|Memorial|Battlefield|River|Parkway)(\s+(&|and)\s+Preserve)?$/i, "");

/** "Utah", or "California +1" when a park spans more. */
export function stateLine(states: string) {
  const list = states.split(",").map(s => s.trim()).filter(Boolean);
  return `${fullStateName(list[0])}${list.length > 1 ? ` +${list.length - 1}` : ""}`;
}

/** NPS photos come at camera size; ask nps.gov for a smaller copy (same trick as the app). */
export function npsSized(url: string | null | undefined, width = 1200): string | null {
  if (!url) return null;
  if (!/^https?:\/\/(www\.)?nps\.gov\//i.test(url) || /[?&](max)?width=/i.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
}
