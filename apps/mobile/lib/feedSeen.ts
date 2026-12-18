import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useAuth } from '@clerk/clerk-expo';

// New posts from friends since you last looked at the Feed (v2.1 redesign; Dan,
// Dec 5), for the Feed tab's badge. When you last looked is kept on this
// phone; the count comes from /api/feed/new-count. Shared the same way as
// the bell's unread count: fetched on mount, when the app comes back and
// when a push arrives, and zeroed whenever the Feed is on screen.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const KEY = 'pq-feed-seen-at';

const setters = new Set<React.Dispatch<React.SetStateAction<number>>>();
let cached = 0;
let seenAt: string | null = null;
let getTokenFn: (() => Promise<string | null>) | null = null;
let appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let notifSub: ReturnType<typeof Notifications.addNotificationReceivedListener> | null = null;

function broadcast(n: number) {
  cached = n;
  setters.forEach(s => s(n));
}

async function loadSeenAt(): Promise<string> {
  if (seenAt) return seenAt;
  try { seenAt = await AsyncStorage.getItem(KEY); } catch { /* fall through */ }
  if (!seenAt) {
    // First time: start from now, so older posts don't light the badge.
    seenAt = new Date().toISOString();
    try { await AsyncStorage.setItem(KEY, seenAt); } catch { /* ignore */ }
  }
  return seenAt;
}

async function fetchCount(retriesLeft = 4) {
  if (!getTokenFn) return;
  try {
    const tok = await getTokenFn();
    if (!tok) {
      if (retriesLeft > 0) setTimeout(() => fetchCount(retriesLeft - 1), 750);
      return;
    }
    const since = await loadSeenAt();
    const res = await fetch(`${BASE}/api/feed/new-count?since=${encodeURIComponent(since)}`, {
      headers: { Authorization: `Bearer ${tok}` },
    });
    if (!res.ok) return;
    const { count } = await res.json() as { count?: number };
    broadcast(count ?? 0);
  } catch { /* keep the last count */ }
}

/** The Feed is on screen: everything up to now counts as seen. */
export function markFeedSeen() {
  seenAt = new Date().toISOString();
  AsyncStorage.setItem(KEY, seenAt).catch(() => {});
  broadcast(0);
}

export function useNewFriendPosts(): number {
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
