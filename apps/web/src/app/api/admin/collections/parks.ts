import { inArray, sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';
import { collectionParks, collections, parks } from '@/lib/db/schema';

/** Returns the codes that aren't in the parks table. */
export async function unknownParkCodes(codes: string[]): Promise<string[]> {
  if (codes.length === 0) return [];
  const rows = await db
    .select({ park_code: parks.park_code })
    .from(parks)
    .where(inArray(parks.park_code, codes));
  const known = new Set(rows.map((r) => r.park_code));
  return codes.filter((code) => !known.has(code));
}

/**
 * Adds parks, in order, to the collection that matches `where`. It looks up the
 * collection's id in SQL, so it can run in the same batch that creates it.
 */
export function insertParks(where: SQL, codes: string[]) {
  return db.execute(sql`
    INSERT INTO ${collectionParks} (collection_id, park_code, sort_order)
    SELECT ${collections.id}, code, position::int
    FROM ${collections},
      jsonb_array_elements_text(${JSON.stringify(codes)}::jsonb) WITH ORDINALITY AS t(code, position)
    WHERE ${where}
  `);
}
