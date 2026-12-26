import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appSettings } from '@/lib/db/schema';

// App-wide switches that admins share, unlike lib/adminAlerts.ts's per-admin
// push switches. Each has a default for when no admin has changed it, and
// reading one never fails: if the table can't be read, the default holds.

const DEFAULTS = {
  // New sign-ups emailed to the support inbox (lib/notifyAdmin.ts).
  email_signups: true,
} as const;

export type AppSettingKey = keyof typeof DEFAULTS;

export async function getAppSetting(key: AppSettingKey): Promise<boolean> {
  try {
    const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1);
    return typeof row?.value === 'boolean' ? row.value : DEFAULTS[key];
  } catch {
    return DEFAULTS[key];
  }
}

export async function setAppSetting(key: AppSettingKey, value: boolean, adminId: string): Promise<boolean> {
  await db.insert(appSettings)
    .values({ key, value, updated_by: adminId, updated_at: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updated_by: adminId, updated_at: new Date() } });
  return value;
}
