import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import type { StampVersionsResponse } from '@parkquest/types';
import { db } from '@/lib/db';
import { parks, parkStamps } from '@/lib/db/schema';
import { drawnStampInk, drawnStampVersion } from '@/lib/drawnStamp';

// GET /api/parks/stamps — every park's stamp, by version and ink: { stamps: { acad: "71d978d372f4", ... }, inks: { acad: "#2F4A5C", ... } }.
// A park with no uploaded stamp gets the one the server draws (drawnStamp.ts).
// Public and small (no SVGs);
// clients fetch it once and build image URLs from it (stampImagePath).
export async function GET() {
  const rows = await db
    .select({
      park_code: parks.park_code, name: parks.name, states: parks.states, designation: parks.designation,
      version: parkStamps.version, ink: parkStamps.ink,
    })
    .from(parks)
    .leftJoin(parkStamps, eq(parkStamps.park_code, parks.park_code));
  const body: StampVersionsResponse = {
    stamps: Object.fromEntries(rows.map((r) => [r.park_code, r.version ?? drawnStampVersion(r)])),
    inks: Object.fromEntries(rows.map((r) => [r.park_code, r.ink ?? drawnStampInk(r.park_code)])),
  };
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=600' },
  });
}
