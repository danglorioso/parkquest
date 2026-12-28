import { INTERESTS, WINTER_COLLECTION, parkSuitsInterest, type InterestId } from './interests';
import type { Collection } from './collections';
import { fitReasons, tagsFor, type Taste } from './taste';

// Picked for you (v2.1 redesign), worked out on the device. Shared by the app
// and the web, so both rank the same way.
// - National Parks you haven't been to, ranked by how well they fit your
//   interests and trips (taste.ts), then in season, then on your bucket list.
//   It's in season from November to February if it's in Winter-ready.
// - With neither interests nor trips: in season first, then the parks that
//   suit the most interests.
// The row changes every day (Dan, Dec 18): the best 15 by that ranking are
// drawn from with a seed of the date, each weighted by its score, so the
// closest fits still come up most and the row holds still for the day. Each
// draw also favors parks unlike the ones already in the row.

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
  /** Up to two reasons: an interest it suits, or a recent trip it's like. */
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
  parks, collections, interests, visited, bucket, now, tags, taste,
}: {
  parks: P[];
  collections: Collection[];
  interests: InterestId[];
  visited: Set<string>;
  bucket: Set<string>;
  now: Date;
  /** Each park's NPS activity and topic names, lowercase (the newer interests match on these). */
  tags?: Map<string, Set<string>>;
  taste: Taste;
}): ParkPick<P>[] {
  const bySlug = new Map(collections.map(c => [c.slug, new Set(c.park_codes)]));
  const winter = bySlug.get(WINTER_COLLECTION);
  const winterNow = WINTER_MONTHS.has(now.getMonth());
  const monthName = now.toLocaleDateString('en-US', { month: 'short' });
  const day = now.toDateString();
  const label = (id: InterestId) => INTERESTS.find(i => i.id === id)?.label ?? id;
  const suits = (code: string, id: InterestId) => parkSuitsInterest(id, code, bySlug, tagsFor(tags, code));
  const allIds = INTERESTS.map(i => i.id);
  const personal = interests.length > 0 || taste.hasTrips;

  const scored = parks
    .filter(p => p.is_national_park && !visited.has(p.park_code))
    .map(p => {
      const isWinter = winter?.has(p.park_code) ?? false;
      const inSeason = isWinter && winterNow;
      const fit = personal ? taste.fit(p.park_code) : null;
      const fits = allIds.filter(id => suits(p.park_code, id));
      const reasons = fit ? fitReasons(fit) : [];
      const score = personal
        ? (fit?.score ?? 0) * 20 + (inSeason ? 3 : 0) + (bucket.has(p.park_code) ? 3 : 0)
        : (inSeason ? 10 : 0) + fits.length * 2 + (bucket.has(p.park_code) ? 3 : 0);
      return {
        p, score, tie: hash(p.park_code + day),
        keep: !personal || (fit?.hits.length ?? 0) > 0 || (fit?.score ?? 0) >= 0.5 || inSeason,
        why: reasons.length ? reasons : fits.slice(0, 1).map(label),
        season: isWinter
          ? (winterNow ? { label: `Good in ${monthName}`, now: true } : { label: 'Best Nov–Feb', now: false })
          : null,
      };
    })
    .filter(s => s.keep)
    .sort((a, b) => b.score - a.score || a.tie - b.tie);

  // A weighted draw without replacement (Efraimidis–Spirakis): each park's key
  // is ln(u) / weight, with u from the day's hash, and the highest key wins.
  // The score is squared, so the closest fits come up most.
  // A park a lot like one already drawn weighs less, down to a quarter.
  const pool = scored.slice(0, POOL).map(s => ({ s, luck: Math.log((s.tie + 1) / 4294967297), near: 0 }));
  const top = Math.max(scored[0]?.score ?? 1, 1);
  const drawn: typeof scored = [];
  while (drawn.length < MAX_PICKS && pool.length) {
    const key = (x: (typeof pool)[number]) => x.luck / (Math.pow(Math.max(x.s.score, 1) / top, 2) * (1 - 0.75 * x.near));
    let at = 0;
    for (let i = 1; i < pool.length; i++) if (key(pool[i]) > key(pool[at])) at = i;
    const [{ s }] = pool.splice(at, 1);
    drawn.push(s);
    pool.forEach(x => { x.near = Math.max(x.near, taste.alike(x.s.p.park_code, s.p.park_code)); });
  }

  return drawn.map(s => ({ park: s.p, why: s.why, season: s.season }));
}

/** The first sentence of a park's description, for the card. */
export function parkHook(description: string | null): string {
  if (!description) return '';
  const text = description.replace(/\s+/g, ' ').trim();
  const end = text.search(/[.!?](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
}
