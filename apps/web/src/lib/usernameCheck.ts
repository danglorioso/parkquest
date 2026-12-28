import { clerkClient } from '@clerk/nextjs/server';
import { sql } from 'drizzle-orm';
import { USERNAME_MAX, USERNAME_PATTERN, isReservedUsername, sanitizeUsername, type UsernameCheck } from '@parkquest/types';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';
import { reservedAmong } from '@/lib/reservedUsernames';
import { isVulgarName } from '@/lib/vulgarNames';

// The live username check (design v2.1.1 §2.1.1.4). A username has to be free in
// both ParkQuest's profiles and Clerk: Settings changes only the profile's,
// and Clerk's can differ from it. Reserved names (lib/reservedUsernames.ts)
// and vulgar ones (lib/vulgarNames.ts) are never free, except to someone who
// already has one. Says only whether a
// name is free, never who has it.

/** Which of `names` someone other than `exceptUserId` already has. */
export async function takenUsernames(names: string[], exceptUserId: string | null): Promise<Set<string>> {
  if (names.length === 0) return new Set();
  const lower = names.map((n) => n.toLowerCase());
  const [profiles, clerkUsers] = await Promise.all([
    db
      .select({ username: userProfiles.username, owner: userProfiles.clerk_user_id })
      .from(userProfiles)
      .where(sql`lower(${userProfiles.username}) IN (${sql.join(lower.map((n) => sql`${n}`), sql`, `)})`),
    clerkClient().then((client) => client.users.getUserList({ username: lower, limit: Math.max(10, lower.length * 2) })),
  ]);
  const taken = new Set<string>();
  for (const p of profiles) if (p.username && p.owner !== exceptUserId) taken.add(p.username.toLowerCase());
  for (const u of clerkUsers.data) if (u.username && u.id !== exceptUserId) taken.add(u.username.toLowerCase());
  return taken;
}

/** Names to offer when `base` is taken, best first: from their name, then the attempt. */
function candidates(base: string, first: string, last: string): string[] {
  const fit = (stem: string, suffix: string) => stem.slice(0, USERNAME_MAX - suffix.length) + suffix;
  const year = new Date().getFullYear();
  const rand = (digits: number) => String(Math.floor(10 ** (digits - 1) + Math.random() * 9 * 10 ** (digits - 1)));
  const list = [
    last && fit(base, `_${last}`),
    first && last && fit(first, `_${last}`),
    first && last && fit(first, last),
    fit(base, '_hikes'),
    fit(base, String(year)),
    first && first !== base && fit(base, `_${first}`),
    fit(base, '_trails'),
    fit(base, rand(2)),
    fit(base, `_${rand(3)}`),
  ];
  return [...new Set(list.filter((c): c is string => !!c && c !== base && USERNAME_PATTERN.test(c) && !isReservedUsername(c) && !isVulgarName(c)))];
}

export async function checkUsername(
  raw: string,
  { userId, first, last }: { userId: string | null; first?: string; last?: string },
): Promise<UsernameCheck> {
  const u = raw.trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_PATTERN.test(u)) return { available: false, reason: 'invalid' };

  const [reserved, taken] = await Promise.all([reservedAmong([u]), takenUsernames([u], userId)]);
  // An admin can reserve a name someone already has. They keep it, so their
  // own name still checks as available to them.
  const notAllowed = isReservedUsername(u) || isVulgarName(u);
  const blocked = (notAllowed || reserved.has(u)) && !(await hasUsername(userId, u));
  // Only the built-in and vulgar names say they aren't allowed. One an admin
  // reserved reads as taken, so nobody can tell it's being held.
  if (blocked && notAllowed) return { available: false, reason: 'reserved' };
  if (!blocked && !taken.has(u)) return { available: true };

  let firstName = sanitizeUsername(first ?? '');
  let lastName = sanitizeUsername(last ?? '');
  if (!firstName && !lastName && userId) {
    const me = await clerkClient().then((client) => client.users.getUser(userId)).catch(() => null);
    firstName = sanitizeUsername(me?.firstName ?? '');
    lastName = sanitizeUsername(me?.lastName ?? '');
  }
  const options = candidates(u, firstName, lastName);
  const [takenOptions, reservedOptions] = await Promise.all([takenUsernames(options, userId), reservedAmong(options)]);
  const free = options.filter((c) => !takenOptions.has(c) && !reservedOptions.has(c));
  return { available: false, reason: 'taken', suggestions: free.slice(0, 3) };
}

/** Whether `userId`'s profile has the username `u`. */
async function hasUsername(userId: string | null, u: string): Promise<boolean> {
  if (!userId) return false;
  const [row] = await db
    .select({ username: userProfiles.username })
    .from(userProfiles)
    .where(sql`${userProfiles.clerk_user_id} = ${userId} AND lower(${userProfiles.username}) = ${u}`)
    .limit(1);
  return !!row;
}
