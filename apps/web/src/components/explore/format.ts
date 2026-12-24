import { shortParkName, type DatePrecision } from "@parkquest/types";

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

/** "Zion National Park" → "Zion", "Saugus Iron Works National Historic Site" → "Saugus Iron Works" (shortParkName, shared with the app). */
export const shortPark = shortParkName;

/** NPS photos come at camera size; ask nps.gov for a smaller copy (same trick as the app). */
export function npsSized(url: string | null | undefined, width = 1200): string | null {
  if (!url) return null;
  if (!/^https?:\/\/(www\.)?nps\.gov\//i.test(url) || /[?&](max)?width=/i.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
}
