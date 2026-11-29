export type InterestId = 'hike' | 'dark' | 'wildlife' | 'water' | 'drive' | 'quiet';

export interface Interest {
  id: InterestId;
  label: string;
  /** Name of the line icon. */
  icon: string;
}

/** The six interests people can pick, in display order. */
export const INTERESTS: readonly Interest[] = [
  { id: 'hike', label: 'Big hikes', icon: 'boot' },
  { id: 'dark', label: 'Dark skies', icon: 'sparkles' },
  { id: 'wildlife', label: 'Wildlife', icon: 'bison' },
  { id: 'water', label: 'Lakes & coast', icon: 'waves' },
  { id: 'drive', label: 'Scenic drives', icon: 'car' },
  { id: 'quiet', label: 'Fewer crowds', icon: 'person' },
];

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
