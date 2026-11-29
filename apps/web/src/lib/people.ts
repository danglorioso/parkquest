import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type {
  BadgeDef,
  FriendshipStatus,
  ParkStatus,
  PassportTotals,
  PersonBadge,
  PersonProfile,
  PersonStamp,
  PersonSummary,
} from '@parkquest/types';
import { db } from '@/lib/db';
import { friendships, parks, userBadges, userProfiles, visits } from '@/lib/db/schema';
import { getBadgeDisplayMap } from '@/lib/badgeDefs';
import { getBlockedIds } from '@/lib/blocks';
import { isPrivateProfile } from '@/lib/profileAccess';
import { canSeeVisit } from '@/lib/visitAccess';

const MUTUAL_FRIENDS_PREVIEW = 3;

/** Everything someone has logged, newest visit first. */
const getVisits = (userId: string) =>
  db
    .select({
      park_code: visits.park_code,
      name: parks.name,
      states: parks.states,
      is_national_park: sql<boolean>`COALESCE(${parks.is_national_park}, false)`,
      stamp_glyph: parks.stamp_glyph,
      image_url: parks.image_url,
      visited_date: visits.visited_date,
      visited_date_exact: visits.visited_date_exact,
      visibility: visits.visibility,
      is_bucket_list: visits.is_bucket_list,
    })
    .from(visits)
    .innerJoin(parks, eq(parks.park_code, visits.park_code))
    .where(eq(visits.clerk_user_id, userId))
    .orderBy(sql`${visits.visited_date} DESC NULLS LAST`, desc(visits.id));

type VisitRow = Awaited<ReturnType<typeof getVisits>>[number];

const isLoggedVisit = (v: VisitRow) => !v.is_bucket_list && v.visited_date !== null;

/** Earned badges that still exist, newest first. */
async function getEarnedBadges(userId: string, defs: Map<string, BadgeDef>) {
  const rows = await db
    .select({ badge_id: userBadges.badge_id, earned_at: userBadges.earned_at })
    .from(userBadges)
    .where(eq(userBadges.clerk_user_id, userId))
    .orderBy(sql`${userBadges.earned_at} DESC NULLS LAST`, asc(userBadges.badge_id));
  return rows.flatMap(({ badge_id, earned_at }) => {
    const def = defs.get(badge_id);
    return def ? [{ ...def, earned_at: earned_at?.toISOString() ?? null }] : [];
  });
}

function getTotals(rows: VisitRow[], badges: number): PassportTotals {
  const logged = rows.filter(isLoggedVisit);
  return {
    parks: new Set(logged.filter((v) => v.is_national_park).map((v) => v.park_code)).size,
    areas: new Set(logged.map((v) => v.park_code)).size,
    badges,
  };
}

/** One stamp per park, from visits sorted newest first. */
function getStamps(visible: VisitRow[], yourVisits: VisitRow[]): PersonStamp[] {
  const yourStatus = new Map<string, ParkStatus>();
  for (const v of yourVisits) {
    if (isLoggedVisit(v)) yourStatus.set(v.park_code, 'visited');
    else if (v.is_bucket_list && !yourStatus.has(v.park_code)) yourStatus.set(v.park_code, 'bucket_list');
  }

  const stamps = new Map<string, PersonStamp>();
  for (const v of visible) {
    const stamp = stamps.get(v.park_code);
    if (stamp) {
      stamp.visit_count += 1;
      continue;
    }
    stamps.set(v.park_code, {
      park_code: v.park_code,
      name: v.name,
      states: v.states,
      is_national_park: v.is_national_park,
      stamp_glyph: v.stamp_glyph,
      image_url: v.image_url,
      visited_date: v.visited_date!.toISOString(),
      visited_date_exact: v.visited_date_exact,
      visit_count: 1,
      your_status: yourStatus.get(v.park_code) ?? 'unvisited',
    });
  }
  return [...stamps.values()];
}

async function getFriendIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({ requester_id: friendships.requester_id, recipient_id: friendships.recipient_id })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(eq(friendships.requester_id, userId), eq(friendships.recipient_id, userId))
      )
    );
  return rows.map((r) => (r.requester_id === userId ? r.recipient_id : r.requester_id));
}

/** People who are friends with both, without anyone the viewer has a block with. */
async function getMutualFriends(viewerId: string, ownerId: string, blockedIds: string[]): Promise<PersonSummary[]> {
  const [yours, theirs] = await Promise.all([getFriendIds(viewerId), getFriendIds(ownerId)]);
  const ids = yours.filter((id) => theirs.includes(id) && !blockedIds.includes(id));
  if (ids.length === 0) return [];
  return db
    .select({
      username: userProfiles.username,
      display_name: userProfiles.display_name,
      avatar_url: userProfiles.avatar_url,
    })
    .from(userProfiles)
    .where(inArray(userProfiles.clerk_user_id, ids))
    .orderBy(asc(sql`lower(COALESCE(NULLIF(trim(${userProfiles.display_name}), ''), ${userProfiles.username}))`));
}

