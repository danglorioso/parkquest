export type InterestId = 'hike' | 'dark' | 'wildlife' | 'water' | 'drive' | 'quiet';

export interface Interest {
  id: InterestId;
  label: string;
  /** Name of the line icon. */
  icon: string;
  /** One line under the label on the interests tiles. */
  description: string;
}

/** The six interests people can pick, in display order. */
export const INTERESTS: readonly Interest[] = [
  { id: 'hike', label: 'Big hikes', icon: 'boot', description: 'Summits, ridgelines, long days' },
  { id: 'dark', label: 'Dark skies', icon: 'sparkles', description: 'Stargazing and night skies' },
  { id: 'wildlife', label: 'Wildlife', icon: 'bison', description: 'Bison, bears, birds, whales' },
  { id: 'water', label: 'Lakes & coast', icon: 'waves', description: 'Lakes, rivers, coast, paddling' },
  { id: 'drive', label: 'Scenic drives', icon: 'car', description: 'Overlooks and road trips' },
  { id: 'quiet', label: 'Fewer crowds', icon: 'person', description: 'Quiet trails and solitude' },
];

/**
 * The collection whose parks suit each interest. Parks have no interest tags
 * of their own, so Picked for you matches interests through these lists
 * (edited in admin).
 */
export const INTEREST_COLLECTIONS: Record<InterestId, string> = {
  hike: 'big-hikes',
  dark: 'dark-sky-parks',
  wildlife: 'wildlife',
  water: 'water-days',
  drive: 'scenic-drives',
  quiet: 'under-the-radar',
};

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
