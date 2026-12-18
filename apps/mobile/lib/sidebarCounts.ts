import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getBadges, getOwnProfile, getVisits } from '@/lib/api';

// The iPad sidebar's numbers and name (v2.1 redesign; components/PadSidebar.tsx):
// Journal entries, badges earned of all, and your name and @handle. Shared by
// every subscriber, fetched once when the sidebar mounts, again when the app
// comes back or a tab changes (at most every 30s), and set directly by the
// You page whenever it loads the same data.

export interface SidebarCounts {
  journal?: number;
  badgesEarned?: number;
  badgesTotal?: number;
  name?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}

let cached: SidebarCounts = {};
const setters = new Set<(c: SidebarCounts) => void>();
let getTokenFn: (() => Promise<string | null>) | null = null;
let lastFetch = 0;
let badgesFetched = false;
let inFlight = false;

export function setSidebarCounts(patch: SidebarCounts) {
  cached = { ...cached, ...patch };
  setters.forEach(s => s(cached));
}

/** Journal entries are the dated visits (as on the You page's Journal tab). */
export function journalCount(visits: { is_bucket_list?: boolean | null; visited_date?: string | null }[]) {
  return visits.filter(v => !v.is_bucket_list && v.visited_date).length;
}

/**
 * Fetch the counts again. `force` skips the 30s limit. GET /api/badges also
 * awards newly earned badges, so it runs once a launch; the You page keeps it
 * fresh after that.
 */
export async function refreshSidebarCounts(force = false) {
  if (!getTokenFn || inFlight) return;
  if (!force && Date.now() - lastFetch < 30_000) return;
  inFlight = true;
  lastFetch = Date.now();
  try {
    const token = await getTokenFn();
    if (!token) return;
    const [profile, visits, badges] = await Promise.allSettled([
      getOwnProfile(token),
      getVisits(token),
      badgesFetched ? Promise.reject(new Error('skip')) : getBadges(token),
    ]);
    const patch: SidebarCounts = {};
    if (profile.status === 'fulfilled') {
      patch.name = profile.value.display_name;
      patch.username = profile.value.username;
      patch.avatarUrl = profile.value.avatar_url;
    }
    if (visits.status === 'fulfilled') patch.journal = journalCount(visits.value);
    if (badges.status === 'fulfilled') {
      badgesFetched = true;
      patch.badgesEarned = badges.value.badges.filter(b => b.earned).length;
      patch.badgesTotal = badges.value.badges.length;
    }
    setSidebarCounts(patch);
  } catch {
    // Keep the last numbers.
  } finally {
    inFlight = false;
  }
}

/**
 * The sidebar's counts. Pass Clerk's getToken through a ref (never put it in
 * a dependency array).
 */
export function useSidebarCounts(getToken: () => Promise<string | null>): SidebarCounts {
  const [counts, setCounts] = useState(cached);
  getTokenFn = getToken;
  useEffect(() => {
    setters.add(setCounts);
    setCounts(cached);
    refreshSidebarCounts(true);
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') refreshSidebarCounts();
    });
    return () => {
      setters.delete(setCounts);
      sub.remove();
    };
  }, []);
  return counts;
}
