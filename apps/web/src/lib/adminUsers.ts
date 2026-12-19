import { sql } from 'drizzle-orm';
import { clerkClient } from '@clerk/nextjs/server';
import { db } from '@/lib/db';
import { ACTIVE_EVENTS } from '@/lib/activeEvents';
import { etDay, getRangeBounds, type RangeBounds } from '@/lib/adminDashboard';
import type { AdminRange } from '@/lib/adminRange';
import type { PillTone } from '@/components/admin/kit';
import type { SignupPlatform } from '@parkquest/types';
import { signInOf, type SignIn } from '@/lib/clerkSignIn';

export type { SignIn } from '@/lib/clerkSignIn';

// The v2.1 redesign's admin Users page and person page (session 42). Everyone
// is read at once (it's a small table) so statuses, the sign-in split and the
// chip counts all agree; Clerk adds email, sign-in method and suspension.

export type UserStatus = 'new' | 'active' | 'dormant' | 'suspended' | 'deleted';

/** How each status reads as a pill. */
export const STATUS: Record<UserStatus, { label: string; tone: PillTone }> = {
  new: { label: 'New', tone: 'info' },
  active: { label: 'Active', tone: 'good' },
  dormant: { label: 'Dormant', tone: 'plain' },
  suspended: { label: 'Suspended', tone: 'bad' },
  deleted: { label: 'Deleted', tone: 'plain' },
};

/** Joined in the last this-many days. */
export const NEW_DAYS = 14;
/** Did something in the last this-many days; otherwise dormant. */
export const ACTIVE_DAYS = 30;

export interface AdminUser {
  clerk_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  /** ISO UTC. */
  created_at: string;
  national_parks: number;
  park_areas: number;
  posts: number;
  /** ISO UTC, or null when they've never done anything. */
  last_active: string | null;
  private: boolean;
  /** Where the account was made; null for members from before Dec 19, 2026. */
  signup_platform: SignupPlatform | null;
  email: string | null;
  sign_in: SignIn | null;
  banned: boolean;
  last_signed_in_at: string | null;
  /** No Clerk account any more (only known when Clerk answered). */
  deleted: boolean;
  status: UserStatus;
}

interface ClerkInfo { email: string | null; sign_in: SignIn; banned: boolean; last_signed_in_at: string | null }

type ClerkUser = Awaited<ReturnType<Awaited<ReturnType<typeof clerkClient>>['users']['getUser']>>;

function clerkInfo(u: ClerkUser): ClerkInfo {
  return {
    email: u.primaryEmailAddress?.emailAddress ?? null,
    sign_in: signInOf(u.externalAccounts),
    banned: u.banned,
    last_signed_in_at: u.lastSignInAt ? new Date(u.lastSignInAt).toISOString() : null,
  };
}

/** Every Clerk user, or null when Clerk can't be reached. */
async function allClerkUsers(): Promise<Map<string, ClerkInfo> | null> {
  try {
    const client = await clerkClient();
    const out = new Map<string, ClerkInfo>();
    for (let offset = 0; offset < 20_000; offset += 500) {
      const { data } = await client.users.getUserList({ limit: 500, offset });
      for (const u of data) out.set(u.id, clerkInfo(u));
      if (data.length < 500) break;
    }
    return out;
  } catch {
    return null;
  }
}

function statusOf(u: Omit<AdminUser, 'status'>, now: number): UserStatus {
  if (u.deleted) return 'deleted';
  if (u.banned) return 'suspended';
  if (now - Date.parse(u.created_at) < NEW_DAYS * 86_400_000) return 'new';
  if (u.last_active && now - Date.parse(u.last_active) < ACTIVE_DAYS * 86_400_000) return 'active';
  return 'dormant';
}

const ISO = (col: string) => sql.raw(`to_char(${col}, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`);

