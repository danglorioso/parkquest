import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getAdminAlertSettings, setAdminAlertSettings, type AdminAlertSettings } from '@/lib/adminAlerts';

// The signed-in admin's own push alert switches (lib/adminAlerts.ts).

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  return NextResponse.json(await getAdminAlertSettings(admin.id));
}

export async function PUT(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await request.json().catch(() => null) as Partial<Record<keyof AdminAlertSettings, unknown>> | null;
  const next: Partial<AdminAlertSettings> = {};
  if (typeof body?.push_signups === 'boolean') next.push_signups = body.push_signups;
  if (typeof body?.push_health === 'boolean') next.push_health = body.push_health;
  if (Object.keys(next).length === 0) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

  return NextResponse.json(await setAdminAlertSettings(admin.id, next));
}
