import { NextResponse } from 'next/server';
import type { StampVersionsResponse } from '@parkquest/types';
import { db } from '@/lib/db';
import { parkStamps } from '@/lib/db/schema';

// GET /api/parks/stamps — which parks have a full stamp, and its version:
// { stamps: { acad: "71d978d372f4", ... } }. Public and small (no SVGs);
// clients fetch it once and build image URLs from it (stampImagePath).
export async function GET() {
  const rows = await db.select({ park_code: parkStamps.park_code, version: parkStamps.version }).from(parkStamps);
  const body: StampVersionsResponse = { stamps: Object.fromEntries(rows.map((r) => [r.park_code, r.version])) };
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' },
  });
}