const USER_ROWS = sql`
  WITH a AS (SELECT user_id, MAX(created_at) AS last_active FROM (${ACTIVE_EVENTS}) e GROUP BY user_id),
  v AS (
    SELECT v.clerk_user_id,
           COUNT(DISTINCT v.park_code) FILTER (WHERE p.is_national_park) AS np,
           COUNT(DISTINCT v.park_code) FILTER (WHERE NOT p.is_national_park) AS areas
    FROM visits v JOIN parks p ON p.park_code = v.park_code
    WHERE v.is_bucket_list = false AND v.visited_date IS NOT NULL
    GROUP BY v.clerk_user_id
  ),
  po AS (SELECT clerk_user_id, COUNT(*)::int AS n FROM posts GROUP BY clerk_user_id)
  SELECT up.clerk_user_id, up.username, up.display_name, up.avatar_url, up.is_admin,
         ${ISO('up.created_at')} AS created_at,
         COALESCE(v.np, 0)::int AS national_parks, COALESCE(v.areas, 0)::int AS park_areas,
         COALESCE(po.n, 0)::int AS posts,
         ${ISO('a.last_active')} AS last_active,
         COALESCE(pr.privacy->>'private_profile', 'false') = 'true' AS private,
         up.signup_platform
  FROM user_profiles up
  LEFT JOIN a ON a.user_id = up.clerk_user_id
  LEFT JOIN v ON v.clerk_user_id = up.clerk_user_id
  LEFT JOIN po ON po.clerk_user_id = up.clerk_user_id
  LEFT JOIN user_preferences pr ON pr.clerk_user_id = up.clerk_user_id
`;

type DbUser = Omit<AdminUser, 'email' | 'sign_in' | 'banned' | 'last_signed_in_at' | 'deleted' | 'status'>;

function merge(rows: DbUser[], clerk: Map<string, ClerkInfo> | null): AdminUser[] {
  const now = Date.now();
  return rows.map(r => {
    const c = clerk?.get(r.clerk_user_id);
    const base = {
      ...r,
      national_parks: Number(r.national_parks), park_areas: Number(r.park_areas), posts: Number(r.posts),
      email: c?.email ?? null, sign_in: c?.sign_in ?? null, banned: c?.banned ?? false,
      last_signed_in_at: c?.last_signed_in_at ?? null,
      deleted: clerk != null && !c,
    };
    return { ...base, status: statusOf(base, now) };
  });
}

export interface AdminUsers {
  bounds: RangeBounds;
  users: AdminUser[];
  /** 'ok', 'down' (Clerk didn't answer) or 'mismatch' (Clerk knows almost none of these people: a dev Clerk instance on the production database). */
  clerk: 'ok' | 'down' | 'mismatch';
  joined: { cur: number; prev: number | null };
  active: { cur: number; prev: number | null };
}

