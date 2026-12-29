import { NextResponse, after } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { userLimit } from '@/lib/rateLimit';
import { eq, and, sql } from 'drizzle-orm';
import { parseDatePrecision, visitDatePrecision } from '@/lib/visitDates';
import { db } from '@/lib/db';
import { visits, parks } from '@/lib/db/schema';
import { notifyTaggedCompanions } from '@/lib/visitTags';
import { cleanVisitFields, isVisibility } from '@/lib/inputs';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const visitId = Number(id);
    if (isNaN(visitId)) return NextResponse.json({ error: 'Invalid visit ID' }, { status: 400 });

    const [visit] = await db
      .select({
        id: visits.id,
        park_code: visits.park_code,
        park_name: parks.name,
        visited_date: visits.visited_date,
        end_date: visits.end_date,
        visited_date_exact: visits.visited_date_exact,
        end_date_exact: visits.end_date_exact,
        visited_date_precision: visitDatePrecision,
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
        // The visit's own post, if it has one. A stamp from onboarding or Add
        // past trips has none until it's shared as a post (v2.1 redesign).
        post_id: sql<number | null>`(
          SELECT p.id FROM posts p
          WHERE p.visit_id = ${visits.id} AND p.clerk_user_id = ${userId}
          ORDER BY p.created_at DESC LIMIT 1
        )`,
      })
      .from(visits)
      .leftJoin(parks, eq(visits.park_code, parks.park_code))
      .where(and(eq(visits.id, visitId), eq(visits.clerk_user_id, userId)))
      .limit(1);

    if (!visit) return NextResponse.json({ error: 'Visit not found' }, { status: 404 });
    return NextResponse.json(visit);
  } catch (error) {
    console.error('Error fetching visit:', error);
    return NextResponse.json({ error: 'Failed to fetch visit' }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'visit');
    if (limited) return limited;

    const { id } = await params;
    const visitId = Number(id);
    if (isNaN(visitId)) return NextResponse.json({ error: 'Invalid visit ID' }, { status: 400 });

    const body = cleanVisitFields(await req.json());
    if (body.visibility !== undefined && !isVisibility(body.visibility)) {
      return NextResponse.json({ error: 'Invalid visibility' }, { status: 400 });
    }
    const set: Record<string, unknown> = { updated_at: new Date() };
    if (body.park_code !== undefined && body.park_code) {
      // One visit per user per park — reject moving onto a park that already has one
      const clash = await db
        .select({ id: visits.id })
        .from(visits)
        .where(and(eq(visits.clerk_user_id, userId), eq(visits.park_code, body.park_code)))
        .limit(1);
      if (clash.length > 0 && clash[0].id !== visitId) {
        return NextResponse.json(
          { error: 'You already have a visit logged for that park' },
          { status: 409 }
        );
      }
      set.park_code = body.park_code;
    }
    if (body.visited_date !== undefined) set.visited_date = body.visited_date ? new Date(body.visited_date) : null;
    if (body.end_date !== undefined) set.end_date = body.end_date ? new Date(body.end_date) : null;
    if (body.visited_date_exact !== undefined) set.visited_date_exact = body.visited_date_exact;
    // A new date drops a year-only precision unless it's sent again.
    if (body.visited_date !== undefined || body.visited_date_precision !== undefined) {
      set.visited_date_precision = parseDatePrecision(body.visited_date_precision);
      if (set.visited_date_precision) set.visited_date_exact = false;
    }
    if (body.end_date_exact !== undefined) set.end_date_exact = body.end_date_exact;
    if (body.rating !== undefined) set.rating = body.rating;
    if (body.crowd !== undefined) set.crowd = body.crowd;
    if (body.difficulty !== undefined) set.difficulty = body.difficulty;
    if (body.weather_conditions !== undefined) set.weather_conditions = body.weather_conditions;
    if (body.activities !== undefined) set.activities = body.activities;
    if (body.companions !== undefined) set.companions = body.companions;
    if (body.would_return !== undefined) set.would_return = body.would_return;
    if (body.highlight !== undefined) set.highlight = body.highlight;
    if (body.title !== undefined) set.title = body.title;
    if (body.notes !== undefined) set.notes = body.notes;
    if (body.photos !== undefined) set.photos = body.photos;
    if (body.cover_photo !== undefined) set.cover_photo = body.cover_photo;
    if (body.visibility !== undefined) set.visibility = body.visibility;
    if (body.distance_meters !== undefined) set.distance_meters = body.distance_meters;
    if (body.duration_seconds !== undefined) set.duration_seconds = body.duration_seconds;
    if (body.elevation_gain_meters !== undefined) set.elevation_gain_meters = body.elevation_gain_meters;
    if (body.route_polyline !== undefined) set.route_polyline = body.route_polyline;
    if (body.external_source !== undefined) set.external_source = body.external_source;
    if (body.external_activity_id !== undefined) set.external_activity_id = body.external_activity_id;

    // Who was tagged, and who could see it, before this edit: people newly
    // tagged on a visit others can see hear about it (lib/visitTags.ts).
    const touchesTags = body.companions !== undefined || body.visibility !== undefined;
    const [before] = touchesTags
      ? await db.select({ companions: visits.companions, visibility: visits.visibility }).from(visits)
          .where(and(eq(visits.id, visitId), eq(visits.clerk_user_id, userId))).limit(1)
      : [];

    const updated = await db
      .update(visits)
      .set(set as Partial<typeof visits.$inferInsert>)
      .where(and(eq(visits.id, visitId), eq(visits.clerk_user_id, userId)))
      .returning();

    if (updated.length === 0) return NextResponse.json({ error: 'Visit not found' }, { status: 404 });
    if (touchesTags) {
      after(() => notifyTaggedCompanions(updated[0], before ?? null).catch(err => console.error('[visit tags]', err)));
    }
    return NextResponse.json({ message: 'Visit updated', visit: updated[0] });
  } catch (error) {
    console.error('Error updating visit:', error);
    return NextResponse.json({ error: 'Failed to update visit' }, { status: 500 });
  }
}
