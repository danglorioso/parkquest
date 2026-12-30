import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parks } from "@/lib/db/schema";
import { toNpsCode } from "@/lib/npsCodeMap";
import { getNpsParks, NPS_CACHE_HEADERS, type NpsData } from "@/lib/npsParks";

export type { NpsData, NpsFee, NpsHours, NpsImage } from "@/lib/npsParks";

// Mirrors [park_code]/nps/route.ts's NpsData shape exactly: this endpoint exists
// so the mobile app's "download for offline" flow can fetch every park's full
// detail payload (gallery images, activities, topics, hours, fees, directions,
// contact info) in one request instead of 60+ per-park calls.

// Legacy alias: the web map view (MapRightPanel/map/page.tsx) only reads the
// images/activities/entranceFees subset and imports this name specifically.
export type NpsSummary = NpsData;

export async function GET() {
  try {
    const [local, nps] = await Promise.all([
      db.select({ park_code: parks.park_code }).from(parks),
      getNpsParks(),
    ]);
    const result: Record<string, NpsData> = {};
    // More than one of our parks can share an NPS code (sequ + king are both "seki").
    for (const { park_code } of local) {
      const data = nps.get(toNpsCode(park_code));
      if (data) result[park_code] = data;
    }
    return NextResponse.json(result, { headers: NPS_CACHE_HEADERS });
  } catch (error) {
    console.error("Failed to fetch park details:", error);
    return NextResponse.json({});
  }
}
