import { and, asc, eq } from 'drizzle-orm';
import type { AdminCollection, Collection, CollectionDetail } from '@parkquest/types';
import { db } from '@/lib/db';
import { collectionParks, collections, parks } from '@/lib/db/schema';

const publicColumns = {
  slug: collections.slug,
  name: collections.name,
  subtitle: collections.subtitle,
  description: collections.description,
  icon: collections.icon,
  color_start: collections.color_start,
  color_end: collections.color_end,
  banner_image: collections.banner_image,
  kind: collections.kind,
};

const displayOrder = [asc(collections.sort_order), asc(collections.id)];

// Joining parks skips any saved code that's no longer a park.
async function parkCodesByCollection(): Promise<Map<number, string[]>> {
  const rows = await db
    .select({ id: collectionParks.collection_id, park_code: collectionParks.park_code })
    .from(collectionParks)
    .innerJoin(parks, eq(parks.park_code, collectionParks.park_code))
    .orderBy(asc(collectionParks.sort_order));

  const byId = new Map<number, string[]>();
  for (const { id, park_code } of rows) {
    const codes = byId.get(id);
    if (codes) codes.push(park_code);
    else byId.set(id, [park_code]);
  }
  return byId;
}

/** Visible collections, in display order. */
export async function getCollections(): Promise<Collection[]> {
  const [rows, parkCodes] = await Promise.all([
    db
      .select({ id: collections.id, ...publicColumns })
      .from(collections)
      .where(eq(collections.enabled, true))
      .orderBy(...displayOrder),
    parkCodesByCollection(),
  ]);
  return rows.map(({ id, ...row }) => ({ ...row, park_codes: parkCodes.get(id) ?? [] }));
}

/** Every collection, including hidden ones. For admins only. */
export async function getAdminCollections(): Promise<AdminCollection[]> {
  const [rows, parkCodes] = await Promise.all([
    db
      .select({
        id: collections.id,
        ...publicColumns,
        enabled: collections.enabled,
        sort_order: collections.sort_order,
      })
      .from(collections)
      .orderBy(...displayOrder),
    parkCodesByCollection(),
  ]);
  return rows.map((row) => ({ ...row, park_codes: parkCodes.get(row.id) ?? [] }));
}

/** One visible collection with its parks, or null if it doesn't exist or is hidden. */
export async function getCollection(slug: string): Promise<CollectionDetail | null> {
  const [found] = await db
    .select({ id: collections.id, ...publicColumns })
    .from(collections)
    .where(and(eq(collections.slug, slug), eq(collections.enabled, true)));
  if (!found) return null;

  const { id, ...collection } = found;
  const collectionParkRows = await db
    .select({
      park_code: parks.park_code,
      name: parks.name,
      states: parks.states,
      designation: parks.designation,
      image_url: parks.image_url,
    })
    .from(collectionParks)
    .innerJoin(parks, eq(parks.park_code, collectionParks.park_code))
    .where(eq(collectionParks.collection_id, id))
    .orderBy(asc(collectionParks.sort_order));

  return {
    ...collection,
    park_codes: collectionParkRows.map((p) => p.park_code),
    parks: collectionParkRows,
  };
}
