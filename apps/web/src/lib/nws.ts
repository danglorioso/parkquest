import { db } from "@/lib/db";
import { parks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

// National Weather Service requests for a park's page. NWS asks each app to
// name itself and give a way to reach it.
const HEADERS = { "User-Agent": "ParkQuest/1.0 (https://parkquest.me)" };

/** An NWS answer, or null if it didn't give one. Kept for `revalidate` seconds. */
export async function nwsJson(url: string, revalidate: number) {
  const res = await fetch(url, { headers: HEADERS, next: { revalidate }, signal: AbortSignal.timeout(15_000) });
  return res.ok ? res.json() : null;
}

/** "44.4090,-68.2473" for a park, or null if it has no location. */
export async function parkPoint(parkCode: string): Promise<string | null> {
  const [park] = await db
    .select({ latitude: parks.latitude, longitude: parks.longitude })
    .from(parks)
    .where(eq(parks.park_code, parkCode));
  if (!park?.latitude || !park?.longitude) return null;
  // NWS redirects a point with trailing zeros, so drop them.
  return [park.latitude, park.longitude].map((v) => String(Number(parseFloat(v).toFixed(4)))).join(",");
}

interface NwsPoint {
  forecast?: string;
  forecastHourly?: string;
  relativeLocation?: { properties?: { city?: string; state?: string; distance?: { value?: number } } };
}

/** The forecast links and closest town for a point. They almost never change. */
export async function nwsPoint(point: string): Promise<NwsPoint | null> {
  return (await nwsJson(`https://api.weather.gov/points/${point}`, 86400))?.properties ?? null;
}

const FAR = 80_000; // meters, about 50 miles

/** "Bar Harbor, ME", or null where the closest town is too far off to mean anything. */
export function nearestTown(point: NwsPoint): string | null {
  const { city, state, distance } = point.relativeLocation?.properties ?? {};
  return city && state && (distance?.value ?? 0) < FAR ? `${city}, ${state}` : null;
}
