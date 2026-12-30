import { NextResponse } from "next/server";
import { getNpsParks, NPS_CACHE_HEADERS } from "@/lib/npsParks";

// Returns { [park_code]: string[] } for all NPS parks, cached 24h.
export async function GET() {
  try {
    const result: Record<string, string[]> = {};
    for (const [code, park] of await getNpsParks()) result[code] = park.activities;
    return NextResponse.json(result, { headers: NPS_CACHE_HEADERS });
  } catch (error) {
    console.error("Failed to fetch activities:", error);
    return NextResponse.json({ error: "Failed to fetch activities" }, { status: 502 });
  }
}
