// Type-only imports here: scripts/preview-interest-suggestions.mjs runs this
// file directly in Node.
import type { InterestId, UpdateUserInterests } from '@parkquest/types';

// Logged activities that point to each interest, in display order. These are
// the app's activity chips plus the NPS names people can add, in lowercase.
// Nothing logged points to "Fewer crowds", so it's never suggested.
const INTEREST_ACTIVITIES: Record<InterestId, readonly string[]> = {
  hike: [
    'hiking', 'backpacking', 'mountaineering',
    'front-country hiking', 'backcountry hiking', 'off-trail permitted hiking',
  ],
  dark: ['stargazing', 'astronomy'],
  wildlife: ['wildlife', 'wildlife watching', 'birdwatching'],
  water: [
    'kayaking', 'rafting', 'fishing', 'diving',
    'boating', 'canoeing', 'paddling', 'sailing', 'scuba diving', 'snorkeling',
    'stand up paddleboarding', 'surfing', 'swimming', 'whitewater rafting',
  ],
  drive: ['scenic driving'],
  quiet: [],
  camp: ['camping', 'backcountry camping', 'car or front country camping', 'rv camping'],
  history: ['living history', 'museum exhibits'],
  rocks: ['caving', 'canyoneering'],
  climb: ['climbing', 'rock climbing', 'mountain climbing', 'ice climbing', 'bouldering'],
  snow: ['skiing', 'cross-country skiing', 'snowshoeing', 'snow play', 'snowmobiling'],
  fish: ['fishing', 'fly fishing', 'freshwater fishing', 'saltwater fishing'],
  bike: ['biking', 'road biking', 'mountain biking', 'cycling'],
  birds: ['birdwatching', 'birding'],
  horse: ['horseback riding', 'horse trekking'],
  falls: [],
  photo: ['photography'],
  swim: ['swimming', 'freshwater swimming', 'saltwater swimming'],
  see: ['sightseeing', 'tours', 'guided tours', 'boat tour', 'bus/shuttle guided tour'],
};

const INTEREST_IDS = Object.keys(INTEREST_ACTIVITIES) as InterestId[];

// One trip is enough: most people have only logged activities on one, and the
// check-in card asks them to confirm.
const MIN_TRIPS = 1;
const MAX_SUGGESTIONS = 3;

/**
 * Suggests interests from each trip's activities. Interests that show up on the
 * most trips come first, and ties keep the display order.
 */
export function suggestInterests(trips: readonly unknown[]): InterestId[] {
  const tripActivities = trips.map(
    (activities) =>
      new Set(
        Array.isArray(activities)
          ? activities.map((a) => String(a).trim().toLowerCase())
          : []
      )
  );

  return INTEREST_IDS
    .map((id) => ({
      id,
      count: tripActivities.filter((trip) =>
        INTEREST_ACTIVITIES[id].some((a) => trip.has(a))
      ).length,
    }))
    .filter(({ count }) => count >= MIN_TRIPS)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ id }) => id);
}

/**
 * Checks a PUT /api/interests body. Returns the update, with duplicates removed
 * and interests in display order, or an error message.
 */
export function parseInterestsUpdate(body: unknown): UpdateUserInterests | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return 'A JSON object is required';
  }
  const { interests, check_in_dismissed } = body as Record<string, unknown>;
  const update: UpdateUserInterests = {};

  if (interests !== undefined) {
    if (!Array.isArray(interests) || !interests.every((i) => INTEREST_IDS.includes(i))) {
      return `interests must be a list of: ${INTEREST_IDS.join(', ')}`;
    }
    update.interests = INTEREST_IDS.filter((id) => interests.includes(id));
  }
  if (check_in_dismissed !== undefined) {
    if (check_in_dismissed !== true) return 'check_in_dismissed can only be true';
    update.check_in_dismissed = true;
  }
  if (!update.interests && !update.check_in_dismissed) {
    return 'interests or check_in_dismissed is required';
  }
  return update;
}
