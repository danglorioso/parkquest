import { isUserId } from '@/lib/userId';
import { R2_PUBLIC_URL } from '@/lib/r2';

// Cleans what clients send before it's stored. Posts and visits are shown to
// other people, so a value of the wrong shape must never reach the database.
// Anything unusable is dropped rather than refused: older app versions keep
// working, and a visit isn't lost over one bad field.

const MAX_PHOTOS = 30;
const MAX_LIST = 50;

export const TEXT_MAX = { caption: 5000, comment: 2000, notes: 20_000, title: 255, highlight: 1000, bio: 500, name: 100, route: 100_000 } as const;

/** Text up to `max` characters, or null. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // Postgres can't store null characters, or the half of an emoji a cut can leave.
  return value.slice(0, max).replace(/\u0000/g, '').replace(/[\ud800-\udbff]$/, '') || null;
}

/** A photo we host: everything people upload goes through /api/upload. */
export function cleanPhotoUrl(value: unknown): string | null {
  const url = value && typeof value === 'object' && 'url' in value ? value.url : value;
  return typeof url === 'string' && url.length <= 500 && !!R2_PUBLIC_URL && url.startsWith(`${R2_PUBLIC_URL}/`) ? url : null;
}

/** Photo URLs, or null when there are none. */
export function cleanPhotos(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const urls = value.slice(0, MAX_PHOTOS).map(cleanPhotoUrl).filter((u): u is string => u !== null);
  return urls.length > 0 ? urls : null;
}

/** Short labels, such as activities, or null when there are none. */
export function cleanLabels(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const labels = value.slice(0, MAX_LIST).map(v => cleanText(v, 100)).filter((v): v is string => v !== null);
  return labels.length > 0 ? labels : null;
}

/** The people tagged on a visit, or null when there are none. */
export function cleanPeople(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = [...new Set(value.filter(isUserId))].slice(0, MAX_LIST);
  return ids.length > 0 ? ids : null;
}

export const isVisibility = (value: unknown): value is 'public' | 'friends' | 'private' =>
  value === 'public' || value === 'friends' || value === 'private';

const AVATAR_HOSTS = ['img.clerk.com', 'images.clerk.dev'];

/** Whether a profile picture is one Clerk or we host. */
export function isAvatarUrl(value: unknown): value is string {
  if (cleanPhotoUrl(value)) return true;
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && AVATAR_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * A visit's request body with its text, lists, and photos cleaned. Fields that
 * weren't sent stay missing, since an edit leaves those as they are.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function cleanVisitFields(body: any) {
  const b = { ...(body && typeof body === 'object' ? body : {}) };
  const clean = (key: string, fn: (value: unknown) => unknown) => { if (b[key] !== undefined) b[key] = fn(b[key]); };
  clean('photos', cleanPhotos);
  clean('cover_photo', cleanPhotoUrl);
  clean('companions', cleanPeople);
  clean('activities', cleanLabels);
  clean('weather_conditions', cleanLabels);
  clean('title', v => cleanText(v, TEXT_MAX.title));
  clean('highlight', v => cleanText(v, TEXT_MAX.highlight));
  clean('notes', v => cleanText(v, TEXT_MAX.notes));
  clean('route_polyline', v => cleanText(v, TEXT_MAX.route));
  return b;
}
