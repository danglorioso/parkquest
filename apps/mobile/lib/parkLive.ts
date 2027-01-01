import { useEffect, useState } from 'react';
import type { ParkAlert, ParkPlace, ParkPlan, ParkWebcam } from '@parkquest/types';

// A park's NPS alerts, webcams, and trip planning details, for its page. Public, so no sign-in token.
// Optional: when NPS doesn't answer, or with no signal, the page shows none of them.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
/** How long a park's last answer still shows while the next one loads. Closures change through the day. */
const KEEP_MS = 30 * 60_000;

interface Live { alerts: ParkAlert[]; webcams: ParkWebcam[]; plan: ParkPlan }
const NONE: Live = { alerts: [], webcams: [], plan: { thingsToDo: [], places: [], passAccepted: false } };
const cache = new Map<string, { live: Live; at: number }>();

const saved = (id: string): Live => {
  const hit = cache.get(id);
  return hit && Date.now() - hit.at < KEEP_MS ? hit.live : NONE;
};

export function useParkLive(parkCode: string, isOnline: boolean): Live {
  const [state, setState] = useState(() => ({ id: parkCode, live: saved(parkCode) }));

  useEffect(() => {
    setState({ id: parkCode, live: saved(parkCode) });
    if (!parkCode || !isOnline) return;
    let cancelled = false;
    const load = <K extends keyof Live>(kind: K) => {
      fetch(`${BASE}/api/parks/${parkCode}/${kind}`)
        .then(r => (r.ok ? r.json() as Promise<Live[K]> : null))
        .then(data => {
          if (!data) return;
          const live = { ...saved(parkCode), [kind]: data };
          cache.set(parkCode, { live, at: Date.now() });
          if (!cancelled) setState({ id: parkCode, live });
        })
        .catch(() => {});
    };
    load('alerts');
    load('webcams');
    load('plan');
    return () => { cancelled = true; };
  }, [parkCode, isOnline]);

  // One park's closures never show on another, even for a frame.
  return state.id === parkCode ? state.live : NONE;
}

/**
 * Just the visitor centers and campgrounds, for the Map tab. The park's own
 * sheet has usually loaded them by then.
 */
export function useParkPlaces(parkCode: string | null): ParkPlace[] {
  const [loaded, setLoaded] = useState<{ id: string; places: ParkPlace[] } | null>(null);
  const ready = parkCode ? saved(parkCode).plan : NONE.plan;

  useEffect(() => {
    if (!parkCode || saved(parkCode).plan !== NONE.plan) return;
    let cancelled = false;
    fetch(`${BASE}/api/parks/${parkCode}/plan`)
      .then(r => (r.ok ? r.json() as Promise<ParkPlan> : null))
      .then(plan => {
        if (!plan) return;
        cache.set(parkCode, { live: { ...saved(parkCode), plan }, at: Date.now() });
        if (!cancelled) setLoaded({ id: parkCode, places: plan.places });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [parkCode]);

  return ready !== NONE.plan ? ready.places : loaded && loaded.id === parkCode ? loaded.places : NONE.plan.places;
}
