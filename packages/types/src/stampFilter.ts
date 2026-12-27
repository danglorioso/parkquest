// The passport's stamps, on your own page and on other people's: every park
// they've been to, with a filter for the National Parks or everything else
// (Dan, Dec 27). Shared by the app and the web.

export type StampFilter = 'all' | 'national' | 'other';

interface Kind { is_national_park: boolean }

/**
 * The filter's choices with their counts, or null when there's only one kind
 * of stamp and nothing to pick between. "Other areas" and not "Park Areas":
 * the passport's Park Areas number counts the National Parks too.
 */
export function stampFilterOptions(stamps: Kind[]): { key: StampFilter; label: string; count: number }[] | null {
  const national = stamps.filter((s) => s.is_national_park).length;
  const other = stamps.length - national;
  if (!national || !other) return null;
  return [
    { key: 'all', label: 'All', count: stamps.length },
    { key: 'national', label: 'National Parks', count: national },
    { key: 'other', label: 'Other areas', count: other },
  ];
}

export function filterStamps<T extends Kind>(stamps: T[], filter: StampFilter): T[] {
  if (filter === 'all') return stamps;
  return stamps.filter((s) => s.is_national_park === (filter === 'national'));
}

/** What kind of park a name says it is: "Cape Cod National Seashore" → "National Seashore". */
export function parkKind(name: string): string {
  const m = /\s((?:National|International) (?!Parks?\b|and State\b).+)$/.exec(name);
  return m ? m[1] : 'National Park';
}
