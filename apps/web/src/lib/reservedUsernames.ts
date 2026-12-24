import { desc, inArray, sql } from 'drizzle-orm';
import { USERNAME_MAX, isReservedUsername } from '@parkquest/types';
import { db } from '@/lib/db';
import { reservedUsernames, userProfiles } from '@/lib/db/schema';

// Reserved usernames come from two places: RESERVED_USERNAMES in
// @parkquest/types (ParkQuest's own names and page paths, always reserved) and
// the reserved_usernames table, which admins edit on /admin/usernames.
// Nobody new can take either kind. Someone who already has a name an admin
// reserves keeps it.

/** Which of `names` are reserved, built in or by an admin. Lowercase. */
export async function reservedAmong(names: string[]): Promise<Set<string>> {
  const lower = [...new Set(names.map((n) => n.toLowerCase()))];
  const reserved = new Set(lower.filter(isReservedUsername));
  const rest = lower.filter((n) => !reserved.has(n) && n.length <= USERNAME_MAX);
  if (rest.length > 0) {
    try {
      const rows = await db
        .select({ username: reservedUsernames.username })
        .from(reservedUsernames)
        .where(inArray(reservedUsernames.username, rest));
      for (const r of rows) reserved.add(r.username);
    } catch (error) {
      // Sign-up and Settings still work if this list can't be read; only the
      // admin-reserved names go unchecked until it can.
      console.error('Reserved usernames lookup failed:', error);
    }
  }
  return reserved;
}

export interface AdminReservedUsername {
  username: string;
  note: string | null;
  created_at: string;
  /** Who reserved it, as their ParkQuest username when they have one. */
  reserved_by: string;
  /** Someone who already had the name when it was reserved, and keeps it. */
  held_by: { username: string; display_name: string | null } | null;
}

/** The admin-reserved names for /admin/usernames, newest first. */
export async function getAdminReservedUsernames(): Promise<AdminReservedUsername[]> {
  const rows = await db
    .select({
      username: reservedUsernames.username,
      note: reservedUsernames.note,
      reserved_by: reservedUsernames.reserved_by,
      // As text: the driver would read this zone-less timestamp in the server's time zone.
      created_at: sql<string>`to_char(${reservedUsernames.created_at}, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
    })
    .from(reservedUsernames)
    .orderBy(desc(reservedUsernames.created_at));
  if (rows.length === 0) return [];

  const [holders, admins] = await Promise.all([
    db
      .select({ username: userProfiles.username, display_name: userProfiles.display_name })
      .from(userProfiles)
      .where(sql`lower(${userProfiles.username}) IN (${sql.join(rows.map((r) => sql`${r.username}`), sql`, `)})`),
    db
      .select({ id: userProfiles.clerk_user_id, username: userProfiles.username })
      .from(userProfiles)
      .where(inArray(userProfiles.clerk_user_id, [...new Set(rows.map((r) => r.reserved_by))])),
  ]);
  const holderOf = new Map(holders.map((h) => [h.username.toLowerCase(), h]));
  const adminName = new Map(admins.map((a) => [a.id, a.username]));

  return rows.map((r) => ({
    username: r.username,
    note: r.note,
    created_at: r.created_at,
    reserved_by: adminName.get(r.reserved_by) ?? 'an admin',
    held_by: holderOf.get(r.username) ?? null,
  }));
}
