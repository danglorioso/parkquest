// Orders for the journal, on the You tab and the full journal page.

/** By when the trip was, or by when it was logged; newest first. */
export type JournalSort = 'visited' | 'logged';

interface Dated { visited_date: string | null; created_at: string | null }

export const byVisitDate = (a: Dated, b: Dated) =>
  (b.visited_date ?? '').localeCompare(a.visited_date ?? '');

/** Trips logged at the same moment (Add past trips) go newest trip first. */
export const byLoggedDate = (a: Dated, b: Dated) =>
  (b.created_at ?? '').localeCompare(a.created_at ?? '') || byVisitDate(a, b);
