import { sql } from 'drizzle-orm';
import type { AdminCollection } from '@parkquest/types';
import { db } from '@/lib/db';
import { getAdminCollections } from '@/lib/collections';

// v2.1 redesign admin Collections (session 43): every collection in Explore's
// order, with how far members have got through each, and the parks the
// editor's picker offers.

export interface CollectionProgress { started: number; finished: number }
export interface CollectionParkOption {
  park_code: string;
  name: string;
  states: string;
  designation: string | null;
  is_national_park: boolean;
  image_url: string | null;
}

export interface AdminCollectionsData {
  collections: (AdminCollection & CollectionProgress)[];
  parks: CollectionParkOption[];
  members: number;
}

export async function getAdminCollectionsData(): Promise<AdminCollectionsData> {
  const [list, progress, parks, members] = await Promise.all([
    getAdminCollections(),
    // A stamp is a logged visit (not a bucket-list save); parks that left the
    // parks table don't count toward a collection's total.
    db.execute(sql`
      WITH cp AS (
        SELECT cp.collection_id, cp.park_code FROM collection_parks cp JOIN parks p ON p.park_code = cp.park_code
      ),
      totals AS (SELECT collection_id, COUNT(*)::int AS total FROM cp GROUP BY 1),
      stamps AS (SELECT DISTINCT clerk_user_id, park_code FROM visits WHERE is_bucket_list = false AND visited_date IS NOT NULL),
      per AS (
        SELECT cp.collection_id, s.clerk_user_id, COUNT(*)::int AS n
        FROM cp JOIN stamps s ON s.park_code = cp.park_code
        GROUP BY 1, 2
      )
      SELECT per.collection_id AS id,
        COUNT(*)::int AS started,
        (COUNT(*) FILTER (WHERE per.n = t.total))::int AS finished
      FROM per JOIN totals t ON t.collection_id = per.collection_id
      GROUP BY 1
    `),
    db.execute(sql`
      SELECT park_code, name, COALESCE(states, '') AS states, designation, is_national_park, image_url
      FROM parks ORDER BY is_national_park DESC, name
    `),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM user_profiles`),
  ]);

  const byId = new Map((progress.rows as { id: number; started: number; finished: number }[]).map(r => [Number(r.id), r]));
  return {
    collections: list.map(c => ({ ...c, started: byId.get(c.id)?.started ?? 0, finished: byId.get(c.id)?.finished ?? 0 })),
    parks: (parks.rows as Record<string, unknown>[]).map(r => ({
      park_code: String(r.park_code),
      name: String(r.name),
      states: String(r.states ?? ''),
      designation: (r.designation as string | null) ?? null,
      is_national_park: !!r.is_national_park,
      image_url: (r.image_url as string | null) ?? null,
    })),
    members: Number((members.rows[0] as { n: number }).n),
  };
}
