import { INTERESTS, WINTER_COLLECTION, parkSuitsInterest, type InterestId } from './interests';
import type { Collection } from './collections';

// Picked for you (v2.1 redesign), worked out on the device. Shared by the app
// and the web, so both rank the same way. Parks have no
// interest tags or season data of their own yet, so both come from the
// collections: a park suits "Big hikes" if it's in the Big hikes collection,
// and it's in season from November to February if it's in Winter-ready.
// - With interests: National Parks you haven't been to that suit the most of
//   them, then in season, then on your bucket list.
// - Without (no journal history, none picked): in season first, then the
//   parks that turn up in the most collections.
// The row changes every day (Dan, Dec 18): the best 15 by that ranking are
// drawn from with a seed of the date, each weighted by its score, so the
// closest fits still come up most and the row holds still for the day.

export interface PickPark {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  image_url: string | null;
  is_national_park?: boolean;
}

export interface ParkPick<P extends PickPark = PickPark> {
  park: P;
  /** Your interests this park suits, as labels. */
  why: string[];
  /** 'now' = in season this month; 'later' = at its best in another season. */
  season: { label: string; now: boolean } | null;
}

const MAX_PICKS = 5;
// How many of the best fits the day's five are drawn from.
const POOL = 15;
const WINTER_MONTHS = new Set([10, 11, 0, 1]);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function pickParks<P extends PickPark>({
  parks, collections, interests, visited, bucket, now, tags,
}: {
  parks: P[];
  collections: Collection[];
  interests: InterestId[];
  visited: Set<string>;
  bucket: Set<string>;
  now: Date;
  /** Each park's NPS activity and topic names, lowercase (the newer interests match on these). */
  tags?: Map<string, Set<string>>;
}): ParkPick<P>[] {
  const bySlug = new Map(collections.map(c => [c.slug, new Set(c.park_codes)]));
  const winter = bySlug.get(WINTER_COLLECTION);
  const winterNow = WINTER_MONTHS.has(now.getMonth());
  const monthName = now.toLocaleDateString('en-US', { month: 'short' });
  const day = now.toDateString();
  const label = (id: InterestId) => INTERESTS.find(i => i.id === id)?.label ?? id;
  const suits = (code: string, id: InterestId) => parkSuitsInterest(id, code, bySlug, tags?.get(code));
  const allIds = INTERESTS.map(i => i.id);

  const scored = parks
    .filter(p => p.is_national_park && !visited.has(p.park_code))
    .map(p => {
      const hits = interests.filter(id => suits(p.park_code, id));
      const isWinter = winter?.has(p.park_code) ?? false;
      const inSeason = isWinter && winterNow;
      const fits = allIds.filter(id => suits(p.park_code, id));
      const score = interests.length
        ? hits.length * 10 + (inSeason ? 4 : 0) + (bucket.has(p.park_code) ? 3 : 0)
        : (inSeason ? 10 : 0) + fits.length * 2 + (bucket.has(p.park_code) ? 3 : 0);
      return {
        p, score, tie: hash(p.park_code + day),
        keep: !interests.length || hits.length > 0 || inSeason,
        why: (hits.length ? hits : fits.slice(0, 1)).slice(0, 2).map(label),
        season: isWinter
          ? (winterNow ? { label: `Good in ${monthName}`, now: true } : { label: 'Best Nov–Feb', now: false })
          : null,
      };
    })
    .filter(s => s.keep)
    .sort((a, b) => b.score - a.score || a.tie - b.tie);

  // A weighted draw without replacement (Efraimidis–Spirakis): each park's key
  // is ln(u) / weight, with u from the day's hash, and the five highest win.
  const drawn = scored.slice(0, POOL)
    .map(s => ({ s, key: Math.log((s.tie + 1) / 4294967297) / Math.max(s.score, 1) }))
    .sort((a, b) => b.key - a.key);

  return drawn.slice(0, MAX_PICKS).map(({ s }) => ({ park: s.p, why: s.why, season: s.season }));
}

/** The first sentence of a park's description, for the card. */
export function parkHook(description: string | null): string {
  if (!description) return '';
  const text = description.replace(/\s+/g, ' ').trim();
  const end = text.search(/[.!?](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
}
