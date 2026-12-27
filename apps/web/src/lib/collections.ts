import { and, asc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import type { AdminCollection, Collection, CollectionDetail } from '@parkquest/types';
import { db } from '@/lib/db';
import { collectionParks, collections, parks } from '@/lib/db/schema';
import { inSeason } from '@/lib/season';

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

// On, and released: no release time, or one that has passed. release_at is
// stored as UTC without a time zone, so it's compared with now in UTC.
const visible = and(
  eq(collections.enabled, true),
  or(isNull(collections.release_at), lte(collections.release_at, sql`(now() at time zone 'utc')`)),
);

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

/** Collections on Explore today, in display order: visible and in season. */
export async function getCollections(): Promise<Collection[]> {
  const [rows, parkCodes] = await Promise.all([
    db
      .select({
        id: collections.id,
        season: { season_start: collections.season_start, season_end: collections.season_end },
        ...publicColumns,
      })
      .from(collections)
      .where(visible)
      .orderBy(...displayOrder),
    parkCodesByCollection(),
  ]);
  return rows.flatMap(({ id, season, ...row }) =>
    !season || inSeason(season) ? [{ ...row, park_codes: parkCodes.get(id) ?? [] }] : [],
  );
}

/** Every collection, including hidden ones. For admins only. */
export async function getAdminCollections(): Promise<AdminCollection[]> {
  const [rows, parkCodes] = await Promise.all([
    db
      .select({
        id: collections.id,
        ...publicColumns,
        enabled: collections.enabled,
        release_at: collections.release_at,
        season_start: collections.season_start,
        season_end: collections.season_end,
        sort_order: collections.sort_order,
      })
      .from(collections)
      .orderBy(...displayOrder),
    parkCodesByCollection(),
  ]);
  return rows.map((row) => ({
    ...row,
    release_at: row.release_at?.toISOString() ?? null,
    park_codes: parkCodes.get(row.id) ?? [],
  }));
}

/**
 * One visible collection with its parks, or null if it doesn't exist or is
 * hidden. It opens out of season too, so shared links work all year.
 */
export async function getCollection(slug: string): Promise<CollectionDetail | null> {
  const [found] = await db
    .select({ id: collections.id, ...publicColumns })
    .from(collections)
    .where(and(eq(collections.slug, slug), visible));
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
