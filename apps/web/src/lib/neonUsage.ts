import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

// Database size from Neon's Management API, shared by the usage meters
// (/api/admin/usage) and the dashboard's "Needs attention" check.
//
// Neon's console "storage used" is `synthetic_storage_size`: all branches'
// data deduplicated via copy-on-write, plus retained history. Summing
// per-branch `logical_size` double-counts pages branches share, and
// pg_database_size() only sees this database's live pages on one branch.
// Since late 2026 the API has answered 0 for synthetic_storage_size on this
// project (Dec 25: on production too, not only previews), so the meter fell
// back to pg_database_size() and said "approximate" everywhere. The free
// plan's limit is per branch (branch_logical_size_limit_bytes), so when the
// synthetic size is 0 this reads the primary branch's own logical_size,
// which is what that limit measures. Only when that's missing too do
// callers fall back to pg_database_size().

/** Fallback ceiling when Neon doesn't say. Update if the plan changes. */
export const NEON_LIMIT_BYTES = 1024 ** 3;

// Paid plans have no storage allowance: every GB is billed. For them Neon
// sends a technical ceiling as the limit (16 TiB on Launch), which says nothing
// about the plan. Price as of December 2026: neon.com/pricing.
const NO_ALLOWANCE_BYTES = 1000 ** 4;
const STORAGE_PRICE_PER_GB = 0.35;

/** What to say instead of "x of y" when the plan has no storage allowance, or null when it has one. */
export function storageNote(used: number, limit: number): string | null {
  if (limit < NO_ALLOWANCE_BYTES) return null;
  const cost = (used / 1000 ** 3) * STORAGE_PRICE_PER_GB;
  return `${cost < 0.01 ? 'Under $0.01' : `About $${cost.toFixed(2)}`} a month · No limit on this plan (Free includes 1 GB)`;
}

export type NeonUsage =
  | { ok: true; used: number; limit: number }
  | { ok: false; reason: 'no-key' | 'request-failed' | 'zero'; limit: number | null };

export async function getNeonUsage(): Promise<NeonUsage> {
  const usage = await usageFromApi();
  if (usage.ok) return usage;
  // Neon's API couldn't say, so ask the database itself. Every database on the
  // branch, added up, comes within about 2% of the branch's logical_size.
  console.warn(`Neon usage API gave no size (${usage.reason}); using the database's own.`);
  try {
    const res = await db.execute(sql`SELECT SUM(pg_database_size(oid))::float8 AS bytes FROM pg_database`);
    const bytes = Number((res.rows[0] as { bytes: number } | undefined)?.bytes);
    if (bytes > 0) return { ok: true, used: bytes, limit: usage.limit ?? NEON_LIMIT_BYTES };
  } catch { /* Report the API's reason. */ }
  return usage;
}

async function usageFromApi(): Promise<NeonUsage> {
  const apiKey = process.env.NEON_API_KEY;
  const projectId = process.env.NEON_PROJECT_ID;
  if (!apiKey || !projectId) return { ok: false, reason: 'no-key', limit: null };

  try {
    const res = await fetch(`https://console.neon.tech/api/v2/projects/${projectId}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, reason: 'request-failed', limit: null };
    const { project } = await res.json() as {
      project: { synthetic_storage_size?: number; branch_logical_size_limit_bytes?: number };
    };
    const limit = project.branch_logical_size_limit_bytes ?? null;
    if (typeof project.synthetic_storage_size === 'number' && project.synthetic_storage_size > 0) {
      return { ok: true, used: project.synthetic_storage_size, limit: limit ?? NEON_LIMIT_BYTES };
    }
    const primary = await primaryBranchSize(projectId, apiKey);
    if (primary) return { ok: true, used: primary, limit: limit ?? NEON_LIMIT_BYTES };
    return { ok: false, reason: 'zero', limit };
  } catch {
    return { ok: false, reason: 'request-failed', limit: null };
  }
}

/** The primary (production) branch's logical size in bytes, or null. */
async function primaryBranchSize(projectId: string, apiKey: string): Promise<number | null> {
  try {
    const res = await fetch(`https://console.neon.tech/api/v2/projects/${projectId}/branches`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const { branches } = await res.json() as {
      branches?: { primary?: boolean; default?: boolean; logical_size?: number }[];
    };
    const main = branches?.find(b => b.default) ?? branches?.find(b => b.primary);
    return typeof main?.logical_size === 'number' && main.logical_size > 0 ? main.logical_size : null;
  } catch {
    return null;
  }
}
