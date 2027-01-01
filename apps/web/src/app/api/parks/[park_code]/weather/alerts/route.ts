import { NextResponse } from "next/server";
import type { WeatherAlert } from "@parkquest/types";
import { nwsJson, parkPoint } from "@/lib/nws";

const RANK = ["Extreme", "Severe", "Moderate", "Minor", "Unknown"];

/** NWS watches, warnings, and advisories in effect where the park is, worst first. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;

  try {
    const point = await parkPoint(park_code);
    if (!point) return NextResponse.json({ error: "Park location not found" }, { status: 404 });

    // Kept only two minutes, since a warning can be minutes long.
    const data = await nwsJson(`https://api.weather.gov/alerts/active?status=actual&point=${point}`, 120);
    if (!data) return NextResponse.json({ error: "NWS alerts failed" }, { status: 502 });

    const alerts: WeatherAlert[] = (data.features ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((f: any) => f.properties)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((p: any) => p?.event && p.messageType !== "Cancel")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((p: any): WeatherAlert => ({
        id: p.id,
        event: p.event,
        severity: RANK.includes(p.severity) ? p.severity : "Unknown",
        onset: p.onset ?? p.effective ?? null,
        ends: p.ends ?? null,
        expires: p.expires ?? null,
        area: p.areaDesc ?? "",
        description: p.description ?? "",
        instruction: p.instruction ?? null,
        sender: p.senderName ?? "National Weather Service",
      }))
      .sort((a: WeatherAlert, b: WeatherAlert) => RANK.indexOf(a.severity) - RANK.indexOf(b.severity));

    return NextResponse.json({ alerts }, { headers: { "Cache-Control": "public, max-age=120, s-maxage=120" } });
  } catch {
    return NextResponse.json({ error: "Failed to fetch weather alerts" }, { status: 500 });
  }
}
