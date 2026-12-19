import { db } from '@/lib/db';
import { parks } from '@/lib/db/schema';

// Which park codes exist, so park routes that fetch from NPS only do it for
// parks we have.
//
// Kept in memory for a few minutes per server instance: one small query, not
// one per request. A park added in admin shows up once the list refreshes.

const FORMAT = /^[a-z0-9]{2,10}$/;
const REFRESH_MS = 10 * 60_000;
/** A code that isn't in the list reloads it at most this often, so a new park works soon. */
const RECHECK_MS = 60_000;

let known: { codes: Set<string>; at: number } | null = null;
let loading: Promise<Set<string>> | null = null;

async function load(): Promise<Set<string>> {
  loading ??= db.select({ code: parks.park_code }).from(parks)
    .then(rows => {
      const codes = new Set(rows.map(r => r.code));
      known = { codes, at: Date.now() };
      return codes;
    })
    .finally(() => { loading = null; });
  return loading;
}

export async function isParkCode(code: string): Promise<boolean> {
  if (!FORMAT.test(code)) return false;
  const age = known ? Date.now() - known.at : Infinity;
  if (age > REFRESH_MS) return (await load()).has(code);
  if (known!.codes.has(code)) return true;
  return age > RECHECK_MS ? (await load()).has(code) : false;
}
