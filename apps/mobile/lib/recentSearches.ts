import AsyncStorage from '@react-native-async-storage/async-storage';

// Recent searches (tester, Dec 18): the parks and people you opened from
// Search, newest first, shown at the top of Search's suggestions. Kept on the
// phone for each account, never sent anywhere.

export type RecentSearch =
  | {
      kind: 'park';
      park_code: string;
      name: string;
      states: string;
      is_national_park?: boolean;
      designation?: string | null;
    }
  | {
      kind: 'user';
      clerk_user_id: string;
      username: string | null;
      display_name: string | null;
      avatar_url: string | null;
    };

const MAX = 5;

const keyFor = (userId: string | null | undefined) => `search.recent.v1.${userId ?? 'signed-out'}`;
const idOf = (r: RecentSearch) => (r.kind === 'park' ? `park:${r.park_code}` : `user:${r.clerk_user_id}`);

export async function loadRecentSearches(userId: string | null | undefined): Promise<RecentSearch[]> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return (list as RecentSearch[])
      .filter(r => r && (r.kind === 'park' ? !!r.park_code : r.kind === 'user' && !!r.clerk_user_id))
      .slice(0, MAX);
  } catch {
    return [];
  }
}

/** Puts the item first (moving it up if it was already there) and returns the new list. */
export async function addRecentSearch(userId: string | null | undefined, item: RecentSearch): Promise<RecentSearch[]> {
  const list = await loadRecentSearches(userId);
  const next = [item, ...list.filter(r => idOf(r) !== idOf(item))].slice(0, MAX);
  try { await AsyncStorage.setItem(keyFor(userId), JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export async function clearRecentSearches(userId: string | null | undefined): Promise<void> {
  try { await AsyncStorage.removeItem(keyFor(userId)); } catch { /* ignore */ }
}

export const recentSearchId = idOf;
