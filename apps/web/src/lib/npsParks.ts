import { unstable_cache } from 'next/cache';

// The National Park Service's list of every park, for the endpoints that send
// all of them at once. Its answer is about 5 MB and Next.js won't cache
// anything over 2 MB, so this asks for 100 parks at a time and keeps only the
// fields ParkQuest shows (under 0.5 MB a page). When a refresh fails, the
// saved copy keeps being served.
//
// Not stored in Neon: reading it there would wake the database for data that
// belongs to NPS and is easy to get again.

export interface NpsImage {
  url: string;
  title: string;
  altText: string;
  credit: string;
}

export interface NpsHours {
  name: string;
  description: string;
  standardHours: Record<string, string>;
  exceptions: { name: string; startDate: string; endDate: string; exceptionHours: Record<string, string> }[];
}

export interface NpsFee {
  cost: string;
  title: string;
  description: string;
}

export interface NpsData {
  images: NpsImage[];
  activities: string[];
  topics: string[];
  operatingHours: NpsHours[];
  entranceFees: NpsFee[];
  directionsInfo: string;
  directionsUrl: string;
  weatherInfo: string;
  phone: string;
  email: string;
  url: string;
  designation: string;
}

interface RawPark {
  parkCode: string;
  images?: Partial<NpsImage>[];
  activities?: { name: string }[];
  topics?: { name: string }[];
  operatingHours?: NpsHours[];
  entranceFees?: NpsFee[];
  directionsInfo?: string;
  directionsUrl?: string;
  weatherInfo?: string;
  contacts?: { phoneNumbers?: { phoneNumber: string }[]; emailAddresses?: { emailAddress: string }[] };
  url?: string;
  designation?: string;
}

const PAGE = 100;
const DAY = 86_400;

const toNpsData = (p: RawPark): NpsData => ({
  images: (p.images ?? []).filter(img => img.url).map(img => ({
    url: img.url!, title: img.title ?? '', altText: img.altText ?? '', credit: img.credit ?? '',
  })),
  activities: (p.activities ?? []).map(a => a.name),
  topics: (p.topics ?? []).map(t => t.name),
  operatingHours: p.operatingHours ?? [],
  entranceFees: (p.entranceFees ?? []).map(({ cost, title, description }) => ({ cost, title, description })),
  directionsInfo: p.directionsInfo ?? '',
  directionsUrl: p.directionsUrl ?? '',
  weatherInfo: p.weatherInfo ?? '',
  phone: p.contacts?.phoneNumbers?.[0]?.phoneNumber ?? '',
  email: p.contacts?.emailAddresses?.[0]?.emailAddress ?? '',
  url: p.url ?? '',
  designation: p.designation ?? '',
});

// Throws on any failure, so a bad answer is never saved. The key goes in a
// header: web addresses end up in logs.
const getPage = unstable_cache(async (start: number) => {
  const res = await fetch(`https://developer.nps.gov/api/v1/parks?limit=${PAGE}&start=${start}`, {
    cache: 'no-store',
    headers: { 'X-Api-Key': process.env.NPS_API_KEY ?? '' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`NPS answered ${res.status}`);
  const raw = await res.json() as { total: string; data: RawPark[] };
  if (!raw.data?.length) throw new Error('NPS sent an empty page of parks');
  return { total: Number(raw.total), parks: raw.data.map(p => [p.parkCode, toNpsData(p)] as const) };
}, ['nps-parks-1'], { revalidate: DAY });

/** Every park NPS lists, by its NPS code. Throws when NPS doesn't answer and there's no saved copy. */
export async function getNpsParks(): Promise<Map<string, NpsData>> {
  const first = await getPage(0);
  const starts = Array.from({ length: Math.max(0, Math.ceil(first.total / PAGE) - 1) }, (_, i) => (i + 1) * PAGE);
  const rest = await Promise.all(starts.map(start => getPage(start)));
  return new Map([first, ...rest].flatMap(page => page.parks));
}

/** Browsers and Vercel's CDN keep the answer a day, and the CDN sends the old one while it gets the next. */
export const NPS_CACHE_HEADERS = { 'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800' };
