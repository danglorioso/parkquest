const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

/**
 * Adds a park you haven't been to to your bucket list, or takes it off.
 * Only for parks without a dated visit: the DELETE removes every row for the
 * park, so a visited park must never get here.
 */
export async function setBucketListed(token: string, parkCode: string, on: boolean): Promise<boolean> {
  try {
    const res = on
      ? await fetch(`${BASE}/api/visits`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ park_code: parkCode, is_bucket_list: true }),
        })
      : await fetch(`${BASE}/api/visits?park_code=${encodeURIComponent(parkCode)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
    return res.ok;
  } catch {
    return false;
  }
}
