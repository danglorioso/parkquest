import { NextResponse, after } from 'next/server';
import { parseDatePrecision, visitDatePrecision } from '@/lib/visitDates';
import { db } from '@/lib/db';
import { visits, parks, friendships, notifications, posts, favoriteParks } from '@/lib/db/schema';
import { auth } from '@clerk/nextjs/server';
import { userLimit } from '@/lib/rateLimit';
import { eq, and, desc, inArray, or, sql } from 'drizzle-orm';
import { deleteR2PhotosForUser, extractPhotoUrls } from '@/lib/photoCleanup';
import { ensureUserProfile } from '@/lib/ensureUserProfile';
import { revokeUnqualifiedBadges } from '@/lib/badgeRevocation';
import { notifyTaggedCompanions } from '@/lib/visitTags';
import { cleanVisitFields, isVisibility } from '@/lib/inputs';

async function notifyFriendsOfVisit(userId: string, visitId: number, park_code: string) {
  const friends = await db
    .select({
      friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${userId} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
    })
    .from(friendships)
    .where(
      and(
        or(eq(friendships.requester_id, userId), eq(friendships.recipient_id, userId)),
        eq(friendships.status, 'accepted')
      )
    );
  if (friends.length === 0) return;
  await db.insert(notifications).values(
    friends.map(({ friend_id }) => ({
      recipient_id: friend_id,
      actor_id: userId,
      type: 'visit_logged' as const,
      visit_id: visitId,
      park_code,
    }))
  );
}

