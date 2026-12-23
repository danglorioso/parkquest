// Server-only: loads what the badge engine needs for one person (see
// computeStats in badges.ts, which stays import-safe for client components).

import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { visits, parks, collections, collectionParks } from '@/lib/db/schema';
import { computeStats, type CollectionParks, type UserStats } from '@/lib/badges';

/** A person's visits, with the date fields the day and season rules read. */
export function loadBadgeVisits(userId: string) {
  return db
    .select({
      park_code: visits.park_code,
      is_bucket_list: visits.is_bucket_list,
      visited_date: visits.visited_date,
      end_date: visits.end_date,
      visited_date_exact: visits.visited_date_exact,
      visited_date_precision: visits.visited_date_precision,
      end_date_exact: visits.end_date_exact,
    })
    .from(visits)
    .where(eq(visits.clerk_user_id, userId));
}

/** Every collection's parks, by slug, hidden ones too: a badge can be made
    ready before its collection shows on Explore. */
export async function loadCollectionParks(): Promise<CollectionParks[]> {
  const rows = await db
    .select({ slug: collections.slug, park_code: collectionParks.park_code })
    .from(collections)
    .innerJoin(collectionParks, eq(collectionParks.collection_id, collections.id))
    .orderBy(asc(collections.id), asc(collectionParks.sort_order));
  const bySlug = new Map<string, string[]>();
  rows.forEach(r => {
    if (!bySlug.has(r.slug)) bySlug.set(r.slug, []);
    bySlug.get(r.slug)!.push(r.park_code);
  });
  return [...bySlug].map(([slug, parkCodes]) => ({ slug, parkCodes }));
}

/** The parks columns computeStats needs. */
export function loadBadgeParks() {
  return db.select({
    park_code: parks.park_code, name: parks.name, states: parks.states,
    is_national_park: parks.is_national_park, designation: parks.designation,
  }).from(parks);
}

export type BadgeParkRow = Awaited<ReturnType<typeof loadBadgeParks>>[number];

/** Badge stats for one person, loading everything. */
export async function loadBadgeStats(userId: string): Promise<UserStats> {
  const [userVisits, allParks, cols] = await Promise.all([loadBadgeVisits(userId), loadBadgeParks(), loadCollectionParks()]);
  return computeStats(userVisits, allParks, cols);
}
