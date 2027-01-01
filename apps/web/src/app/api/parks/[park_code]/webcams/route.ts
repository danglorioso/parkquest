import { NextResponse } from "next/server";
import { getParkWebcams } from "@/lib/npsLive";
import { isParkCode } from "@/lib/parkCodes";

/** GET /api/parks/[park_code]/webcams: the park's webcams from NPS. Public. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;
  if (!(await isParkCode(park_code))) {
    return NextResponse.json({ error: "Park not found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } });
  }
  try {
    // Cameras send a new picture every few minutes, so this is kept for minutes, not a day.
    return NextResponse.json(await getParkWebcams(park_code), {
      headers: { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=600" },
    });
  } catch {
    return NextResponse.json({ error: "NPS isn't answering" }, { status: 502, headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