export async function GET() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userVisits = await db
      .select({
        id: visits.id,
        park_code: visits.park_code,
        park_name: parks.name,
        park_image_url: parks.image_url,
        states: parks.states,
        latitude: parks.latitude,
        longitude: parks.longitude,
        stamp_glyph: parks.stamp_glyph,
        // The v2.1 redesign's Stamps tab shows National Parks only.
        is_national_park: parks.is_national_park,
        // The You page's journal filters by park type (v2.1 redesign).
        designation: parks.designation,
        visited_date: visits.visited_date,
        end_date: visits.end_date,
        visited_date_exact: visits.visited_date_exact,
        end_date_exact: visits.end_date_exact,
        visited_date_precision: visitDatePrecision,
        is_bucket_list: visits.is_bucket_list,
        rating: visits.rating,
        crowd: visits.crowd,
        difficulty: visits.difficulty,
        weather_conditions: visits.weather_conditions,
        activities: visits.activities,
        companions: visits.companions,
        would_return: visits.would_return,
        highlight: visits.highlight,
        title: visits.title,
        notes: visits.notes,
        photos: visits.photos,
        cover_photo: visits.cover_photo,
        visibility: visits.visibility,
        distance_meters: visits.distance_meters,
        duration_seconds: visits.duration_seconds,
        elevation_gain_meters: visits.elevation_gain_meters,
        route_polyline: visits.route_polyline,
        external_source: visits.external_source,
        external_activity_id: visits.external_activity_id,
        created_at: visits.created_at,
      })
      .from(visits)
      .leftJoin(parks, eq(visits.park_code, parks.park_code))
      .where(eq(visits.clerk_user_id, userId))
      .orderBy(desc(visits.visited_date));

    return NextResponse.json(userVisits);
  } catch (error) {
    console.error('Error fetching visits:', error);
    return NextResponse.json({ error: 'Failed to fetch visits' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const limited = userLimit(userId, 'visit');
    if (limited) return limited;
    await ensureUserProfile(userId);

    const body = cleanVisitFields(await request.json());
    const {
      park_code, is_bucket_list, visited_date, end_date, visited_date_exact, end_date_exact, visited_date_precision,
      rating, crowd, difficulty, weather_conditions, activities,
      companions, would_return, highlight, title, notes, photos, cover_photo, visibility,
      distance_meters, duration_seconds, elevation_gain_meters,
      route_polyline, external_source, external_activity_id,
    } = body;

    if (!park_code) {
      return NextResponse.json({ error: 'Park code is required' }, { status: 400 });
    }

    const isBucketList = is_bucket_list === true;
    const visitDate = visited_date ? new Date(visited_date) : (isBucketList ? null : new Date());
    const endDate = end_date ? new Date(end_date) : null;
    // 'year' = only the year is known (Add past trips): never an exact day.
    const visitDatePrecisionValue = parseDatePrecision(visited_date_precision);
    const visitDateExact = visitDatePrecisionValue ? false : visited_date_exact !== false;
    const endDateExact = end_date_exact !== false;
    const visitVisibility = isVisibility(visibility) ? visibility : 'private';

    const existingVisit = await db
      .select()
      .from(visits)
      .where(and(eq(visits.clerk_user_id, userId), eq(visits.park_code, park_code)))
      .limit(1);

    if (existingVisit.length > 0) {
      const existing = existingVisit[0];
      if (isBucketList && !existing.is_bucket_list) {
        const updated = await db
          .update(visits)
          .set({
            is_bucket_list: true,
            visited_date: null as unknown as Date, end_date: null as unknown as Date,
            visited_date_exact: true, end_date_exact: true, visited_date_precision: null,
          })
          .where(eq(visits.id, existing.id))
          .returning();
        return NextResponse.json({ message: 'Park added to bucket list', visit: updated[0] });
      }
      if (!isBucketList) {
        const updated = await db
          .update(visits)
          .set({
            is_bucket_list: false,
            // A bucket-listed park becomes a visit: it was logged now, not when
            // it went on the list.
            ...(existing.is_bucket_list && { created_at: new Date() }),
            visited_date: visitDate as Date,
            end_date: endDate as Date,
            visited_date_exact: visitDateExact,
            end_date_exact: endDateExact,
            visited_date_precision: visitDatePrecisionValue,
            rating: rating !== undefined ? rating : existing.rating,
            crowd: crowd !== undefined ? crowd : existing.crowd,
            difficulty: difficulty !== undefined ? difficulty : existing.difficulty,
            weather_conditions: weather_conditions !== undefined ? weather_conditions : existing.weather_conditions,
            activities: activities !== undefined ? activities : existing.activities,
            companions: companions !== undefined ? companions : existing.companions,
            would_return: would_return !== undefined ? would_return : existing.would_return,
            highlight: highlight !== undefined ? highlight : existing.highlight,
            title: title !== undefined ? title : existing.title,
            notes: notes !== undefined ? notes : existing.notes,
            photos: photos !== undefined ? photos : existing.photos,
            cover_photo: cover_photo !== undefined ? cover_photo : existing.cover_photo,
            visibility: visitVisibility,
            distance_meters: distance_meters !== undefined ? distance_meters : existing.distance_meters,
            duration_seconds: duration_seconds !== undefined ? duration_seconds : existing.duration_seconds,
            elevation_gain_meters: elevation_gain_meters !== undefined ? elevation_gain_meters : existing.elevation_gain_meters,
            route_polyline: route_polyline !== undefined ? route_polyline : existing.route_polyline,
            external_source: external_source !== undefined ? external_source : existing.external_source,
            external_activity_id: external_activity_id !== undefined ? external_activity_id : existing.external_activity_id,
            updated_at: new Date(),
          })
          .where(eq(visits.id, existing.id))
          .returning();
        const wasConverted = existing.is_bucket_list;
        if (wasConverted && visitVisibility !== 'private') {
          notifyFriendsOfVisit(userId, existing.id, park_code).catch(() => {});
        }
        // A bucket-list stamp had nobody tagged, and nobody could see it.
        const before = existing.is_bucket_list ? null : { companions: existing.companions, visibility: existing.visibility };
        after(() => notifyTaggedCompanions(updated[0], before).catch(err => console.error('[visit tags]', err)));
        return NextResponse.json({
          message: wasConverted ? 'Park marked as visited' : 'Visit updated',
          visit: updated[0],
        });
      }
      return NextResponse.json({ message: 'Park already in bucket list', visit: existing });
    }

    const newVisit = await db
      .insert(visits)
      .values({
        clerk_user_id: userId,
        park_code,
        visited_date: visitDate as any,
        end_date: endDate as Date | null,
        visited_date_exact: visitDateExact,
        end_date_exact: endDateExact,
        visited_date_precision: visitDatePrecisionValue,
        is_bucket_list: isBucketList,
        rating: rating || null,
        crowd: crowd || null,
        difficulty: difficulty || null,
        weather_conditions: weather_conditions || null,
        activities: activities || null,
        companions: companions || null,
        would_return: would_return || null,
        highlight: highlight || null,
        title: title || null,
        notes: notes || null,
        photos: photos || null,
        cover_photo: cover_photo || null,
        visibility: isBucketList ? 'private' : visitVisibility,
        distance_meters: distance_meters || null,
        duration_seconds: duration_seconds || null,
        elevation_gain_meters: elevation_gain_meters || null,
        route_polyline: route_polyline || null,
        external_source: external_source || null,
        external_activity_id: external_activity_id || null,
      })
      .returning();

    if (!isBucketList && visitVisibility !== 'private') {
      notifyFriendsOfVisit(userId, newVisit[0].id, park_code).catch(() => {});
    }
    after(() => notifyTaggedCompanions(newVisit[0]).catch(err => console.error('[visit tags]', err)));

    return NextResponse.json({
      message: isBucketList ? 'Park added to bucket list' : 'Park marked as visited',
      visit: newVisit[0],
    });
  } catch (error) {
    console.error('Error marking park as visited:', error);
    return NextResponse.json({ error: 'Failed to mark park as visited' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const park_code = searchParams.get('park_code');
    // Set when this delete is really a "move this visit to a different park" step
    // (edit flow deletes the old park_code row after re-creating it under the new
    // one, reusing the same photos) — a true delete-this-entry action never sets it.
    const skipPhotoCleanup = searchParams.get('skip_photo_cleanup') === '1';

    if (!park_code) {
      return NextResponse.json({ error: 'Park code is required' }, { status: 400 });
    }

    // POST keeps one visit per user and park, but the schema doesn't enforce
    // that, so everything below handles any number of rows.
    const visitsToDelete = and(eq(visits.clerk_user_id, userId), eq(visits.park_code, park_code));
    const linkedPosts = inArray(posts.visit_id, db.select({ id: visits.id }).from(visits).where(visitsToDelete));

    if (skipPhotoCleanup) {
      // A park move, not a delete: the post stays and keeps the visit's
      // visibility. Both steps are one transaction.
      await db.batch([
        db
          .update(posts)
          .set({
            visibility: sql`COALESCE((SELECT v.visibility FROM visits v WHERE v.id = ${posts.visit_id}), ${posts.visibility})`,
          })
          .where(linkedPosts),
        db.delete(visits).where(visitsToDelete),
      ]);
    } else {
      // A real delete takes its posts out of the feed (Dan, Dec 20). A post
      // with no caption and no photos is only the "visited this park" post
      // that logging made, so it goes with the visit. A post with the
      // member's own words or photos stays, but only they can see it now that
      // the visit it reported is gone. Before this, both kept the visit's
      // visibility and stayed public, with no park photo and no visit behind
      // them.
      const postIsEmpty = sql`COALESCE(btrim(${posts.caption}), '') = '' AND CASE WHEN jsonb_typeof(${posts.photos}) = 'array' THEN jsonb_array_length(${posts.photos}) = 0 ELSE true END`;

      const [doomed, keptPosts] = await Promise.all([
        db
          .select({ photos: visits.photos, cover_photo: visits.cover_photo })
          .from(visits)
          .where(visitsToDelete),
        db
          .select({ photos: posts.photos })
          .from(posts)
          .where(and(linkedPosts, sql`NOT (${postIsEmpty})`)),
      ]);

      await db.batch([
        db.delete(posts).where(and(linkedPosts, postIsEmpty)),
        db.update(posts).set({ visibility: 'private' }).where(linkedPosts),
        db.delete(visits).where(visitsToDelete),
        // Not been there anymore, so it leaves their favorites too.
        db.delete(favoriteParks).where(and(eq(favoriteParks.clerk_user_id, userId), eq(favoriteParks.park_code, park_code))),
      ]);

      // The visits' photos, except any a kept post still shows (posts reuse
      // their visit's photo URLs).
      const stillShown = new Set(keptPosts.flatMap(p => extractPhotoUrls(p.photos)));
      const urls = doomed
        .flatMap(v => [...extractPhotoUrls(v.photos), ...(v.cover_photo ? [v.cover_photo] : [])])
        .filter(url => !stillShown.has(url));
      if (urls.length > 0) {
        after(() => deleteR2PhotosForUser(urls, userId).catch(e => console.error('Visit photo cleanup failed:', e)));
      }
    }

    // Deleting a visit only ever shrinks a user's stats, so this only needs to
    // check for badges they've now dropped below — the award side still runs
    // lazily on the next GET /api/badges.
    await revokeUnqualifiedBadges(userId).catch(e => console.error('Badge revocation check failed:', e));

    return NextResponse.json({ message: 'Visit removed successfully' });
  } catch (error) {
    console.error('Error removing visit:', error);
    return NextResponse.json({ error: 'Failed to remove visit' }, { status: 500 });
  }
}
