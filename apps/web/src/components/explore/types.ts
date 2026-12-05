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
}
