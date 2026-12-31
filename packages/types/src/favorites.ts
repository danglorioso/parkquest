// Favorite parks (2.2; Dan, Dec 29): one ranked list per person, of any park
// they've visited. Shared by the API, the app, and the web, so a move gives the
// same order everywhere.

/** How many favorites the passport, a profile, and the share card show. */
export const TOP_FAVORITES = 5;

export interface FavoritePark {
  park_code: string;
  name: string;
  states: string;
  image_url: string | null;
  is_national_park: boolean;
}

/** Where a park goes: right before or right after another one, or last. */
export type FavoritePlace = { before: string } | { after: string } | null;

/** `codes` with `code` put at `place`, whether or not it was in the list. */
export function placeFavorite(codes: string[], code: string, place: FavoritePlace): string[] {
  const rest = codes.filter(c => c !== code);
  const beside = place ? rest.indexOf('before' in place ? place.before : place.after) : -1;
  // Beside a park that has left the list: last, rather than refused.
  const at = !place || beside < 0 ? rest.length : 'before' in place ? beside : beside + 1;
  return [...rest.slice(0, at), code, ...rest.slice(at)];
}

/**
 * The place for the park at `index` of a list as shown, which can be the
 * National Parks only: beside its new neighbor there, so parks the filter
 * hides keep their own order.
 */
export function placeInShown(shown: string[], index: number): FavoritePlace {
  if (index > 0) return { after: shown[index - 1] };
  return shown.length > 1 ? { before: shown[1] } : null;
}

// ── This or that ─────────────────────────────────────────────────────────────
// Placing one park by comparing it with parks already ranked: each answer
// halves the places left, so a list of 30 takes five.

/** The places left for the new park: from before `lo` to before `hi`. */
export interface FavoriteSearch { lo: number; hi: number }

export const startFavoriteSearch = (count: number): FavoriteSearch => ({ lo: 0, hi: count });

/** The ranked park to compare with next, or null once there's one place left. */
export function favoriteToCompare({ lo, hi }: FavoriteSearch): number | null {
  return lo < hi ? Math.floor((lo + hi) / 2) : null;
}

/** After an answer: `new` is better than the one compared, `ranked` is, or too close to say. */
export function answerFavorite(search: FavoriteSearch, answer: 'new' | 'ranked' | 'close'): FavoriteSearch {
  const mid = favoriteToCompare(search);
  if (mid === null) return search;
  if (answer === 'new') return { lo: search.lo, hi: mid };
  // Too close to say puts it right behind the other one.
  return answer === 'close' ? { lo: mid + 1, hi: mid + 1 } : { lo: mid + 1, hi: search.hi };
}

/** The most answers it can still take. */
export const favoriteAnswersLeft = ({ lo, hi }: FavoriteSearch) => Math.ceil(Math.log2(hi - lo + 1));
