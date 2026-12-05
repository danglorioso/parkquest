// How you rank among ParkQuest explorers, for Your stats (v3 redesign; Dan,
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
