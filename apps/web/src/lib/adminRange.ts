// The admin pages' date range (v2.1 redesign, session 41). Kept apart from
// lib/adminDashboard.ts so client components can use it without pulling in
// the database.

export type AdminRange = '7d' | '30d' | '90d' | 'all';

export const ADMIN_RANGES: { key: AdminRange; label: string; days: number | null }[] = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: 'all', label: 'All time', days: null },
];

export function parseAdminRange(v: string | undefined | null): AdminRange {
  return ADMIN_RANGES.some(r => r.key === v) ? (v as AdminRange) : '30d';
}
