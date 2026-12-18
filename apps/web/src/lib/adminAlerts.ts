import { clerkClient } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { adminAlertSettings } from '@/lib/db/schema';
import { sendPushToUsers } from '@/lib/push';

// Push alerts for admins, each one off until that admin turns it on in the
// admin console. They go straight to the admin's own devices: never through
// the notifications table or a broadcast, which reach regular users.

export type AdminAlertKind = 'signups' | 'health';

export interface AdminAlertSettings { push_signups: boolean; push_health: boolean }

const OFF: AdminAlertSettings = { push_signups: false, push_health: false };

export async function getAdminAlertSettings(userId: string): Promise<AdminAlertSettings> {
  const [row] = await db.select().from(adminAlertSettings).where(eq(adminAlertSettings.clerk_user_id, userId)).limit(1);
  return row ? { push_signups: row.push_signups, push_health: row.push_health } : OFF;
}

export async function setAdminAlertSettings(userId: string, next: Partial<AdminAlertSettings>): Promise<AdminAlertSettings> {
  const merged = { ...(await getAdminAlertSettings(userId)), ...next };
  await db.insert(adminAlertSettings)
    .values({ clerk_user_id: userId, ...merged, updated_at: new Date() })
    .onConflictDoUpdate({ target: adminAlertSettings.clerk_user_id, set: { ...merged, updated_at: new Date() } });
  return merged;
}

/**
 * Pushes to every admin who turned this alert on. The switch is checked
 * against Clerk's admin role at send time, so someone who stops being an
 * admin stops getting alerts even if their switch is still on.
 */
export async function pushAdmins(kind: AdminAlertKind, payload: { title: string; body: string; url?: string }) {
  const column = kind === 'signups' ? adminAlertSettings.push_signups : adminAlertSettings.push_health;
  const rows = await db.select({ id: adminAlertSettings.clerk_user_id }).from(adminAlertSettings)
    .where(eq(column, true));
  if (rows.length === 0) return;

  const clerk = await clerkClient();
  const admins: string[] = [];
  await Promise.all(rows.map(async ({ id }) => {
    const user = await clerk.users.getUser(id).catch(() => null);
    if (user?.publicMetadata?.role === 'admin') admins.push(id);
  }));
  if (admins.length > 0) await sendPushToUsers(admins, payload);
}
