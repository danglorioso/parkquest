import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { eq, count, countDistinct, and, or, isNotNull, sql, inArray } from 'drizzle-orm';
import { visitDatePrecision } from '@/lib/visitDates';
import { db } from '@/lib/db';
import { userProfiles, visits, friendships, parks, userBadges } from '@/lib/db/schema';
import { getBadgeDisplayMap } from '@/lib/badgeDefs';
import { getBlockedIds } from '@/lib/blocks';
import { getFavorites } from '@/lib/favorites';
import { isPrivateProfile } from '@/lib/profileAccess';
import { profileFields } from '@/lib/profileFields';
import { canSeeVisit } from '@/lib/visitAccess';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId: viewerId } = await auth();
    if (!viewerId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { userId } = await params;
    const BADGE_MAP = await getBadgeDisplayMap();

    const [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.clerk_user_id, userId))
      .limit(1);

    if (!profile) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const isOwnProfile = viewerId === userId;
    const isOtherUser = !isOwnProfile;

    // A block severs visibility in both directions — treat the profile as
    // gone entirely rather than leaking its existence to either party.
    if (isOtherUser) {
      const blockedIds = await getBlockedIds(viewerId);
      if (blockedIds.includes(userId)) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
    }

    const friendIdsOf = (who: string) => db
      .select({
        friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${who} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
      })
      .from(friendships)
      .where(and(
        or(eq(friendships.requester_id, who), eq(friendships.recipient_id, who)),
        eq(friendships.status, 'accepted'),
      ));

    const [[visitStats], [parksTotalRow], [friendCountRow], earnedBadges, allVisitsRaw, friendshipRows, isPrivate, [areasRow], viewerFriends, targetFriends, allFavorites] = await Promise.all([
      // Distinct park_code, scoped to National Parks (the curated list) — not
      // a raw visit-log count, which double-counts repeat visits and would
      // include every park designation with no distinction.
      db
        .select({ count: countDistinct(visits.park_code) })
        .from(visits)
        .innerJoin(parks, eq(parks.park_code, visits.park_code))
        .where(sql`${visits.clerk_user_id} = ${userId} AND ${visits.is_bucket_list} = false AND ${visits.visited_date} IS NOT NULL AND ${parks.is_national_park} = true`),
      db.select({ count: count() }).from(parks).where(eq(parks.is_national_park, true)),
      db.select({ count: count() }).from(friendships).where(
        and(
          or(eq(friendships.requester_id, userId), eq(friendships.recipient_id, userId)),
          eq(friendships.status, 'accepted')
        )
      ),
      db
        .select({ badge_id: userBadges.badge_id, earned_at: userBadges.earned_at })
        .from(userBadges)
        .where(eq(userBadges.clerk_user_id, userId))
        .orderBy(userBadges.earned_at),
      db
        .select({
          visit_id:     visits.id,
          park_code:    parks.park_code,
          park_name:    parks.name,
          states:       parks.states,
          latitude:     parks.latitude,
          longitude:    parks.longitude,
          stamp_glyph:  parks.stamp_glyph,
          is_national_park: parks.is_national_park,
          image_url:    parks.image_url,
          visited_date: visits.visited_date,
          visited_date_precision: visitDatePrecision,
          title:        visits.title,
          notes:        visits.notes,
          rating:       visits.rating,
          activities:   visits.activities,
          visibility:   visits.visibility,
        })
        .from(visits)
        .innerJoin(parks, eq(visits.park_code, parks.park_code))
        .where(and(
          eq(visits.clerk_user_id, userId),
          eq(visits.is_bucket_list, false),
          isNotNull(visits.visited_date),
        ))
        .orderBy(sql`${visits.visited_date} desc nulls last`),
      isOtherUser
        ? db.select().from(friendships).where(or(
            and(eq(friendships.requester_id, viewerId), eq(friendships.recipient_id, userId)),
            and(eq(friendships.requester_id, userId), eq(friendships.recipient_id, viewerId)),
          )).limit(1)
        : Promise.resolve([] as typeof friendships.$inferSelect[]),
      isPrivateProfile(userId),
      // Park Areas: every designation, distinct parks.
      db
        .select({ count: countDistinct(visits.park_code) })
        .from(visits)
        .where(sql`${visits.clerk_user_id} = ${userId} AND ${visits.is_bucket_list} = false AND ${visits.visited_date} IS NOT NULL`),
      // Friends in common, for "Friends with Maya R. and 1 other".
      isOtherUser ? friendIdsOf(viewerId) : Promise.resolve([] as { friend_id: string }[]),
      isOtherUser ? friendIdsOf(userId) : Promise.resolve([] as { friend_id: string }[]),
      // Extra to a profile: a problem here leaves them out instead of failing it.
      getFavorites(userId).catch(() => []),
    ]);

    const viewerFriendSet = new Set(viewerFriends.map((r) => r.friend_id));
    const mutualIds = targetFriends.map((r) => r.friend_id).filter((fid) => viewerFriendSet.has(fid));
    // All of them: the line opens a list. The faces and name use the first few.
    const mutualPreview = mutualIds.length > 0
      ? await db
          .select({
            clerk_user_id: userProfiles.clerk_user_id,
            username:      userProfiles.username,
            display_name:  userProfiles.display_name,
            avatar_url:    userProfiles.avatar_url,
          })
          .from(userProfiles)
          .where(inArray(userProfiles.clerk_user_id, mutualIds))
          .orderBy(userProfiles.display_name, userProfiles.username)
      : [];

    let friendship_status: 'none' | 'pending_sent' | 'pending_received' | 'accepted' = 'none';
    const existing = friendshipRows[0];
    if (existing) {
      if (existing.status === 'accepted') {
        friendship_status = 'accepted';
      } else if (existing.status === 'pending') {
        friendship_status = existing.requester_id === viewerId ? 'pending_sent' : 'pending_received';
      }
    }

    const isFriend = friendship_status === 'accepted';
    const isLocked = isPrivate && !isOwnProfile && !isFriend;

    // The map, stamps and journal only include visits the viewer can see. The
    // totals count every visit. A locked profile has none of them, and no badges.
    const visibleVisits = allVisitsRaw.filter((v) =>
      !isLocked && canSeeVisit(v.visibility, { isOwner: isOwnProfile, isFriend })
    );

    // National Parks with stamps the viewer can't see any visit to, by what
    // hides them (lib/hiddenStamps in @parkquest/types words the Stamps tab):
    // 'friends' if any visit to the park is set to Friends, else 'private'.
    const visibleParks = new Set(visibleVisits.filter((v) => v.is_national_park).map((v) => v.park_code));
    const hiddenFriends = new Set<string>();
    const hiddenPrivate = new Set<string>();
    if (!isLocked) {
      for (const v of allVisitsRaw) {
        if (!v.is_national_park || visibleParks.has(v.park_code)) continue;
        (v.visibility === 'friends' ? hiddenFriends : hiddenPrivate).add(v.park_code);
      }
      for (const code of hiddenFriends) hiddenPrivate.delete(code);
    }

    // Their favorites, only the parks with a visit the viewer can see. The ones
    // left out aren't counted anywhere, so a hidden visit stays hidden.
    const seenCodes = new Set(visibleVisits.map((v) => v.park_code));
    const favorites = allFavorites.filter((f) => seenCodes.has(f.park_code));

    const journal = visibleVisits.map((v) => ({
      visit_id:     v.visit_id,
      visited_date: v.visited_date,
      visited_date_precision: v.visited_date_precision,
      park_code:    v.park_code,
      park_name:    v.park_name,
      title:        v.title,
      notes:        v.notes,
      rating:       v.rating,
      activities:   v.activities,
      visibility:   v.visibility,
      redacted:     false,
    }));

    const badges = (isLocked ? [] : earnedBadges).map((b) => ({
      badge_id:  b.badge_id,
      earned_at: b.earned_at,
      name:      BADGE_MAP.get(b.badge_id)?.name ?? b.badge_id,
      emoji:     BADGE_MAP.get(b.badge_id)?.emoji ?? '🏅',
      tier:      BADGE_MAP.get(b.badge_id)?.tier ?? 'bronze',
      colors:    BADGE_MAP.get(b.badge_id)?.colors ?? null,
      level:     BADGE_MAP.get(b.badge_id)?.level ?? null,
      color_family: BADGE_MAP.get(b.badge_id)?.color_family ?? null,
      icon:      BADGE_MAP.get(b.badge_id)?.icon ?? null,
      description: BADGE_MAP.get(b.badge_id)?.description ?? null,
    })).reverse();

    return NextResponse.json({
      ...profileFields(profile, isOwnProfile),
      parks_visited: visitStats.count,
      parks_total: parksTotalRow.count,
      areas_visited: areasRow.count,
      // v2.1 redesign: a private profile the viewer isn't friends with. Only
      // the passport totals come back for it.
      is_locked: isLocked,
      mutual_friends: mutualPreview.length,
      mutual_preview: mutualPreview,
      friend_count: friendCountRow.count,
      friendship_status,
      badges,
      hidden_stamps: { friends: hiddenFriends.size, private: hiddenPrivate.size },
      visited_parks: visibleVisits.map((v) => ({
        park_code:    v.park_code,
        name:         v.park_name,
        states:       v.states,
        latitude:     v.latitude,
        longitude:    v.longitude,
        stamp_glyph:  v.stamp_glyph,
        is_national_park: v.is_national_park,
        image_url:    v.image_url,
        visited_date: v.visited_date,
        visited_date_precision: v.visited_date_precision,
      })),
      favorites,
      journal,
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}
