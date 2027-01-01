import { NextResponse } from "next/server";
import { toNpsCode } from "@/lib/npsCodeMap";
import { getNpsParks, NPS_CACHE_HEADERS } from "@/lib/npsParks";
import { isParkCode } from "@/lib/parkCodes";

export type { NpsData, NpsFee, NpsHours, NpsImage } from "@/lib/npsParks";

// Reads the saved list of every park, never one park at a time: the NPS key's
// hourly limit covers the whole site.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;
  if (!(await isParkCode(park_code))) {
    return NextResponse.json({ error: "Park not found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } });
  }

  try {
    const data = (await getNpsParks()).get(toNpsCode(park_code));
    if (!data) {
      return NextResponse.json({ error: "Park not found in NPS API" }, { status: 404 });
    }
    return NextResponse.json(data, { headers: NPS_CACHE_HEADERS });
  } catch {
    return NextResponse.json({ error: "NPS API error" }, { status: 502 });
  }
}
