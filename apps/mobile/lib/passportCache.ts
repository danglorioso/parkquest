import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FavoritePark } from '@parkquest/types';

// The You tab's last loaded passport (profile, visits, badges, and counts),
// saved on the phone for each account so the page draws real data the
// moment it opens and refreshes underneath (Dan, Dec 22: it was a full-screen
// spinner until four requests finished). Never sent anywhere; removed on
// sign-out (clearPassportCaches, from the root layout).

const PREFIX = 'pq-passport-cache.v1.';
const keyFor = (userId: string) => `${PREFIX}${userId}`;

export interface PassportParkScopes {
  national_park?: { visited: number; total: number };
  all?: { visited: number; total: number };
}

export interface PassportCache {
  profile?: { username: string; display_name: string | null; bio: string | null; avatar_url: string | null };
  visits?: any[];
  badges?: any[];
  // /api/badges' stats.parkScopes, as it came.
  parkScopes?: PassportParkScopes;
  friendCount?: number;
  /** Your ranked favorite parks (2.2). */
  favorites?: FavoritePark[];
  savedAt?: string; // ISO
}

export async function loadPassportCache(userId: string): Promise<PassportCache | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const c: unknown = raw ? JSON.parse(raw) : null;
    return c && typeof c === 'object' ? (c as PassportCache) : null;
  } catch {
    return null;
  }
}

/** Merges the parts that loaded this time into what was saved before. */
export async function savePassportCache(userId: string, parts: PassportCache): Promise<void> {
  try {
    const prev = (await loadPassportCache(userId)) ?? {};
    const next: PassportCache = { ...prev, ...parts, savedAt: new Date().toISOString() };
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(next));
  } catch { /* ignore: the page just loads from the network next time */ }
}

/** Every account's saved passport; called when no one is signed in. */
export async function clearPassportCaches(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch { /* ignore */ }
}
