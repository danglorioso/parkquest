import { unstable_cache } from 'next/cache';
import type { AlertKind, ParkAlert, ParkWebcam } from '@parkquest/types';
import { toNpsCode } from '@/lib/npsCodeMap';

// Alerts and webcams from the National Park Service, for park pages.
//
// NPS sends every park's alerts (about 650) or webcams (about 290) in one
// answer, so each list is fetched once and shared by all parks. When a refresh
// fails, the saved copy keeps being served.

const MINUTE = 60;
const DAY = 86_400;

/** One page of an NPS list. Throws on any failure, so a bad answer is never saved. */
export async function npsPage<T>(path: string, start: number, limit: number): Promise<{ total: number; data: T[] }> {
  const res = await fetch(`https://developer.nps.gov/api/v1/${path}?limit=${limit}&start=${start}`, {
    cache: 'no-store',
    headers: { 'X-Api-Key': process.env.NPS_API_KEY ?? '' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`NPS answered ${res.status}`);
  const raw = await res.json() as { total?: string; data?: T[] };
  if (!raw.data?.length) throw new Error(`NPS sent no ${path}`);
  return { total: Number(raw.total), data: raw.data };
}

const npsList = async <T,>(path: string) => (await npsPage<T>(path, 0, 2000)).data;

export const webUrl = (url: string | undefined): string | null =>
  url && /^https?:\/\//i.test(url.trim()) && URL.canParse(url.trim()) ? url.trim() : null;

// ── Alerts ────────────────────────────────────────────────────────────────────

interface RawAlert { id: string; parkCode: string; category: string; title: string; description?: string; url?: string }

const KINDS: Record<string, AlertKind> = { Danger: 'danger', 'Park Closure': 'closure', Caution: 'caution' };

const getAllAlerts = unstable_cache(async () =>
  (await npsList<RawAlert>('alerts')).filter(a => a.title?.trim()).map(a => ({
    park: a.parkCode,
    alert: {
      id: a.id,
      kind: KINDS[a.category] ?? 'info',
      title: a.title.trim(),
      description: a.description?.trim() ?? '',
      url: webUrl(a.url),
    } satisfies ParkAlert,
  })), ['nps-alerts-1'], { revalidate: 10 * MINUTE });

/** A park's alerts now. Throws when NPS doesn't answer and there's no saved copy. */
export async function getParkAlerts(parkCode: string): Promise<ParkAlert[]> {
  const code = toNpsCode(parkCode);
  return (await getAllAlerts()).filter(a => a.park === code).map(a => a.alert);
}

// ── Webcams ───────────────────────────────────────────────────────────────────

interface RawWebcam { id: string; title: string; url: string; status: string; isStreaming: boolean; relatedParks?: { parkCode: string }[] }

const PAGE_URL = /^https:\/\/www\.nps\.gov\/media\/webcam\/view\.htm\?id=[\w-]+$/i;

const getAllWebcams = unstable_cache(async () =>
  (await npsList<RawWebcam>('webcams'))
    .filter(w => w.status === 'Active' && PAGE_URL.test(w.url) && w.title?.trim() && !/^test$/i.test(w.title.trim()))
    .map(w => ({
      id: w.id, title: w.title.trim(), url: w.url, streaming: !!w.isStreaming,
      parks: (w.relatedParks ?? []).map(p => p.parkCode),
    })), ['nps-webcams-1'], { revalidate: DAY });

// Pictures only come from government sites. NPS's pages also embed cameras run
// by private companies; those show as a link to the NPS page.
const PICTURE_HOSTS = new Set(['www.nps.gov', 'volcanoes.usgs.gov']);

const decode = (s: string) => s
  .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&#(\d{1,6});/g, (_, d: string) => String.fromCharCode(Number(d)))
  .replace(/&amp;/g, '&');

/** The address of the camera's current picture on its NPS page, or null. */
export function pictureOnPage(html: string): string | null {
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = decode(/\bsrc=["']([^"']+)/i.exec(tag)?.[1] ?? '');
    if (!src.startsWith('https://') || !URL.canParse(src)) continue;
    // The first full address is the camera's; the rest of the page's own images are relative.
    const url = new URL(src);
    return PICTURE_HOSTS.has(url.hostname) && !url.port && /\.(jpe?g|png|webp)$/i.test(url.pathname) ? url.href : null;
  }
  return null;
}

// The API's own webcam images are old sample photos (some from 2020), and most
// webcams have none. The current picture is only on the webcam's page.
const getPictureUrl = unstable_cache(async (page: string) => {
  const res = await fetch(page, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`NPS answered ${res.status}`);
  return pictureOnPage(await res.text());
}, ['nps-webcam-picture-1'], { revalidate: DAY });

/** The camera's picture, if it was taken in the last day. Broken cameras keep their last one up for months. */
async function currentPicture(page: string): Promise<ParkWebcam['image']> {
  try {
    const url = await getPictureUrl(page);
    if (!url) return null;
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6_000) });
    const taken = Date.parse(res.headers.get('last-modified') ?? '');
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/') || !(Date.now() - taken < DAY * 1000)) return null;
    // The address never changes, so the time goes in it: a new picture isn't
    // hidden behind a saved copy of the last one.
    const fresh = new URL(url);
    fresh.searchParams.set('t', String(taken / 1000));
    return { url: fresh.href, takenAt: new Date(taken).toISOString() };
  } catch {
    return null;
  }
}

/** A park's working webcams, the ones with a picture first. Throws when NPS doesn't answer and there's no saved copy. */
export async function getParkWebcams(parkCode: string): Promise<ParkWebcam[]> {
  const code = toNpsCode(parkCode);
  const cams = (await getAllWebcams()).filter(w => w.parks.includes(code));
  const withPictures = await Promise.all(cams.map(async ({ id, title, url, streaming }) =>
    ({ id, title, url, streaming, image: await currentPicture(url) })));
  // Some parks list one camera several times.
  const seen = new Set<string>();
  const unique = withPictures.filter(w => !w.image || (!seen.has(w.image.url) && seen.add(w.image.url)));
  const rank = (w: ParkWebcam) => (w.image ? 0 : w.streaming ? 1 : 2);
  return unique.sort((a, b) => rank(a) - rank(b));
}
