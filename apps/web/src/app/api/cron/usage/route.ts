import { NextRequest, NextResponse } from 'next/server';
import { sendUsageAlerts } from '@/lib/usageAlerts';

// Every 6 hours (vercel.json): emails support@ about plan limits on pace to run
// out. Runs just after a health check that reads the database, so if this needs
// it too, it's already awake.

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  // Previews share production's database, so only production sends and records.
  if (process.env.VERCEL_ENV !== 'production') return NextResponse.json({ skipped: true });
  return NextResponse.json(await sendUsageAlerts());
}
