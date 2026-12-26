import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getAdminAlertSettings, setAdminAlertSettings, type AdminAlertSettings } from '@/lib/adminAlerts';
import { getAppSetting, setAppSetting } from '@/lib/appSettings';

// Admin alert switches. push_signups and push_health are the signed-in
// admin's own (lib/adminAlerts.ts); email_signups is shared by every admin,
// since sign-up emails go to the one support inbox (lib/appSettings.ts).

export interface AlertSwitches extends AdminAlertSettings { email_signups: boolean }

async function current(adminId: string): Promise<AlertSwitches> {
  const [push, email] = await Promise.all([getAdminAlertSettings(adminId), getAppSetting('email_signups')]);
  return { ...push, email_signups: email };
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  return NextResponse.json(await current(admin.id));
}

export async function PUT(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await request.json().catch(() => null) as Partial<Record<keyof AlertSwitches, unknown>> | null;
  const next: Partial<AdminAlertSettings> = {};
  if (typeof body?.push_signups === 'boolean') next.push_signups = body.push_signups;
  if (typeof body?.push_health === 'boolean') next.push_health = body.push_health;
  const email = typeof body?.email_signups === 'boolean' ? body.email_signups : undefined;
  if (Object.keys(next).length === 0 && email === undefined) {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }

  if (Object.keys(next).length) await setAdminAlertSettings(admin.id, next);
  if (email !== undefined) await setAppSetting('email_signups', email, admin.id);
  return NextResponse.json(await current(admin.id));
}
