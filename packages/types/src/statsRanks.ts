// How you rank among ParkQuest explorers, for Your stats (v2.1 redesign; Dan,
// Dec 5). The user base is small, so nothing here says how many people there
// are: places only for the top three, otherwise a "top N%" band, and nothing
// below the top half.

export type RankMetric = 'parks' | 'areas' | 'states' | 'visits' | 'days' | 'badges';

export interface StatRank {
  metric: RankMetric;
  /** Your own count. */
  value: number;
  /** 1, 2 or 3 (ties share a place); null past third. */
  place: number | null;
  /** Past third: 5, 10, 25 or 50 ("Top 10%"). Null with a place or below the top half. */
  topPercent: number | null;
  /** Others share your count. */
  tied: boolean;
  /** How many more it takes to move up a place; null in first. */
  toNext: number | null;
}

export interface StatsRanks {
  /** Empty until there are enough explorers to rank, or before your first visit. */
  ranks: StatRank[];
  /** Parks you were the first on ParkQuest to log: a few names and the count. */
  firsts: { park_code: string; name: string }[];
  firstsCount: number;
  /** Your stamp the fewest explorers share, only when five or fewer have it. */
  rarest: { park_code: string; name: string; explorers: number } | null;
}

// ── Great now (Explore's "Great in late November", v2.1 redesign) ──────────────
// An interim stand-in for the per-park best-time score: this week's forecast
// and this month's usual crowds, per national park. The app does the ranking.

export interface GreatNowPark {
  park_code: string;
  /** Average forecast high and low this week, °F. */
  high: number;
  low: number;
  /** Average chance of rain or snow this week, 0–100. */
  rain: number;
  /** Snow anywhere in the forecast. */
  snow: boolean;
  /** This month's usual visitors as a share of the park's busiest month, 0–1; null when NPS has no counts. */
  crowd: number | null;
}

export interface GreatNow {
  /** The month the crowd shares are for, 0–11. */
  month: number;
  parks: GreatNowPark[];
}
