import { NextResponse } from "next/server";
import { getParkPlan } from "@/lib/npsPlan";
import { isParkCode } from "@/lib/parkCodes";

/** GET /api/parks/[park_code]/plan: things to do, visitor centers, campgrounds, and pass details from NPS. Public. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;
  if (!(await isParkCode(park_code))) {
    return NextResponse.json({ error: "Park not found" }, { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } });
  }
  const { plan, complete } = await getParkPlan(park_code);
  // An answer with a list missing is only kept for a minute.
  return NextResponse.json(plan, {
    headers: { "Cache-Control": complete ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" : "public, max-age=0, s-maxage=60" },
  });
}
