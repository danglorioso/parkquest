/**
 * How to pick a greeting. The first kind with a match wins: context, special,
 * season, time, then default. Use 'fun' now and then, only when the match would
 * have been time or default. Show at most one new greeting per app open, and
 * never the same one two days in a row. Move to the next kind if that leaves
 * nothing. The default can repeat, so there's always a greeting.
 */
export type GreetingKind = 'context' | 'special' | 'season' | 'time' | 'fun' | 'default';

/** Every condition that's set must be true. Dates and times are the person's local time. */
export interface GreetingConditions {
  /** in_park is worked out on the device, so the person's location isn't sent. */
  situation?: 'in_park' | 'just_back' | 'trip_soon' | 'near_milestone';
  occasion?: 'joined_anniversary' | 'first_stamp_anniversary';
  /** 'MM-DD' every year, or 'YYYY-MM-DD' once. */
  dates?: string[];
  /** 1-12. */
  months?: number[];
  /** From the first hour up to, but not including, the second (0-23). [22, 4] runs past midnight. */
  hours?: [from: number, to: number];
  /** Only on web, where there's room for a first name. */
  web_only?: true;
}

/** GET /api/greetings returns { greetings: Greeting[] }. */
export interface Greeting {
  id: number;
  /**
   * May include these placeholders. Skip the line if a value is missing. On
   * iPhone, also skip it if it's over 28 characters once filled in.
   * - {first_name}
   * - {park}: the short name ("Zion"). It's the park for the line's situation or
   *   occasion, or one from their bucket list if the line has neither.
   * - {days}: until the trip, with the unit ("12 days", "1 day"). Missing on the
   *   day itself.
   * - {badge}: the badge they're one park away from.
   * - {to_go}: National Parks they haven't visited. Missing at 0.
   */
  text: string;
  kind: GreetingKind;
  conditions: GreetingConditions;
}
