import { NextResponse } from "next/server";
import type { ForecastHour } from "@parkquest/types";
import { nwsJson, nwsPoint, parkPoint } from "@/lib/nws";

/** Hour by hour for about six and a half days. Asked for along with the week, since only days it covers can be opened. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> }
) {
  const { park_code } = await params;

  try {
    const point = await parkPoint(park_code);
    if (!point) return NextResponse.json({ error: "Park location not found" }, { status: 404 });

    const url = (await nwsPoint(point))?.forecastHourly;
    const data = url ? await nwsJson(url, 1800) : null;
    if (!data) return NextResponse.json({ error: "NWS hourly forecast failed" }, { status: 502 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hours: ForecastHour[] = (data.properties?.periods ?? []).map((p: any) => ({
      startTime: p.startTime,
      temperature: p.temperature,
      temperatureUnit: p.temperatureUnit,
      shortForecast: p.shortForecast,
      precip: p.probabilityOfPrecipitation?.value ?? null,
      humidity: p.relativeHumidity?.value ?? null,
      windSpeed: p.windSpeed,
      windDirection: p.windDirection,
      isDaytime: p.isDaytime,
    }));

    return NextResponse.json({ hours }, { headers: { "Cache-Control": "public, max-age=1800, s-maxage=1800" } });
  } catch {
    return NextResponse.json({ error: "Failed to fetch hourly weather" }, { status: 500 });
  }
}
