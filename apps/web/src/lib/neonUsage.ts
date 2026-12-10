// Database size from Neon's Management API, shared by the usage meters
// (/api/admin/usage) and the dashboard's "Needs attention" check.
//
// Neon's console "storage used" is `synthetic_storage_size`: all branches'
// data deduplicated via copy-on-write, plus retained history. Summing
// per-branch `logical_size` double-counts pages branches share, and
// pg_database_size() only sees this database's live pages on one branch.
// Since late 2026 the API has answered 0 for this project, so a 0 counts as
// "not reporting" and callers fall back to pg_database_size().

/** Fallback ceiling when Neon doesn't say. Update if the plan changes. */
export const NEON_LIMIT_BYTES = 0.5 * 1000 ** 3;

export type NeonUsage =
  | { ok: true; used: number; limit: number }
  | { ok: false; reason: 'no-key' | 'request-failed' | 'zero'; limit: number | null };

export async function getNeonUsage(): Promise<NeonUsage> {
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
    if (typeof project.synthetic_storage_size !== 'number' || project.synthetic_storage_size <= 0) {
      return { ok: false, reason: 'zero', limit };
    }
    return { ok: true, used: project.synthetic_storage_size, limit: limit ?? NEON_LIMIT_BYTES };
  } catch {
    return { ok: false, reason: 'request-failed', limit: null };
  }
}
