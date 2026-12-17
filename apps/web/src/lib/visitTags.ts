import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { friendships, notifications, parks, userProfiles } from '@/lib/db/schema';
import { getBlockedIds } from '@/lib/blocks';
import { sendPushToUser } from '@/lib/push';

/** The trip's dates as they were when the tag went out, so the person tagged can log it with them. */
export interface TagTrip {
  start: string | null;
  end: string | null;
  start_exact: boolean;
  end_exact: boolean;
  precision: string | null;
}

interface TaggedVisit {
  id: number;
  clerk_user_id: string;
  park_code: string;
  visibility: string | null;
  is_bucket_list: boolean | null;
  companions: string[] | null;
  visited_date: Date | string | null;
  end_date: Date | string | null;
  visited_date_exact: boolean | null;
  end_date_exact: boolean | null;
  visited_date_precision: string | null;
}

const iso = (d: Date | string | null): string | null =>
  d == null ? null : typeof d === 'string' ? new Date(d).toISOString() : d.toISOString();

const isShared = (visibility: string | null | undefined) => (visibility ?? 'private').toLowerCase() !== 'private';

/**
 * Tells the people tagged on a visit, so they can log the trip themselves.
 * Only friends of the person who logged it hear about it, only once per visit,
 * and only once the visit isn't private. `before` is the visit as it was ahead
 * of an edit: the people already on a visit others could see were told then.
 * Run it in after(), so the push isn't cut off when the response returns.
 */
export async function notifyTaggedCompanions(
  visit: TaggedVisit,
  before?: { companions: string[] | null; visibility: string | null } | null,
): Promise<void> {
  if (visit.is_bucket_list || !isShared(visit.visibility)) return;
  const owner = visit.clerk_user_id;
  const already = before && isShared(before.visibility) ? new Set(before.companions ?? []) : new Set<string>();
  const candidates = [...new Set(visit.companions ?? [])].filter(id => id && id !== owner && !already.has(id));
  if (candidates.length === 0) return;

  const [friendRows, blocked, told] = await Promise.all([
    db
      .select({
        friend_id: sql<string>`CASE WHEN ${friendships.requester_id} = ${owner} THEN ${friendships.recipient_id} ELSE ${friendships.requester_id} END`,
      })
      .from(friendships)
      .where(and(
        eq(friendships.status, 'accepted'),
        or(
          and(eq(friendships.requester_id, owner), inArray(friendships.recipient_id, candidates)),
          and(eq(friendships.recipient_id, owner), inArray(friendships.requester_id, candidates)),
        ),
      )),
    getBlockedIds(owner),
    db
      .select({ recipient_id: notifications.recipient_id })
      .from(notifications)
      .where(and(eq(notifications.type, 'visit_tag'), eq(notifications.visit_id, visit.id), inArray(notifications.recipient_id, candidates))),
  ]);
  const friends = new Set(friendRows.map(r => r.friend_id));
  const skip = new Set([...blocked, ...told.map(r => r.recipient_id)]);
  const recipients = candidates.filter(id => friends.has(id) && !skip.has(id));
  if (recipients.length === 0) return;

  const trip: TagTrip = {
    start: iso(visit.visited_date),
    end: iso(visit.end_date),
    start_exact: visit.visited_date_exact !== false,
    end_exact: visit.end_date_exact !== false,
    precision: visit.visited_date_precision,
  };
  await db.insert(notifications).values(recipients.map(recipient_id => ({
    recipient_id,
    actor_id: owner,
    type: 'visit_tag',
    visit_id: visit.id,
    park_code: visit.park_code,
    metadata: { trip },
  })));

  const [[actor], [park]] = await Promise.all([
    db.select({ display_name: userProfiles.display_name, username: userProfiles.username }).from(userProfiles).where(eq(userProfiles.clerk_user_id, owner)),
    db.select({ name: parks.name }).from(parks).where(eq(parks.park_code, visit.park_code)),
  ]);
  const name = actor?.display_name || actor?.username || 'A friend';
  const where = park?.name ?? 'a park';
  await Promise.allSettled(recipients.map(id => sendPushToUser(
    id,
    { title: 'You were on this trip', body: `${name} tagged you at ${where}. Log it on your passport too?`, url: `/parks/${visit.park_code}` },
    'friend_visits',
  )));
}
