import { sql, type SQL } from 'drizzle-orm';
import { isBroadcastUrl } from '@parkquest/types';
import { db } from '@/lib/db';
import { notifications } from '@/lib/db/schema';
import { sendPushToUsers } from '@/lib/push';

// Admin broadcasts: a push and an in-app notification to everyone or a group,
// sent right away (/api/admin/notifications) or at a set time
// (lib/scheduledBroadcasts.ts).

const MESSAGE_MAX_LEN = 300;
const TITLE_MAX_LEN = 80;
const INSERT_CHUNK_SIZE = 500;
const MAX_PICKED_USERS = 1000;

export type Audience = 'all' | 'segment' | 'users';

export type Filter =
  | { type: 'min_visits'; value: number }
  | { type: 'visited_park'; park_code: string };

export interface Broadcast {
  title: string;
  message: string;
  audience: Audience;
  audienceLabel: string;
  filters: Filter[];
  userIds: string[];
  /** The page it opens when tapped, or null to only open the app. */
  url: string | null;
}

export interface Recipient {
  clerk_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

function isFilter(f: unknown): f is Filter {
  if (!f || typeof f !== 'object') return false;
  const r = f as Record<string, unknown>;
  if (r.type === 'min_visits') return typeof r.value === 'number' && r.value > 0;
  if (r.type === 'visited_park') return typeof r.park_code === 'string' && r.park_code.length > 0;
  return false;
}

/** Reads a request's broadcast, or says what's wrong with it. */
export function parseBroadcast(body: Record<string, unknown>, { needsMessage }: { needsMessage: boolean }): Broadcast | { error: string } {
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : 'ParkQuest';
  const audience: Audience = body.audience === 'segment' ? 'segment' : body.audience === 'users' ? 'users' : 'all';
  const audienceLabel = typeof body.audience_label === 'string' && body.audience_label.trim()
    ? body.audience_label.trim().slice(0, 120)
    : (audience === 'all' ? 'All users' : audience === 'users' ? 'Selected users' : 'Segment');
  const filters = Array.isArray(body.filters) ? body.filters.filter(isFilter) : [];
  const userIds = Array.isArray(body.user_ids)
    ? body.user_ids.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0).slice(0, MAX_PICKED_USERS)
    : [];

  const url = body.url == null || body.url === '' ? null : body.url;

  if (url !== null && !isBroadcastUrl(url)) return { error: 'Pick a page it can open' };
  if (needsMessage && !message) return { error: 'Message is required' };
  if (message.length > MESSAGE_MAX_LEN) return { error: `Message must be ${MESSAGE_MAX_LEN} characters or fewer` };
  if (title.length > TITLE_MAX_LEN) return { error: `Title must be ${TITLE_MAX_LEN} characters or fewer` };
  if (audience === 'segment' && filters.length === 0) return { error: 'Add at least one segment filter' };
  if (audience === 'users' && userIds.length === 0) return { error: 'Select at least one user' };
  return { title, message, audience, audienceLabel, filters, userIds, url };
}

// A visited park (not a bucket-list entry) counts toward both filter types.
function filterCondition(f: Filter): SQL {
  if (f.type === 'min_visits') {
    return sql`(SELECT COUNT(*) FROM visits v WHERE v.clerk_user_id = up.clerk_user_id AND v.visited_date IS NOT NULL AND v.is_bucket_list = false) >= ${Math.floor(f.value)}`;
  }
  return sql`EXISTS (SELECT 1 FROM visits v WHERE v.clerk_user_id = up.clerk_user_id AND v.park_code = ${f.park_code} AND v.visited_date IS NOT NULL AND v.is_bucket_list = false)`;
}

export async function getRecipients({ audience, filters, userIds }: Pick<Broadcast, 'audience' | 'filters' | 'userIds'>): Promise<Recipient[]> {
  if (audience === 'all') {
    const rows = await db.execute(sql`SELECT clerk_user_id, username, display_name, avatar_url FROM user_profiles`);
    return rows.rows as unknown as Recipient[];
  }
  if (audience === 'users') {
    if (userIds.length === 0) return [];
    // Resolved through user_profiles rather than trusted as-is, so stale or
    // mistyped ids silently drop out instead of inserting orphan notifications.
    const rows = await db.execute(sql`
      SELECT clerk_user_id, username, display_name, avatar_url
      FROM user_profiles WHERE clerk_user_id IN ${userIds}
    `);
    return rows.rows as unknown as Recipient[];
  }
  if (filters.length === 0) return [];
  const conditions = sql.join(filters.map(filterCondition), sql` AND `);
  const rows = await db.execute(sql`SELECT up.clerk_user_id, up.username, up.display_name, up.avatar_url FROM user_profiles up WHERE ${conditions}`);
  return rows.rows as unknown as Recipient[];
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Sends it to everyone who matches right now. Returns how many people that was. */
export async function deliverBroadcast(b: Broadcast): Promise<number> {
  const recipientIds = (await getRecipients(b)).map(r => r.clerk_user_id);
  if (recipientIds.length === 0) return 0;

  for (const batch of chunk(recipientIds, INSERT_CHUNK_SIZE)) {
    await db.insert(notifications).values(
      batch.map(recipientId => ({
        recipient_id: recipientId,
        actor_id: null,
        type: 'system' as const,
        metadata: { message: b.message, title: b.title, audience_label: b.audienceLabel, ...(b.url ? { url: b.url } : {}) },
      }))
    ).catch((error) => console.error('Error saving broadcast notifications:', error));
  }

  await sendPushToUsers(recipientIds, { title: b.title, body: b.message, url: b.url ?? undefined })
    .catch((error) => console.error('Error sending broadcast pushes:', error));
  return recipientIds.length;
}
