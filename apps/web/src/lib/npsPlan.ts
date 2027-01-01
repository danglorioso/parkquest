import { unstable_cache } from 'next/cache';
import type { ParkPlace, ParkPlan, ThingToDo } from '@parkquest/types';
import { npsPage, webUrl } from '@/lib/npsLive';
import { toNpsCode } from '@/lib/npsCodeMap';

// Things to do, visitor centers, campgrounds, and pass details from the
// National Park Service, for park pages.
//
// The key allows 1,000 requests an hour, for the whole site. So these fetch
// every park's list at once, about a dozen requests a day in all, never one
// per park or per visit. Next.js won't cache anything over 2 MB, so only the
// fields shown are kept. When a refresh fails, the saved copy keeps being served.

const DAY = 86_400;
const all = async <T,>(path: string) => (await npsPage<T>(path, 0, 2000)).data;

// ── Things to do ──────────────────────────────────────────────────────────────

interface RawThing {
  id: string; title?: string; url?: string; duration?: string; season?: string[];
  images?: { url?: string }[]; activities?: { name: string }[]; relatedParks?: { parkCode: string }[];
}
interface SavedThing extends Omit<ThingToDo, 'season'> { seasons: string[]; parks: string[] }

/** NPS's "2-4 Hours" as "2–4 hours", and "1-1 Hours" as "1 hour". */
export function durationText(raw: string | undefined): string {
  const m = /^(\d+)(?:\s*-\s*(\d+))?\s*(minute|hour|day)s?$/i.exec(raw?.trim() ?? '');
  if (!m) return '';
  const [, from, to = from, unit] = m;
  if (from === '0') return `Up to ${to} ${unit.toLowerCase()}${to === '1' ? '' : 's'}`;
  return from === to ? `${from} ${unit.toLowerCase()}${from === '1' ? '' : 's'}` : `${from}–${to} ${unit.toLowerCase()}s`;
}

const THINGS_PAGE = 500;
const getThingsPage = unstable_cache(async (start: number) => {
  const { total, data } = await npsPage<RawThing>('thingstodo', start, THINGS_PAGE);
  const things = data.flatMap((t): SavedThing[] => {
    const url = webUrl(t.url), image = webUrl(t.images?.[0]?.url);
    if (!t.title?.trim() || !url || !image) return [];
    const activity = t.activities?.[0]?.name ?? '';
    return [{
      id: t.id, title: t.title.trim(), url, image,
      line: [activity, durationText(t.duration)].filter(Boolean).join(' · '),
      hike: !!t.activities?.some(a => /hiking/i.test(a.name)),
      seasons: t.season ?? [],
      parks: (t.relatedParks ?? []).map(p => p.parkCode),
    }];
  });
  return { total, things };
}, ['nps-things-1'], { revalidate: DAY });

const SEASONS = ['Winter', 'Spring', 'Summer', 'Fall'];
const seasonOf = (now: Date) => SEASONS[Math.floor(((now.getUTCMonth() + 1) % 12) / 3)];

/** "Summer and fall" */
function seasonText(seasons: string[]): string {
  const list = SEASONS.filter(s => seasons.includes(s));
  const text = list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}`;
  return text.charAt(0) + text.slice(1).toLowerCase();
}

async function getThings(code: string, now: Date): Promise<ThingToDo[]> {
  const first = await getThingsPage(0);
  const starts = Array.from({ length: Math.max(0, Math.ceil(first.total / THINGS_PAGE) - 1) }, (_, i) => (i + 1) * THINGS_PAGE);
  const pages = [first, ...await Promise.all(starts.map(start => getThingsPage(start)))];
  const current = seasonOf(now);
  return pages.flatMap(p => p.things)
    .filter(t => t.parks.includes(code))
    .map(({ parks: _parks, seasons, ...t }) => ({ ...t, season: seasons.length && !seasons.includes(current) ? seasonText(seasons) || null : null }))
    // What's in season first; otherwise NPS's own order.
    .sort((a, b) => Number(!!a.season) - Number(!!b.season));
}

// ── Places on the map ─────────────────────────────────────────────────────────

interface RawPlace { id: string; name?: string; parkCode: string; latitude?: string; longitude?: string; url?: string; campsites?: { totalSites?: string } }
type SavedPlace = ParkPlace & { park: string };

const toPlaces = (kind: ParkPlace['kind'], list: RawPlace[]): SavedPlace[] => list.flatMap(p => {
  const latitude = Number(p.latitude), longitude = Number(p.longitude);
  if (!p.name?.trim() || !latitude || !longitude) return [];
  return [{
    park: p.parkCode, id: p.id, kind, name: p.name.trim(), url: webUrl(p.url),
    latitude: +latitude.toFixed(5), longitude: +longitude.toFixed(5),
    sites: Number(p.campsites?.totalSites) || null,
  }];
});

const getVisitorCenters = unstable_cache(async () => toPlaces('visitorCenter', await all<RawPlace>('visitorcenters')), ['nps-visitor-centers-1'], { revalidate: DAY });
const getCampgrounds = unstable_cache(async () => toPlaces('campground', await all<RawPlace>('campgrounds')), ['nps-campgrounds-1'], { revalidate: DAY });

const getPassParks = unstable_cache(async () =>
  (await all<{ parkCode: string; isInteragencyPassAccepted?: boolean }>('feespasses'))
    .filter(p => p.isInteragencyPassAccepted === true).map(p => p.parkCode), ['nps-pass-parks-1'], { revalidate: DAY });

/** Everything for a park, leaving out any list NPS didn't send. `complete` is false when one is missing. */
export async function getParkPlan(parkCode: string, now = new Date()): Promise<{ plan: ParkPlan; complete: boolean }> {
  const code = toNpsCode(parkCode);
  const [things, centers, camps, passes] = await Promise.allSettled([getThings(code, now), getVisitorCenters(), getCampgrounds(), getPassParks()]);
  const places = [centers, camps].flatMap(r => (r.status === 'fulfilled' ? r.value : []))
    .filter(p => p.park === code).map(({ park: _park, ...p }) => p);
  return {
    plan: {
      thingsToDo: things.status === 'fulfilled' ? things.value : [],
      places,
      passAccepted: passes.status === 'fulfilled' && passes.value.includes(code),
    },
    complete: [things, centers, camps, passes].every(r => r.status === 'fulfilled'),
  };
}
