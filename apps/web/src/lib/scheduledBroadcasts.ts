import { and, asc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { Schedules, SchedulesApiError } from '@vercel/schedules';
import { db } from '@/lib/db';
import { scheduledBroadcasts, userProfiles } from '@/lib/db/schema';
import { deliverBroadcast, type Broadcast, type Filter, type Recipient } from '@/lib/broadcasts';

// Broadcasts with a time (admin › Broadcast). Each one is a row here plus a
// one-time Vercel schedule, which puts its ID on the `broadcasts` queue when
// it's due (/api/queues/broadcasts). Nothing checks the database on a timer,
// because that would keep it awake, and Neon charges for the time it's awake.
//
// The row decides: with no row, or one that already started, nothing is sent.

const BROADCAST_TOPIC = 'broadcasts';
export interface BroadcastPayload { id: number }

const MINUTE = 60_000;
/** Later than this, such as after an outage, it isn't sent: old news at an odd hour. */
const TOO_LATE_MS = 2 * 60 * MINUTE;
const FURTHEST_MS = 366 * 24 * 60 * MINUTE;

const nameFor = (id: number) => `broadcast-${id}`;

export interface ScheduledBroadcast {
  id: number;
  title: string;
  message: string;
  audience: Broadcast['audience'];
  audience_label: string;
  filters: Filter[];
  /** The people picked by hand, if that's who it's for. */
  people: Recipient[];
  url: string | null;
  send_at: string;
  /** late: its time passed, but it can still go out. missed: too late now. failed: it started, but didn't finish. */
  state: 'waiting' | 'late' | 'missed' | 'failed';
}

/** A time that can be scheduled, or what's wrong with it. */
export function parseSendAt(raw: unknown): Date | { error: string } {
  const at = typeof raw === 'string' ? new Date(raw) : null;
  if (!at || Number.isNaN(at.getTime())) return { error: 'Pick a date and time' };
  // Schedules run on the minute.
  at.setUTCSeconds(0, 0);
  if (at.getTime() < Date.now() + MINUTE) return { error: 'Pick a time at least two minutes from now' };
  if (at.getTime() > Date.now() + FURTHEST_MS) return { error: 'Pick a time within a year' };
  return at;
}

export async function scheduleBroadcast(b: Broadcast, sendAt: Date, adminId: string): Promise<number> {
  const [{ id }] = await db.insert(scheduledBroadcasts).values({
    title: b.title,
    message: b.message,
    audience: b.audience,
    audience_label: b.audienceLabel,
    filters: b.filters,
    user_ids: b.userIds,
    url: b.url,
    send_at: sendAt,
    created_by: adminId,
  }).returning({ id: scheduledBroadcasts.id });
  try {
    await Schedules.create({
      name: nameFor(id),
      target: { topic: BROADCAST_TOPIC },
      expression: { type: 'single', at: sendAt.toISOString().slice(0, 16) },
      timezone: 'UTC',
      payload: { id } satisfies BroadcastPayload,
    });
  } catch (error) {
    // Without a schedule it would never go out, so it shouldn't look as if it will.
    await db.delete(scheduledBroadcasts).where(eq(scheduledBroadcasts.id, id));
    throw error;
  }
  return id;
}

/** False when it's already gone out, is going out now, or was canceled before. */
export async function cancelBroadcast(id: number): Promise<boolean> {
  // One that started long ago didn't finish; removing it only clears the list.
  const stuckSince = new Date(Date.now() - 10 * MINUTE);
  const gone = await db.delete(scheduledBroadcasts)
    .where(and(eq(scheduledBroadcasts.id, id), or(isNull(scheduledBroadcasts.started_at), lte(scheduledBroadcasts.started_at, stuckSince))))
    .returning({ id: scheduledBroadcasts.id });
  if (gone.length === 0) return false;
  // With the row gone, a leftover schedule sends nothing.
  await Schedules.delete({ name: nameFor(id) }).catch((error) => {
    if (!(error instanceof SchedulesApiError && error.code === 'not_found')) console.error('Error deleting a broadcast schedule:', error);
  });
  return true;
}

export async function listScheduledBroadcasts(): Promise<ScheduledBroadcast[]> {
  const rows = await db.select().from(scheduledBroadcasts).orderBy(asc(scheduledBroadcasts.send_at));
  const ids = [...new Set(rows.flatMap(r => r.user_ids))];
  const profiles = ids.length === 0 ? [] : await db.select({
    clerk_user_id: userProfiles.clerk_user_id,
    username: userProfiles.username,
    display_name: userProfiles.display_name,
    avatar_url: userProfiles.avatar_url,
  }).from(userProfiles).where(inArray(userProfiles.clerk_user_id, ids));
  const now = Date.now();
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    message: r.message,
    audience: r.audience,
    audience_label: r.audience_label,
    filters: r.filters,
    people: profiles.filter(p => r.user_ids.includes(p.clerk_user_id)),
    url: r.url,
    send_at: r.send_at.toISOString(),
    state: r.started_at
      ? (now - r.started_at.getTime() > 10 * MINUTE ? 'failed' : 'waiting')
      : (now - r.send_at.getTime() > TOO_LATE_MS ? 'missed' : now - r.send_at.getTime() > 5 * MINUTE ? 'late' : 'waiting'),
  }));
}

/**
 * Sends one that's due. The queue can deliver the same one twice, so it's
 * marked as started first, and only one delivery can do that. If sending then
 * breaks, it isn't tried again: some people may already have it.
 */
export async function sendScheduledBroadcast(id: number): Promise<'sent' | 'skipped' | 'failed'> {
  const now = Date.now();
  const [row] = await db.update(scheduledBroadcasts)
    .set({ started_at: sql`NOW()` })
    .where(and(
      eq(scheduledBroadcasts.id, id),
      isNull(scheduledBroadcasts.started_at),
      lte(scheduledBroadcasts.send_at, new Date(now + 5 * MINUTE)),
      gt(scheduledBroadcasts.send_at, new Date(now - TOO_LATE_MS)),
    ))
    .returning();
  if (!row) return 'skipped';
  try {
    await deliverBroadcast({
      title: row.title,
      message: row.message,
      audience: row.audience,
      audienceLabel: row.audience_label,
      filters: row.filters,
      userIds: row.user_ids,
      url: row.url,
    });
    await db.delete(scheduledBroadcasts).where(eq(scheduledBroadcasts.id, id));
    return 'sent';
  } catch (error) {
    console.error('A scheduled broadcast didn’t finish:', error);
    return 'failed';
  }
}
