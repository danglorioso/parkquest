import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@clerk/clerk-expo';

// How many friend requests are waiting for you (v2.1 redesign; Dan, Dec 4):
// the dot on the Feed tab and the count on the feed's People button. One
// shared count, the same way as the notification bells' (see
// useUnreadCount): fetched once on mount, again when the app comes back or a
// push arrives, and set directly by the Friends page and the notifications
// sheet whenever you accept or decline.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const setters = new Set<React.Dispatch<React.SetStateAction<number>>>();
let cached = 0;
let getTokenFn: (() => Promise<string | null>) | null = null;
let appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let notifSub: ReturnType<typeof Notifications.addNotificationReceivedListener> | null = null;

/** Sets the count everywhere, e.g. from the Friends page's own list. */
export function setPendingRequestCount(n: number) {
  cached = n;
  setters.forEach(s => s(n));
}

async function fetchCount(retriesLeft = 4) {
  if (!getTokenFn) return;
  try {
    const tok = await getTokenFn();
    if (!tok) {
      // Cold launch: Clerk may not have restored the session yet.
      if (retriesLeft > 0) setTimeout(() => fetchCount(retriesLeft - 1), 750);
      return;
    }
    const res = await fetch(`${BASE}/api/friends?type=pending_incoming`, {
      headers: { Authorization: `Bearer ${tok}` },
    });
    if (!res.ok) return;
    const list = await res.json();
    if (Array.isArray(list)) setPendingRequestCount(list.length);
  } catch { /* keep the last count */ }
}

/** Re-fetches the count (after answering a request somewhere else). */
export function refreshPendingRequests() { fetchCount(); }

export function usePendingRequestCount(): number {
  const { getToken } = useAuth();
  const [count, setCount] = useState(cached);
  useEffect(() => {
    setters.add(setCount);
    setCount(cached);
    // A module variable, not a dependency: getToken's identity isn't stable.
    getTokenFn = getToken;
    if (setters.size === 1) {
      fetchCount();
      appStateSub = AppState.addEventListener('change', st => { if (st === 'active') fetchCount(); });
      notifSub = Notifications.addNotificationReceivedListener(() => fetchCount());
    }
    return () => {
      setters.delete(setCount);
      if (setters.size === 0) {
        appStateSub?.remove(); appStateSub = null;
        notifSub?.remove(); notifSub = null;
        getTokenFn = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return count;
}
