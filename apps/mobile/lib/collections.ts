import type { Collection, CollectionDetail } from '@parkquest/types';
import { distanceMiles } from '@/lib/location';

// Collections (v2.1 redesign): curated park lists from GET /api/collections,
// kept for the rest of the app open. "Near you" has no saved parks: the
// device works them out from where you are.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// About a day's drive, as the crow flies.
const NEAR_YOU_MILES = 400;
const NEAR_YOU_MIN = 3;
const NEAR_YOU_MAX = 12;

let cached: Collection[] | null = null;

export function cachedCollections() {
  return cached;
}

export async function loadCollections(): Promise<Collection[] | null> {
  if (cached) return cached;
  try {
    const res = await fetch(`${BASE}/api/collections`);
    if (!res.ok) return null;
    cached = (await res.json()).collections ?? [];
    return cached;
  } catch {
    return null;
  }
}

export async function loadCollection(slug: string): Promise<CollectionDetail | null> {
  try {
    const res = await fetch(`${BASE}/api/collections/${encodeURIComponent(slug)}`);
    if (!res.ok) return null;
    return (await res.json()).collection ?? null;
  } catch {
    return null;
  }
}

/**
 * National Parks within about a day's drive, nearest first. Always at least
 * the nearest few, so someone far from every park still gets a list.
 */
export function nearYouCodes(
  parks: { park_code: string; latitude: string | null; longitude: string | null; is_national_park?: boolean }[],
  at: { lat: number; lng: number },
): string[] {
  const byDistance = parks
    .filter(p => p.is_national_park && p.latitude && p.longitude)
    .map(p => ({ code: p.park_code, d: distanceMiles(at.lat, at.lng, parseFloat(p.latitude!), parseFloat(p.longitude!)) }))
    .sort((a, b) => a.d - b.d);
  const within = byDistance.filter(p => p.d <= NEAR_YOU_MILES);
  return (within.length >= NEAR_YOU_MIN ? within : byDistance.slice(0, NEAR_YOU_MIN))
    .slice(0, NEAR_YOU_MAX)
    .map(p => p.code);
}
