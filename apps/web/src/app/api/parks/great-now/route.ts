import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import type { GreatNow, GreatNowPark } from '@parkquest/types';
import { db } from '@/lib/db';
import { parks } from '@/lib/db/schema';

// GET /api/parks/great-now — this week's weather and this month's usual crowds
// for every national park, for Explore's "Great in late November" (v2.1
// redesign). An interim stand-in for the real best-time score (see "Best time
// to visit" in docs/design/parkquest-later-backlog.md): only two inputs, both
// real. Weather: the National Weather Service's 7-day forecast (free, no key).
// Crowds: NPS's monthly visitor counts (IRMA), averaged over three years, as a
// share of the park's busiest month. The app ranks the parks, so it can weigh
// the user's interests. Public and the same for everyone, so the CDN caches it.

const UA = { 'User-Agent': 'ParkQuest/1.0 (parkquest.me)' };
const IRMA = 'https://irmaservices.nps.gov/v3/rest/stats/visitation';
// IRMA's unit codes, where they differ from ours.
const IRMA_CODES: Record<string, string> = { king: 'KICA' };
const CONCURRENCY = 8;

interface IrmaRow { Month: number; Year: number; RecreationVisitors: number; UnitCode: string }
interface Period { isDaytime: boolean; temperature: number; probabilityOfPrecipitation?: { value: number | null }; shortForecast?: string }

async function forecastFor(lat: string, lon: string) {
  const la = parseFloat(lat).toFixed(4), lo = parseFloat(lon).toFixed(4);
  // A spot's forecast office never moves: cache the lookup for a month.
  const pts = await fetch(`https://api.weather.gov/points/${la},${lo}`, { headers: UA, next: { revalidate: 60 * 60 * 24 * 30 } });
  if (!pts.ok) return null;
  const url: string | undefined = (await pts.json())?.properties?.forecast;
  if (!url) return null;
  const res = await fetch(url, { headers: UA, next: { revalidate: 60 * 60 * 3 } });
  if (!res.ok) return null;
  const periods: Period[] = (await res.json())?.properties?.periods ?? [];
  const days = periods.filter(p => p.isDaytime), nights = periods.filter(p => !p.isDaytime);
  if (!days.length || !nights.length) return null;
  const avg = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
  return {
    high: avg(days.map(p => p.temperature)),
    low: avg(nights.map(p => p.temperature)),
    rain: avg(periods.map(p => p.probabilityOfPrecipitation?.value ?? 0)),
    snow: periods.some(p => /snow|blizzard/i.test(p.shortForecast ?? '')),
  };
}

/** This month's usual visitors as a share of each park's busiest month (0–1). */
async function crowdShares(codes: string[], month: number): Promise<Map<string, number>> {
  const shares = new Map<string, number>();
  try {
    const units = codes.map(c => (IRMA_CODES[c] ?? c).toUpperCase());
    const last = new Date().getFullYear() - 1;
    const res = await fetch(
      `${IRMA}?unitCodes=${units.join(',')}&startMonth=1&startYear=${last - 3}&endMonth=12&endYear=${last}`,
      { headers: { Accept: 'application/json' }, next: { revalidate: 60 * 60 * 24 * 7 } },
    );
    if (!res.ok) return shares;
    const rows = (await res.json()) as IrmaRow[];
    // unit → month → visits per year
    const byUnit = new Map<string, number[][]>();
    for (const r of rows) {
      if (r.Month < 1 || r.Month > 12) continue;
      const months = byUnit.get(r.UnitCode) ?? Array.from({ length: 12 }, () => []);
      months[r.Month - 1].push(r.RecreationVisitors ?? 0);
      byUnit.set(r.UnitCode, months);
    }
    for (const code of codes) {
      const months = byUnit.get((IRMA_CODES[code] ?? code).toUpperCase());
      if (!months) continue;
      const avgs = months.map(m => (m.length ? m.reduce((s, x) => s + x, 0) / m.length : 0));
      const peak = Math.max(...avgs);
      if (peak > 0) shares.set(code, Math.round((avgs[month] / peak) * 100) / 100);
    }
  } catch { /* crowds are optional */ }
  return shares;
}

export async function GET() {
  try {
    const month = new Date().getMonth();
    const list = await db
      .select({ park_code: parks.park_code, latitude: parks.latitude, longitude: parks.longitude })
      .from(parks)
      .where(eq(parks.is_national_park, true));

    const [shares, forecasts] = await Promise.all([
      crowdShares(list.map(p => p.park_code), month),
      (async () => {
        const out = new Map<string, Awaited<ReturnType<typeof forecastFor>>>();
        let next = 0;
        await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
          while (next < list.length) {
            const p = list[next++];
            if (!p.latitude || !p.longitude) continue;
            out.set(p.park_code, await forecastFor(p.latitude, p.longitude).catch(() => null));
          }
        }));
        return out;
      })(),
    ]);

    const result: GreatNowPark[] = [];
    for (const p of list) {
      const f = forecasts.get(p.park_code);
      if (!f) continue;
      result.push({ park_code: p.park_code, ...f, crowd: shares.get(p.park_code) ?? null });
    }
    const body: GreatNow = { month, parks: result };
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=10800, stale-while-revalidate=86400' },
    });
  } catch (error) {
    console.error('Error building great-now:', error);
    return NextResponse.json({ error: 'Failed to load' }, { status: 500 });
  }
}
