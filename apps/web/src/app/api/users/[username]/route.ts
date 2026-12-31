import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { eq, count, countDistinct, and, or, isNotNull, sql, desc } from 'drizzle-orm';
import { visitDatePrecision } from '@/lib/visitDates';
import { blurredPhotos } from '@/lib/blurredPhoto';
import { extractPhotoUrls } from '@/lib/photoCleanup';
import { db } from '@/lib/db';
import { userProfiles, visits, friendships, parks, userBadges, posts } from '@/lib/db/schema';
import { getBadgeDisplayMap } from '@/lib/badgeDefs';
import { getBlockedIds } from '@/lib/blocks';
import { getFavorites } from '@/lib/favorites';
import { postLinkId } from '@/lib/postLinks';
import { isPrivateProfile } from '@/lib/profileAccess';
import { profileFields } from '@/lib/profileFields';
import { canSeeVisit } from '@/lib/visitAccess';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { userId: viewerId } = await auth();
    const { username } = await params;
    const BADGE_MAP = await getBadgeDisplayMap();

    const [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.username, username))
      .limit(1);

    if (!profile) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const targetId = profile.clerk_user_id;
    const isOwnProfile = viewerId === targetId;
    const isOtherUser = !isOwnProfile && !!viewerId;

    // A block severs visibility in both directions — treat the profile as
    // gone entirely rather than leaking its existence to either party.
    if (isOtherUser) {
      const blockedIds = await getBlockedIds(viewerId!);
      if (blockedIds.includes(targetId)) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
    }

    // Run all queries in parallel
    const [
      [visitCountRow],
      [parksTotalRow],
      [areasVisitedRow],
      [areasTotalRow],
      [friendCountRow],
      allVisitsRaw,
      earnedBadges,
      recentPosts,
      friendshipRows,
      viewerFriends,
      targetFriends,
      isPrivate,
      allFavorites,
    ] = await Promise.all([
      // Distinct park_code, scoped to National Parks (the curated list) — not
      // a raw visit-log count, which double-counts repeat visits and would
      // include every park designation with no distinction.
      db.select({ count: countDistinct(visits.park_code) })
        .from(visits)
        .innerJoin(parks, eq(parks.park_code, visits.park_code))
        .where(and(
          eq(visits.clerk_user_id, targetId),
          eq(visits.is_bucket_list, false),
          isNotNull(visits.visited_date),
          eq(parks.is_national_park, true),
        )),
      db.select({ count: count() }).from(parks).where(eq(parks.is_national_park, true)),
      // Same shape, but every NPS area regardless of designation — mirrors
      // the mobile passport's own "NPS AREAS" stat (parkScopes.all).
      db.select({ count: countDistinct(visits.park_code) })
        .from(visits)
        .innerJoin(parks, eq(parks.park_code, visits.park_code))
        .where(and(
          eq(visits.clerk_user_id, targetId),
          eq(visits.is_bucket_list, false),
          isNotNull(visits.visited_date),
        )),
      db.select({ count: count() }).from(parks),
      db.select({ count: count() }).from(friendships).where(and(
        or(eq(friendships.requester_id, targetId), eq(friendships.recipient_id, targetId)),
        eq(friendships.status, 'accepted'),
      )),
      db.select({
        id:           visits.id,
        park_code:    parks.park_code,
        name:         parks.name,
        states:       parks.states,
        latitude:     parks.latitude,
        longitude:    parks.longitude,
        image_url:    parks.image_url,
        is_national_park: parks.is_national_park,
        visited_date: visits.visited_date,
        visited_date_precision: visitDatePrecision,
        is_bucket_list: visits.is_bucket_list,
        visibility:   visits.visibility,
        title:        visits.title,
        notes:        visits.notes,
        rating:       visits.rating,
        activities:   visits.activities,
      })
        .from(visits)
        .innerJoin(parks, eq(visits.park_code, parks.park_code))
        .where(eq(visits.clerk_user_id, targetId))
        .orderBy(sql`${visits.visited_date} desc nulls last`),
      db.select({ badge_id: userBadges.badge_id, earned_at: userBadges.earned_at })
        .from(userBadges)
        .where(eq(userBadges.clerk_user_id, targetId))
        .orderBy(userBadges.earned_at),
      db.select({
        id:                   posts.id,
        link_id:              postLinkId,
        caption:              posts.caption,
        photos:               posts.photos,
        park_code:            posts.park_code,
        park_name:            parks.name,
        badge_id:             posts.badge_id,
        quoted_post_id:       posts.quoted_post_id,
        visit_id:             posts.visit_id,
        visit_visibility:     visits.visibility,
        post_visibility:      posts.visibility,
        created_at:           posts.created_at,
        clerk_user_id:        posts.clerk_user_id,
        username:             userProfiles.username,
        display_name:         userProfiles.display_name,
        avatar_url:           userProfiles.avatar_url,
        like_count:           sql<number>`(SELECT COUNT(*)::int FROM likes WHERE likes.post_id = ${posts.id})`,
        comment_count:        sql<number>`(SELECT COUNT(*)::int FROM comments WHERE comments.post_id = ${posts.id})`,
        liked_by_me:          viewerId
          ? sql<boolean>`EXISTS(SELECT 1 FROM likes WHERE likes.post_id = ${posts.id} AND likes.user_id = ${viewerId})`
          : sql<boolean>`false`,
        visit_date:           visits.visited_date,
        visit_date_precision: visitDatePrecision,
        visit_rating:         visits.rating,
        visit_activities:     visits.activities,
        visit_weather:        visits.weather_conditions,
        visit_crowd:          visits.crowd,
        visit_difficulty:     visits.difficulty,
        visit_companion_count: sql<number>`COALESCE(jsonb_array_length(${visits.companions}), 0)`,
        visit_companion_names: sql<Array<{user_id: string; username: string; display_name: string | null; avatar_url: string | null}> | null>`(SELECT json_agg(json_build_object('user_id', up.clerk_user_id, 'username', up.username, 'display_name', up.display_name, 'avatar_url', up.avatar_url)) FROM user_profiles up WHERE up.clerk_user_id = ANY(SELECT jsonb_array_elements_text(${visits.companions})))`,
        visit_highlight:      visits.highlight,
        visit_title:          visits.title,
        // An attached GPX hike, drawn as the post's route slide.
        visit_distance_meters:       visits.distance_meters,
        visit_duration_seconds:      visits.duration_seconds,
        visit_elevation_gain_meters: visits.elevation_gain_meters,
        visit_route_polyline:        visits.route_polyline,
        visit_external_source:       visits.external_source,
      })
        .from(posts)
        .leftJoin(parks, eq(posts.park_code, parks.park_code))
        .leftJoin(visits, eq(posts.visit_id, visits.id))
        .leftJoin(userProfiles, eq(posts.clerk_user_id, userProfiles.clerk_user_id))
        .where(eq(posts.clerk_user_id, targetId))
        .orderBy(desc(posts.created_at))
        .limit(20),
      // Friendship row between viewer and target
      isOtherUser
        ? db.select().from(friendships).where(or(
            and(eq(friendships.requester_id, viewerId!), eq(friendships.recipient_id, targetId)),
            and(eq(friendships.requester_id, targetId), eq(friendships.recipient_id, viewerId!)),
          )).limit(1)
        : Promise.resolve([] as typeof friendships.$inferSelect[]),
      // Viewer's accepted friends (for mutual count)
      isOtherUser
        ? db.select({
            friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${viewerId} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
          }).from(friendships).where(and(
            or(eq(friendships.requester_id, viewerId!), eq(friendships.recipient_id, viewerId!)),
            eq(friendships.status, 'accepted'),
          ))
        : Promise.resolve([] as { friend_id: string }[]),
      // Target's accepted friends
      isOtherUser
        ? db.select({
            friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${targetId} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
          }).from(friendships).where(and(
            or(eq(friendships.requester_id, targetId), eq(friendships.recipient_id, targetId)),
            eq(friendships.status, 'accepted'),
          ))
        : Promise.resolve([] as { friend_id: string }[]),
      isPrivateProfile(targetId),
      // Extra to a profile: a problem here leaves them out instead of failing it.
      getFavorites(targetId).catch(() => []),
    ]);

    // Resolve friendship status
    let friendship_status: 'none' | 'pending_sent' | 'pending_received' | 'accepted' = 'none';
    let friendship_id: number | null = null;
    const existing = friendshipRows[0];
    if (existing) {
      friendship_id = existing.id;
      if (existing.status === 'accepted') {
        friendship_status = 'accepted';
      } else if (existing.status === 'pending') {
        friendship_status = existing.requester_id === viewerId ? 'pending_sent' : 'pending_received';
      }
    }

    // Mutual friends
    const viewerSet = new Set(viewerFriends.map((r) => r.friend_id));
    const mutual_friends = targetFriends.filter((r) => viewerSet.has(r.friend_id)).length;

    // Visibility rules for journal entries
    const isFriend = friendship_status === 'accepted';
    const isLocked = isPrivate && !isOwnProfile && !isFriend;
    const canSeeFriends = isOwnProfile || isFriend;
    const canSeePrivate = isOwnProfile;

    // Derive visit subsets
    const actualVisits = allVisitsRaw.filter((v) => !v.is_bucket_list && v.visited_date);
    const bucketList   = allVisitsRaw.filter((v) => v.is_bucket_list);

    const statesVisited = new Set<string>();
    for (const v of actualVisits) {
      for (const s of v.states.split(',').map((s) => s.trim()).filter(Boolean)) {
        statesVisited.add(s);
      }
    }

    // The map, stamps and journal only include visits the viewer can see. The
    // totals above count every visit. A locked profile has none of them, and no
    // badges or posts.
    const visitedParks = actualVisits.filter((v) =>
      !isLocked && canSeeVisit(v.visibility, { isOwner: isOwnProfile, isFriend })
    );

    // Their favorites, only the parks with a visit the viewer can see. The ones
    // left out aren't counted anywhere, so a hidden visit stays hidden.
    const seenCodes = new Set(visitedParks.map((v) => v.park_code));
    const favorites = allFavorites.filter((f) => seenCodes.has(f.park_code));

    const journal = visitedParks.map((v) => ({
      visit_id:     v.id,
      visited_date: v.visited_date,
      visited_date_precision: v.visited_date_precision,
      park_code:    v.park_code,
      park_name:    v.name,
      states:       v.states,
      title:        v.title,
      notes:        v.notes,
      rating:       v.rating,
      activities:   v.activities,
      visibility:   v.visibility,
      redacted:     false,
    }));

    // Badges with metadata, most recent first
    const badges = (isLocked ? [] : earnedBadges).map((b) => ({
      badge_id:    b.badge_id,
      earned_at:   b.earned_at,
      name:        BADGE_MAP.get(b.badge_id)?.name ?? b.badge_id,
      emoji:       BADGE_MAP.get(b.badge_id)?.emoji ?? '🏅',
      tier:        BADGE_MAP.get(b.badge_id)?.tier ?? 'bronze',
      colors:      BADGE_MAP.get(b.badge_id)?.colors ?? null,
      level:       BADGE_MAP.get(b.badge_id)?.level ?? null,
      color_family: BADGE_MAP.get(b.badge_id)?.color_family ?? null,
      icon:        BADGE_MAP.get(b.badge_id)?.icon ?? null,
      description: BADGE_MAP.get(b.badge_id)?.description ?? null,
    })).reverse();

    // Filter posts by visibility: visit posts defer to the linked visit's
    // visibility, all other posts (badge/quote/plain) use their own
    const visiblePosts = recentPosts
      .filter((p) => {
        if (isLocked) return false;
        const vis = p.visit_visibility ?? p.post_visibility ?? 'public';
        if (canSeePrivate) return true;
        if (vis === 'private') return false;
        if (vis === 'friends') return canSeeFriends;
        return true; // public
      })
      .map((p) => ({
        id:                   p.id,
        link_id:              viewerId ? p.link_id : null,
        caption:              p.caption,
        visit_id:             p.visit_id,
        photos:               !viewerId ? blurredPhotos(p.id, p.photos)
          : Array.isArray(p.photos) ? extractPhotoUrls(p.photos)
          : null,
        park_code:            p.park_code,
        park_name:            p.park_name,
        badge_id:             p.badge_id,
        quoted_post_id:       p.quoted_post_id,
        quoted_post:          null,
        created_at:           p.created_at,
        clerk_user_id:        p.clerk_user_id,
        username:             p.username,
        display_name:         p.display_name,
        avatar_url:           p.avatar_url,
        like_count:           p.like_count,
        comment_count:        p.comment_count,
        liked_by_me:          p.liked_by_me,
        is_friend_post:       true,
        visit_date:           p.visit_date ? p.visit_date.toISOString() : null,
        visit_rating:         p.visit_rating,
        visit_activities:     p.visit_activities,
        visit_weather:        p.visit_weather,
        visit_crowd:          p.visit_crowd,
        visit_difficulty:     p.visit_difficulty,
        visit_companion_count: p.visit_companion_count,
        visit_companion_names: viewerId ? p.visit_companion_names : null,
        visit_highlight:      p.visit_highlight,
        visit_title:          p.visit_title,
        visit_distance_meters:       p.visit_distance_meters,
        visit_duration_seconds:      p.visit_duration_seconds,
        visit_elevation_gain_meters: p.visit_elevation_gain_meters,
        visit_route_polyline:        p.visit_route_polyline,
        visit_external_source:       p.visit_external_source,
      }));

    return NextResponse.json({
      ...profileFields(profile, isOwnProfile),
      parks_visited:     visitCountRow.count,
      parks_total:       parksTotalRow.count,
      areas_visited:     areasVisitedRow.count,
      areas_total:       areasTotalRow.count,
      states_visited:    statesVisited.size,
      bucket_list_count: bucketList.length,
      friend_count:      friendCountRow.count,
      badges,
      friendship_status,
      friendship_id,
      mutual_friends,
      is_own_profile:    isOwnProfile,
      is_locked:         isLocked,
      recent_visits:     visitedParks.slice(0, 6),
      visited_parks:     visitedParks,
      favorites,
      recent_posts:      visiblePosts,
      journal,
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}
