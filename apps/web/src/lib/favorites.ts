import { and, asc, eq, sql } from 'drizzle-orm';
import { placeFavorite, type FavoritePark, type FavoritePlace } from '@parkquest/types';
import { db } from '@/lib/db';
import { favoriteParks, parks } from '@/lib/db/schema';

// Favorite parks (2.2): everyone's own ranked list. The order is about the
// park, not a visit, so repeat trips won't list one twice.

/** Whether `userId` has been to the park of the outer query (a bucket-list row doesn't count). */
const beenTo = (userId: string, parkCode: unknown) => sql`EXISTS (
  SELECT 1 FROM visits v
  WHERE v.clerk_user_id = ${userId} AND v.park_code = ${parkCode}
    AND v.is_bucket_list = false AND v.visited_date IS NOT NULL
)`;

/** Someone's whole list, best first. For anyone else, keep only the parks they can see a visit to. */
export function getFavorites(userId: string): Promise<FavoritePark[]> {
  return db
    .select({
      park_code: parks.park_code,
      name: parks.name,
      states: parks.states,
      image_url: parks.image_url,
      is_national_park: sql<boolean>`COALESCE(${parks.is_national_park}, false)`,
    })
    .from(favoriteParks)
    .innerJoin(parks, eq(parks.park_code, favoriteParks.park_code))
    .where(and(eq(favoriteParks.clerk_user_id, userId), beenTo(userId, favoriteParks.park_code)))
    .orderBy(asc(favoriteParks.position), asc(favoriteParks.park_code));
}

/** Adds a park to the list, or moves it. False if they haven't been there. */
export async function setFavorite(userId: string, parkCode: string, place: FavoritePlace): Promise<boolean> {
  const [[visited], rows] = await Promise.all([
    db.select({ code: parks.park_code }).from(parks).where(and(eq(parks.park_code, parkCode), beenTo(userId, parks.park_code))),
    db
      .select({ code: favoriteParks.park_code })
      .from(favoriteParks)
      .where(eq(favoriteParks.clerk_user_id, userId))
      .orderBy(asc(favoriteParks.position), asc(favoriteParks.park_code)),
  ]);
  if (!visited) return false;
  const order = placeFavorite(rows.map(r => r.code), parkCode, place);
  // One statement, so the list is never half reordered.
  await db.execute(sql`
    INSERT INTO favorite_parks (clerk_user_id, park_code, position)
    SELECT ${userId}, t.code, t.ord
    FROM jsonb_array_elements_text(${JSON.stringify(order)}::jsonb) WITH ORDINALITY AS t(code, ord)
    ON CONFLICT (clerk_user_id, park_code)
    DO UPDATE SET position = EXCLUDED.position, updated_at = NOW()
    WHERE favorite_parks.position <> EXCLUDED.position
  `);
  return true;
}

export async function removeFavorite(userId: string, parkCode: string): Promise<void> {
  await db
    .delete(favoriteParks)
    .where(and(eq(favoriteParks.clerk_user_id, userId), eq(favoriteParks.park_code, parkCode)));
}
