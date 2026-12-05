export type InterestId =
  | 'hike' | 'dark' | 'wildlife' | 'water' | 'drive' | 'quiet'
  // Added Dec 5, from the NPS activities and topics parks are tagged with.
  | 'camp' | 'history' | 'rocks' | 'climb' | 'snow' | 'fish' | 'bike' | 'birds' | 'horse' | 'falls' | 'photo' | 'swim' | 'see';

export interface Interest {
  id: InterestId;
  label: string;
  /** Name of the line icon. */
  icon: string;
  /** One line under the label on the interests tiles. */
  description: string;
}

/** The interests people can pick, in display order. */
export const INTERESTS: readonly Interest[] = [
  { id: 'hike', label: 'Big hikes', icon: 'boot', description: 'Summits, ridgelines, long days' },
  { id: 'dark', label: 'Dark skies', icon: 'sparkles', description: 'Stargazing and night skies' },
  { id: 'wildlife', label: 'Wildlife', icon: 'bison', description: 'Bison, bears, birds, whales' },
  { id: 'water', label: 'Lakes & coast', icon: 'waves', description: 'Lakes, rivers, coast, paddling' },
  { id: 'drive', label: 'Scenic drives', icon: 'car', description: 'Overlooks and road trips' },
  { id: 'quiet', label: 'Fewer crowds', icon: 'person', description: 'Quiet trails and solitude' },
  { id: 'camp', label: 'Camping', icon: 'tent', description: 'Tents, RVs and backcountry sites' },
  { id: 'history', label: 'History & culture', icon: 'columns', description: 'Battlefields, heritage, old forts' },
  { id: 'rocks', label: 'Rocks & caves', icon: 'cave', description: 'Canyons, caves, volcanoes, dunes' },
  { id: 'climb', label: 'Climbing', icon: 'summit', description: 'Rock, ice and mountaineering' },
  { id: 'snow', label: 'Snow days', icon: 'snow', description: 'Skiing, snowshoeing, snow play' },
  { id: 'fish', label: 'Fishing', icon: 'fish', description: 'Rivers, lakes and fly fishing' },
  { id: 'bike', label: 'Biking', icon: 'bike', description: 'Road rides and mountain trails' },
  { id: 'birds', label: 'Birding', icon: 'binoculars', description: 'Birdwatching and migrations' },
  { id: 'horse', label: 'Horseback', icon: 'horse', description: 'Trail rides and horse camps' },
  { id: 'falls', label: 'Waterfalls', icon: 'waterfall', description: 'Falls, cascades and rivers' },
  { id: 'see', label: 'Sightseeing', icon: 'viewer', description: 'Viewpoints, landmarks and tours' },
  { id: 'photo', label: 'Photography', icon: 'camera', description: 'Big views and golden hour' },
  { id: 'swim', label: 'Swimming', icon: 'swim', description: 'Beaches, lakes and swimming holes' },
];

/**
 * The collection whose parks suit each of the first six interests, curated in
 * admin. The rest match through the parks' own NPS tags (INTEREST_TAGS).
 */
export const INTEREST_COLLECTIONS: Partial<Record<InterestId, string>> = {
  hike: 'big-hikes',
  dark: 'dark-sky-parks',
  wildlife: 'wildlife',
  water: 'water-days',
  drive: 'scenic-drives',
  quiet: 'under-the-radar',
};

/**
 * The NPS activity and topic names (lowercase) that mark a park as suiting
 * each of the newer interests. Only specific tags: "Hiking", "Birds" or
 * "Native American Heritage" sit on most national parks and would match
 * everything, so the first six stay on their curated collections.
 */
export const INTEREST_TAGS: Partial<Record<InterestId, readonly string[]>> = {
  camp: ['camping', 'backcountry camping', 'car or front country camping', 'rv camping', 'group camping', 'canoe or kayak camping'],
  history: [
    'civil war', 'american revolution', 'american revolutionary war', 'forts', 'battlefields', 'presidents',
    'african american heritage', 'ruins', 'living history', 'reenactments', 'military', 'wars and conflicts',
    'historic weapons demonstration',
  ],
  rocks: ['caves, caverns and karst', 'caving', 'volcanoes', 'canyons and canyonlands', 'geothermal', 'hot springs', 'dunes'],
  climb: ['climbing', 'rock climbing', 'mountain climbing', 'ice climbing', 'canyoneering'],
  snow: ['skiing', 'cross-country skiing', 'downhill skiing', 'snowshoeing', 'snow play', 'snowmobiling', 'snow tubing'],
  fish: ['fishing', 'fly fishing', 'freshwater fishing', 'saltwater fishing'],
  bike: ['biking', 'road biking', 'mountain biking'],
  birds: ['birdwatching'],
  horse: ['horseback riding', 'horse trekking'],
  falls: ['waterfalls'],
  photo: ['photography', 'scenic views'],
  see: ['scenic views', 'boat tour', 'bus/shuttle guided tour'],
  swim: ['swimming', 'freshwater swimming', 'saltwater swimming'],
};

/**
 * Whether a park suits an interest: in its collection (bySlug: collection slug
 * to park codes), or tagged with one of its NPS activities or topics (tags:
 * the park's activity and topic names, lowercase).
 */
export function parkSuitsInterest(
  id: InterestId,
  parkCode: string,
  bySlug: Map<string, Set<string>>,
  tags?: Set<string>,
): boolean {
  const slug = INTEREST_COLLECTIONS[id];
  if (slug && bySlug.get(slug)?.has(parkCode)) return true;
  const want = INTEREST_TAGS[id];
  return !!(want && tags && want.some(t => tags.has(t)));
}

/** Parks in this collection are at their best from November to February. */
export const WINTER_COLLECTION = 'winter-ready';

/** GET and PUT /api/interests */
export interface UserInterests {
  /** null = never chosen, so use the suggestions. [] = chose none. */
  interests: InterestId[] | null;
  /** True once the one-time check-in card has been dismissed. */
  check_in_dismissed: boolean;
}

/** PUT /api/interests body. Needs at least one field; fields left out don't change. */
export interface UpdateUserInterests {
  interests?: InterestId[];
  check_in_dismissed?: true;
}

/** GET /api/interests/suggestions: based on the user's trips, strongest first, never saved. */
export interface InterestSuggestions {
  interests: InterestId[];
}
