import { NextResponse } from "next/server";
import { toNpsCode } from "@/lib/npsCodeMap";
import { getNpsParks, NPS_CACHE_HEADERS } from "@/lib/npsParks";
import { isParkCode } from "@/lib/parkCodes";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;
  if (!(await isParkCode(park_code))) {
    return NextResponse.json({ error: "Park not found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } });
  }

  try {
    const park = (await getNpsParks()).get(toNpsCode(park_code));
    const images = (park?.images ?? []).map(({ url, title, altText }) => ({ url, title, altText }));
    return NextResponse.json({ images }, { headers: NPS_CACHE_HEADERS });
  } catch {
    return NextResponse.json({ images: [] });
  }
}
