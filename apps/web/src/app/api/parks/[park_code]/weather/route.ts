import { NextResponse } from "next/server";
import type { WeatherForecast } from "@parkquest/types";
import { nearestTown, nwsJson, nwsPoint, parkPoint } from "@/lib/nws";

/** The next seven days, day and night. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;

  try {
    const point = await parkPoint(park_code);
    if (!point) return NextResponse.json({ error: "Park location not found" }, { status: 404 });

    const spot = await nwsPoint(point);
    if (!spot?.forecast) return NextResponse.json({ error: "NWS points lookup failed" }, { status: 502 });

    const data = await nwsJson(spot.forecast, 3600);
    if (!data) return NextResponse.json({ error: "NWS forecast fetch failed" }, { status: 502 });

    const forecast: WeatherForecast = {
      place: nearestTown(spot),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      periods: (data.properties?.periods ?? []).slice(0, 14).map((p: any) => ({
        name: p.name,
        startTime: p.startTime,
        endTime: p.endTime,
        temperature: p.temperature,
        temperatureUnit: p.temperatureUnit,
        shortForecast: p.shortForecast,
        detailedForecast: p.detailedForecast,
        precip: p.probabilityOfPrecipitation?.value ?? null,
        icon: p.icon,
        windSpeed: p.windSpeed,
        windDirection: p.windDirection,
        isDaytime: p.isDaytime,
      })),
    };

    return NextResponse.json(forecast, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=1800, stale-while-revalidate=600" },
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch weather" }, { status: 500 });
  }
}
