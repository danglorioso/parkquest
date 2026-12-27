import type { GreatNowPark } from './statsRanks';
import type { InterestId } from './interests';
import type { Taste } from './taste';

// Explore's "Great in early / mid / late {month}" ranking (v2.1 redesign),
// shared by the app and the web. An interim stand-in for the real best-time
// score (backlog: "Best time to visit"): this week's forecast plus how busy
// the month usually is, both real (GET /api/parks/great-now). Parks with a
// comfortable week rank first. Crowds break ties: a busy month means it's in
// season, unless you picked Fewer crowds, which flips it. Snow counts against
// a park unless you picked Snow days. How well a park fits you (taste.ts) moves
// it up or down a little: the weather still leads.

export const GREAT_SHOWN = 4;

function comfort(p: GreatNowPark) {
  const h = p.high;
  let c = h < 58 ? 1 - (58 - h) / 25 : h > 80 ? 1 - (h - 80) / 14 : 1;
  if (p.rain > 50) c -= 0.2;
  return Math.max(0, c);
}

export function rankGreatNow(parks: GreatNowPark[], interests: InterestId[], taste?: Taste | null, shown = GREAT_SHOWN) {
  const quiet = interests.includes('quiet');
  const snowFan = interests.includes('snow');
  return parks
    .map(p => {
      const crowd = p.crowd ?? 0.5;
      let score = comfort(p) * 0.7 + (quiet ? 1 - crowd : crowd) * 0.3;
      if (p.snow) score += snowFan ? 0.15 : -0.3;
      const fit = taste?.fit(p.park_code);
      if (fit) score += (fit.score - 0.5) * 0.3;
      return { p, score };
    })
    .filter(x => comfort(x.p) >= 0.5 || (snowFan && x.p.snow))
    .sort((a, b) => b.score - a.score)
    .slice(0, shown)
    .map(x => x.p);
}

/** Busy / shoulder / quiet, the same words as the park page's crowd chart. */
export const seasonWord = (crowd: number | null) =>
  crowd == null ? null : crowd >= 0.8 ? 'Busy season' : crowd >= 0.45 ? 'Shoulder season' : 'Quiet season';

/** "early", "mid" or "late", for "Great in late November". */
export const monthPart = (d: Date) => (d.getDate() <= 10 ? 'early' : d.getDate() <= 20 ? 'mid' : 'late');
