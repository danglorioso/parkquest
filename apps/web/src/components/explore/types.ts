import type { DatePrecision } from "@parkquest/types";

// What the web Explore reads from /api/parks and /api/visits.

export interface ExplorePark {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  image_url: string | null;
  latitude?: string | null;
  longitude?: string | null;
  is_national_park?: boolean;
  designation?: string | null;
  /** A drawn stamp in place of the generated one, for the stamp lightbox. */
}

export interface ExploreVisit {
  id?: number;
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
  visited_date_precision?: DatePrecision;
  /** Photo URLs. */
  photos?: string[] | null;
  cover_photo?: string | null;
  // For the stamp lightbox's trips.
  end_date?: string | null;
  rating?: number | null;
  // For how well other parks fit you (packages/types/src/taste.ts).
  park_name?: string | null;
  would_return?: string | null;
  activities?: string[] | null;
  highlight?: string | null;
  notes?: string | null;
}
