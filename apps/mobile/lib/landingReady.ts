import { useEffect, useState } from 'react';
import { useIsOnline } from './network';

// The splash waits for the screen people land on (Explore, in the v2.1
// redesign) to show real content, so it doesn't hand off into a skeleton.

/** How long the splash waits for the landing screen's first data before giving up and
 * handing off anyway — mirrors useAuthBootstrapReady's online-aware timeout
 * so a hung/slow first fetch can't stall launch forever, while still giving
 * a real network request a fair chance to land before the splash lifts. */
const LANDING_READY_TIMEOUT_OFFLINE_MS = 2000;
const LANDING_READY_TIMEOUT_ONLINE_MS = 8000;

type Listener = () => void;
let ready = false;
const listeners = new Set<Listener>();

/** Call once the landing screen's first load has resolved — success, error, or
 * an offline/cached fallback all count, since any of those leaves the
 * screen with real content instead of an empty skeleton. */
export function markLandingReady() {
  if (ready) return;
  ready = true;
  listeners.forEach(l => l());
}

/** True once the landing screen's first load has resolved OR the bootstrap timeout
 * elapses, whichever comes first. */
export function useLandingReady(): boolean {
  const online = useIsOnline();
  const [isReady, setIsReady] = useState(ready);

  useEffect(() => {
    if (ready) { setIsReady(true); return; }
    const onReady = () => setIsReady(true);
    listeners.add(onReady);
    const ms = online ? LANDING_READY_TIMEOUT_ONLINE_MS : LANDING_READY_TIMEOUT_OFFLINE_MS;
    const t = setTimeout(onReady, ms);
    return () => { listeners.delete(onReady); clearTimeout(t); };
  }, [online]);

  return isReady;
}
