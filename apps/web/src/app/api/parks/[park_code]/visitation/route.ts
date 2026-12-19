import { NextResponse } from 'next/server';
import type { ParkVisitation } from '@parkquest/types';
import { toNpsCode } from '@/lib/npsCodeMap';
import { isParkCode } from '@/lib/parkCodes';

// GET /api/parks/:park_code/visitation — how busy a park is each month, from
// NPS's own visitor counts (the IRMA statistics service, public, no key).
// Averages recreation visits over the last three full years, which smooths out
// one-off years. Powers the park page's "When people visit" chart (v2.1
// redesign). NPS publishes a year's numbers the following spring, so a year
// with any month missing is left out. Public: no account needed.

const IRMA = 'https://irmaservices.nps.gov/v3/rest/stats/visitation';
const YEARS = 3;

interface IrmaRow { Month: number; Year: number; RecreationVisitors: number }

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ park_code: string }> },
) {
  const { park_code } = await params;
  if (!/^[a-z]{4}$/.test(park_code)) {
    return NextResponse.json({ error: 'Invalid park code' }, { status: 400 });
  }
  if (!(await isParkCode(park_code))) {
    return NextResponse.json({ error: 'Park not found' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } });
  }
  const unit = toNpsCode(park_code).toUpperCase();
  const lastYear = new Date().getFullYear() - 1;
  // One extra year back, in case last year isn't published yet.
  const url = `${IRMA}?unitCodes=${unit}&startMonth=1&startYear=${lastYear - YEARS}&endMonth=12&endYear=${lastYear}`;

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      // NPS updates these once a year; a week's cache is plenty.
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!res.ok) return NextResponse.json(empty(park_code));
    const rows = (await res.json()) as IrmaRow[];

    const byYear = new Map<number, number[]>();
    for (const r of rows) {
      if (r.Month < 1 || r.Month > 12) continue;
      const months = byYear.get(r.Year) ?? new Array(12).fill(-1);
      months[r.Month - 1] = r.RecreationVisitors ?? 0;
      byYear.set(r.Year, months);
    }
    // The newest full years (all 12 months reported), at most three.
    const years = [...byYear.entries()]
      .filter(([, m]) => m.every(v => v >= 0))
      .sort((a, b) => b[0] - a[0])
      .slice(0, YEARS);
    if (!years.length) return NextResponse.json(empty(park_code));

    const months = Array.from({ length: 12 }, (_, i) =>
      Math.round(years.reduce((sum, [, m]) => sum + m[i], 0) / years.length));
    if (months.every(v => v === 0)) return NextResponse.json(empty(park_code));

    const body: ParkVisitation = {
      park_code,
      months,
      years: years.map(([y]) => y).sort((a, b) => a - b),
    };
    // Public and yearly, so Vercel's CDN can answer repeat requests at once.
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
    });
  } catch (error) {
    console.error('Error fetching NPS visitation:', error);
    return NextResponse.json(empty(park_code));
  }
}

const empty = (park_code: string): ParkVisitation => ({ park_code, months: null, years: [] });