async function getFriendship(
  viewerId: string,
  ownerId: string
): Promise<{ friendship_status: FriendshipStatus; friendship_id: number | null }> {
  const [row] = await db
    .select({ id: friendships.id, status: friendships.status, requester_id: friendships.requester_id })
    .from(friendships)
    .where(
      and(
        inArray(friendships.status, ['pending', 'accepted']),
        or(
          and(eq(friendships.requester_id, viewerId), eq(friendships.recipient_id, ownerId)),
          and(eq(friendships.requester_id, ownerId), eq(friendships.recipient_id, viewerId))
        )
      )
    )
    .orderBy(asc(friendships.status)) // accepted before pending
    .limit(1);

  if (!row) return { friendship_status: 'none', friendship_id: null };
  if (row.status === 'accepted') return { friendship_status: 'accepted', friendship_id: row.id };
  return {
    friendship_status: row.requester_id === viewerId ? 'pending_sent' : 'pending_received',
    friendship_id: row.id,
  };
}

/** Someone's profile as the viewer sees it, or null if there isn't one or there's a block. */
export async function getPersonProfile(username: string, viewerId: string | null): Promise<PersonProfile | null> {
  const [owner] = await db
    .select({
      id: userProfiles.clerk_user_id,
      username: userProfiles.username,
      display_name: userProfiles.display_name,
      avatar_url: userProfiles.avatar_url,
      is_admin: userProfiles.is_admin,
      created_at: userProfiles.created_at,
    })
    .from(userProfiles)
    .where(eq(userProfiles.username, username))
    .limit(1);
  if (!owner) return null;

  const blockedIds = viewerId ? await getBlockedIds(viewerId) : [];
  if (blockedIds.includes(owner.id)) return null;

  const badgeDefs = await getBadgeDisplayMap();
  const [theirVisits, theirBadges, [parkTotals]] = await Promise.all([
    getVisits(owner.id),
    getEarnedBadges(owner.id, badgeDefs),
    db
      .select({
        parks: sql<number>`(COUNT(*) FILTER (WHERE ${parks.is_national_park}))::int`,
        areas: sql<number>`COUNT(*)::int`,
      })
      .from(parks),
  ]);

  const card = {
    username: owner.username,
    display_name: owner.display_name,
    avatar_url: owner.avatar_url,
    is_admin: owner.is_admin,
    joined_at: owner.created_at?.toISOString() ?? null,
    totals: getTotals(theirVisits, theirBadges.length),
    parks_total: parkTotals.parks,
    areas_total: parkTotals.areas,
  };

  if (!viewerId) {
    return {
      ...card,
      is_own_profile: false,
      friendship_status: 'none',
      friendship_id: null,
      locked: 'signed_out',
    };
  }

  const isOwner = viewerId === owner.id;
  const [friendship, mutualFriends, isPrivate, yourVisits, yourBadges] = await Promise.all([
    isOwner ? { friendship_status: 'none' as const, friendship_id: null } : getFriendship(viewerId, owner.id),
    isOwner ? [] : getMutualFriends(viewerId, owner.id, blockedIds),
    isPrivateProfile(owner.id),
    isOwner ? theirVisits : getVisits(viewerId),
    isOwner ? theirBadges : getEarnedBadges(viewerId, badgeDefs),
  ]);
  const isFriend = friendship.friendship_status === 'accepted';

  const profile = {
    clerk_user_id: owner.id,
    ...card,
    is_own_profile: isOwner,
    ...friendship,
    ...(mutualFriends.length > 0 && {
      mutual_friends: mutualFriends.length,
      mutual_friends_preview: mutualFriends.slice(0, MUTUAL_FRIENDS_PREVIEW),
    }),
  };
  if (isPrivate && !isOwner && !isFriend) return { ...profile, locked: 'private' };

  const visible = theirVisits.filter((v) => isLoggedVisit(v) && canSeeVisit(v.visibility, { isOwner, isFriend }));
  const yourBadgeIds = new Set(yourBadges.map((b) => b.id));
  const badges: PersonBadge[] = theirBadges.map((b) => ({ ...b, you_have: yourBadgeIds.has(b.id) }));

  return {
    ...profile,
    locked: null,
    stamps: getStamps(visible, yourVisits),
    badges,
    ...(!isOwner && { your_totals: getTotals(yourVisits, yourBadges.length) }),
  };
}