export async function getAdminUsers(range: AdminRange): Promise<AdminUsers> {
  const bounds = await getRangeBounds(range);
  const { start, end, prevStart, prevEnd } = bounds;
  const inCur = (col: string) => sql`${etDay(col)} BETWEEN ${start}::date AND ${end}::date`;
  const inPrev = (col: string) => (prevStart ? sql`${etDay(col)} BETWEEN ${prevStart}::date AND ${prevEnd}::date` : sql`false`);
  const [rowsRes, periodRes, clerk] = await Promise.all([
    db.execute(USER_ROWS),
    db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM user_profiles WHERE ${inCur('created_at')}) AS joined_cur,
        (SELECT COUNT(*)::int FROM user_profiles WHERE ${inPrev('created_at')}) AS joined_prev,
        (SELECT COUNT(DISTINCT user_id)::int FROM (${ACTIVE_EVENTS}) e WHERE ${inCur('created_at')}) AS active_cur,
        (SELECT COUNT(DISTINCT user_id)::int FROM (${ACTIVE_EVENTS}) e WHERE ${inPrev('created_at')}) AS active_prev
    `),
    allClerkUsers(),
  ]);
  const p = periodRes.rows[0] as { joined_cur: number; joined_prev: number; active_cur: number; active_prev: number };
  const rows = rowsRes.rows as unknown as DbUser[];
  // A handful of profiles can outlive their Clerk account (see deleteUser), but
  // most of them missing means this Clerk instance isn't the database's.
  const known = clerk ? rows.filter(r => clerk.has(r.clerk_user_id)).length : 0;
  const state = !clerk ? 'down' : rows.length > 4 && known < rows.length / 2 ? 'mismatch' : 'ok';
  return {
    bounds,
    users: merge(rows, state === 'ok' ? clerk : null),
    clerk: state,
    joined: { cur: Number(p.joined_cur), prev: prevStart ? Number(p.joined_prev) : null },
    active: { cur: Number(p.active_cur), prev: prevStart ? Number(p.active_prev) : null },
  };
}

// ── One person ──────────────────────────────────────────────────────────────

export interface PersonDetail {
  user: AdminUser;
  bio: string | null;
  clerkOk: boolean;
  counts: {
    bucket: number; likes_given: number; likes_received: number; comments: number; friends: number; pending: number;
    badges: number; reports_made: number; reports_against: number; open_reports_against: number; blocked_by: number;
  };
  posts: { id: number; photo: string | null; caption: string | null; park: string | null; created_at: string; likes: number; comments: number }[];
  visits: { id: number; park: string; park_code: string; visited: string | null; precision: string | null; exact: boolean; visibility: string | null; rating: number | null; created_at: string }[];
  friends: { username: string; display_name: string | null; avatar_url: string | null }[];
  badges: { name: string; earned_at: string }[];
  activeDays: { day: string; count: number }[];
}

export async function getPerson(username: string): Promise<PersonDetail | null> {
  const found = await db.execute(sql`SELECT clerk_user_id, bio FROM user_profiles WHERE LOWER(username) = LOWER(${username}) LIMIT 1`);
  const head = found.rows[0] as { clerk_user_id: string; bio: string | null } | undefined;
  if (!head) return null;
  const id = head.clerk_user_id;

  const clerkP = (async (): Promise<{ ok: boolean; info: ClerkInfo | null }> => {
    try {
      const client = await clerkClient();
      return { ok: true, info: clerkInfo(await client.users.getUser(id)) };
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status !== 404) return { ok: false, info: null };
      // Missing from Clerk. Only call it deleted when Clerk knows this database's people.
      const sample = await db.execute(sql`SELECT clerk_user_id FROM user_profiles WHERE clerk_user_id <> ${id} ORDER BY created_at DESC LIMIT 5`);
      const ids = (sample.rows as { clerk_user_id: string }[]).map(r => r.clerk_user_id);
      const client = await clerkClient();
      const { data } = await client.users.getUserList({ userId: ids, limit: ids.length || 1 }).catch(() => ({ data: [] as unknown[] }));
      return data.length > 0 ? { ok: true, info: null } : { ok: false, info: null };
    }
  })();

  const [rowRes, countsRes, postsRes, visitsRes, friendsRes, badgesRes, daysRes, clerk] = await Promise.all([
    db.execute(sql`SELECT * FROM (${USER_ROWS}) u WHERE u.clerk_user_id = ${id}`),
    db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM visits WHERE clerk_user_id = ${id} AND is_bucket_list = true) AS bucket,
        (SELECT COUNT(*)::int FROM likes WHERE user_id = ${id}) AS likes_given,
        (SELECT COUNT(*)::int FROM likes l JOIN posts p ON p.id = l.post_id WHERE p.clerk_user_id = ${id} AND l.user_id <> ${id}) AS likes_received,
        (SELECT COUNT(*)::int FROM comments WHERE user_id = ${id}) AS comments,
        (SELECT COUNT(*)::int FROM friendships WHERE status = 'accepted' AND (requester_id = ${id} OR recipient_id = ${id})) AS friends,
        (SELECT COUNT(*)::int FROM friendships WHERE status = 'pending' AND (requester_id = ${id} OR recipient_id = ${id})) AS pending,
        (SELECT COUNT(*)::int FROM user_badges WHERE clerk_user_id = ${id}) AS badges,
        (SELECT COUNT(*)::int FROM reports WHERE reporter_id = ${id}) AS reports_made,
        (SELECT COUNT(*)::int FROM reports r WHERE
           (r.target_type = 'user' AND r.target_id = ${id})
           OR (r.target_type = 'post' AND r.target_id IN (SELECT id::text FROM posts WHERE clerk_user_id = ${id}))
           OR (r.target_type = 'comment' AND r.target_id IN (SELECT id::text FROM comments WHERE user_id = ${id}))) AS reports_against,
        (SELECT COUNT(*)::int FROM reports r WHERE r.status = 'open' AND (
           (r.target_type = 'user' AND r.target_id = ${id})
           OR (r.target_type = 'post' AND r.target_id IN (SELECT id::text FROM posts WHERE clerk_user_id = ${id}))
           OR (r.target_type = 'comment' AND r.target_id IN (SELECT id::text FROM comments WHERE user_id = ${id})))) AS open_reports_against,
        (SELECT COUNT(*)::int FROM blocks WHERE blocked_id = ${id}) AS blocked_by
    `),
    db.execute(sql`
      SELECT po.id, COALESCE(NULLIF(po.photos->0->>'url', ''), CASE WHEN jsonb_typeof(po.photos->0) = 'string' THEN NULLIF(po.photos->>0, '') END, NULLIF(v.cover_photo, ''), v.photos->>0) AS photo,
             COALESCE(NULLIF(po.caption, ''), NULLIF(v.highlight, '')) AS caption, p.name AS park, ${ISO('po.created_at')} AS created_at,
             (SELECT COUNT(*)::int FROM likes l WHERE l.post_id = po.id) AS likes,
             (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = po.id) AS comments
      FROM posts po LEFT JOIN parks p ON p.park_code = po.park_code LEFT JOIN visits v ON v.id = po.visit_id
      WHERE po.clerk_user_id = ${id}
      ORDER BY po.created_at DESC LIMIT 12
    `),
    db.execute(sql`
      SELECT v.id, p.name AS park, v.park_code, to_char(v.visited_date, 'YYYY-MM-DD') AS visited, v.visited_date_precision AS precision,
             v.visited_date_exact AS exact, v.visibility, v.rating, ${ISO('v.created_at')} AS created_at
      FROM visits v JOIN parks p ON p.park_code = v.park_code
      WHERE v.clerk_user_id = ${id} AND v.is_bucket_list = false
      ORDER BY v.visited_date DESC NULLS LAST, v.created_at DESC LIMIT 30
    `),
    db.execute(sql`
      SELECT up.username, up.display_name, up.avatar_url
      FROM friendships f
      JOIN user_profiles up ON up.clerk_user_id = CASE WHEN f.requester_id = ${id} THEN f.recipient_id ELSE f.requester_id END
      WHERE f.status = 'accepted' AND (f.requester_id = ${id} OR f.recipient_id = ${id})
      ORDER BY f.updated_at DESC LIMIT 24
    `),
    db.execute(sql`
      SELECT COALESCE(cb.name, ub.badge_id) AS name, ${ISO('ub.earned_at')} AS earned_at
      FROM user_badges ub LEFT JOIN custom_badges cb ON cb.badge_id = ub.badge_id
      WHERE ub.clerk_user_id = ${id} ORDER BY ub.earned_at DESC
    `),
    db.execute(sql`
      WITH bounds AS (
        SELECT date_trunc('month', (NOW() AT TIME ZONE 'America/New_York')::date - INTERVAL '11 months')::date AS s,
               (NOW() AT TIME ZONE 'America/New_York')::date AS e
      ),
      days AS (SELECT generate_series((SELECT s FROM bounds), (SELECT e FROM bounds), INTERVAL '1 day')::date AS d),
      ev AS (SELECT ${etDay('created_at')} AS d FROM (${ACTIVE_EVENTS}) e WHERE user_id = ${id})
      SELECT to_char(days.d, 'YYYY-MM-DD') AS day, COUNT(ev.d)::int AS count
      FROM days LEFT JOIN ev ON ev.d = days.d GROUP BY days.d ORDER BY days.d
    `),
    clerkP,
  ]);

  const db0 = rowRes.rows[0] as unknown as DbUser | undefined;
  if (!db0) return null;
  const clerkMap = clerk.ok ? new Map(clerk.info ? [[id, clerk.info]] : []) : null;
  const [user] = merge([db0], clerkMap);
  const c = countsRes.rows[0] as Record<string, number>;
  return {
    user,
    bio: head.bio,
    clerkOk: clerk.ok,
    counts: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Number(v)])) as PersonDetail['counts'],
    posts: (postsRes.rows as PersonDetail['posts']).map(p => ({ ...p, likes: Number(p.likes), comments: Number(p.comments) })),
    visits: visitsRes.rows as PersonDetail['visits'],
    friends: friendsRes.rows as PersonDetail['friends'],
    badges: badgesRes.rows as PersonDetail['badges'],
    activeDays: (daysRes.rows as { day: string; count: number }[]).map(d => ({ day: d.day, count: Number(d.count) })),
  };
}
