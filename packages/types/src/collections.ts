/**
 * 'parks' = a fixed list. 'near_you' = no saved parks: the client works them
 * out from the person's location, so it never goes to the server.
 */
export type CollectionKind = 'parks' | 'near_you';

/** GET /api/collections returns { collections: Collection[] }, in display order. */
export interface Collection {
  slug: string;
  name: string;
  /** Short line on the tile: "Certified dark skies". */
  subtitle: string;
  description: string;
  /** Name of the line icon. */
  icon: string;
  /** The tile's gradient, as hex colors. Also tints the placeholder banner. */
  color_start: string;
  color_end: string;
  /** null = use the placeholder banner. */
  banner_image: string | null;
  kind: CollectionKind;
  park_codes: string[];
}

export interface CollectionPark {
  park_code: string;
  name: string;
  states: string;
  designation: string | null;
  image_url: string | null;
}

/** GET /api/collections/[slug] returns { collection: CollectionDetail }. */
export interface CollectionDetail extends Collection {
  parks: CollectionPark[];
}

/** GET /api/admin/collections returns { collections: AdminCollection[] }, including hidden ones. */
export interface AdminCollection extends Collection {
  id: number;
  enabled: boolean;
  /** ISO time it shows on Explore, or null for as soon as it's on. */
  release_at: string | null;
  /** The days of the year it's on Explore, as MM-DD, both included. Both null = all year. */
  season_start: string | null;
  season_end: string | null;
  sort_order: number;
}

/**
 * Body for POST /api/admin/collections and PATCH /api/admin/collections/[id].
 * PATCH replaces every field, except release_at and the season when they're left out. The slug is set on creation and never changes.
 */
export type CollectionInput = Omit<AdminCollection, 'id' | 'slug' | 'release_at' | 'season_start' | 'season_end'> & {
  /** Leave it out to keep the current time. */
  release_at?: string | null;
  /** Leave both out to keep the current season. */
  season_start?: string | null;
  season_end?: string | null;
};
