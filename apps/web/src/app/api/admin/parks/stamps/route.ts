import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parkStamps } from '@/lib/db/schema';
import { requireAdmin } from '@/lib/admin';

// GET /api/admin/parks/stamps — which parks have a full stamp (no SVGs).
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const stamps = await db
    .select({ park_code: parkStamps.park_code, ink: parkStamps.ink, version: parkStamps.version, updated_at: parkStamps.updated_at })
    .from(parkStamps);
  return NextResponse.json({ stamps });
}
