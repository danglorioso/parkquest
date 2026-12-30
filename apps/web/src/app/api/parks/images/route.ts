import { NextResponse } from "next/server";
import { getNpsParks, NPS_CACHE_HEADERS } from "@/lib/npsParks";

// Returns { [park_code]: string }: the first image URL for each NPS park, cached 24h.
export async function GET() {
  try {
    const result: Record<string, string> = {};
    for (const [code, park] of await getNpsParks()) {
      if (park.images[0]) result[code] = park.images[0].url;
    }
    return NextResponse.json(result, { headers: NPS_CACHE_HEADERS });
  } catch (error) {
    console.error("Failed to fetch images:", error);
    return NextResponse.json({ error: "Failed to fetch images" }, { status: 502 });
  }
}
