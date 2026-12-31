// The admin pages' date range (v2.1 redesign, session 41). Kept apart from
// lib/adminDashboard.ts so client components can use it without pulling in
// the database.

/**
 * Today is on every page (Dan, Dec 19), not just the dashboard: since
 * midnight Eastern, with no prior period. The dashboard's cards compare it
 * with yesterday by now.
 */
export type AdminRange = 'today' | '7d' | '30d' | '90d' | 'all';
/** The dashboard's range: the same list now that every page has Today. */
export type DashboardRange = AdminRange;

export const ADMIN_RANGES: { key: AdminRange; label: string; days: number | null }[] = [
  { key: 'today', label: 'Today', days: 1 },
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: 'all', label: 'All time', days: null },
];

export const DASHBOARD_RANGES = ADMIN_RANGES;

export function parseAdminRange(v: string | undefined | null): AdminRange {
  return ADMIN_RANGES.some(r => r.key === v) ? (v as AdminRange) : '30d';
}

/** The dashboard opens on Today (Dan, Dec 30); the other pages on 30 days. */
export function parseDashboardRange(v: string | undefined | null): DashboardRange {
  return parseAdminRange(v || 'today');
}
