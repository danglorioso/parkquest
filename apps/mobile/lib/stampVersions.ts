import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StampVersionsResponse } from '@parkquest/types';

// Which parks have a full stamp ({ code: version }, see
// packages/types/src/parkStamps.ts), fetched once per launch and shared by
// every ParkStamp. The last list is saved on the phone, so stamps draw right
// away next launch and offline. null means nothing is known yet.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const KEY = 'pq_stamp_versions';
let versions: Record<string, string> | null = null;
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

function start() {
  if (started) return;
  started = true;
  AsyncStorage.getItem(KEY)
    .then(cached => { if (cached && versions === null) { versions = JSON.parse(cached); emit(); } })
    .catch(() => {});
  fetch(`${BASE}/api/parks/stamps`)
    .then(r => (r.ok ? (r.json() as Promise<StampVersionsResponse>) : null))
    .then(d => {
      if (d?.stamps) {
        versions = d.stamps;
        AsyncStorage.setItem(KEY, JSON.stringify(d.stamps)).catch(() => {});
      } else if (versions === null) versions = {};
      emit();
    })
    .catch(() => {
      // Offline with nothing saved: draw the ring stamps.
      setTimeout(() => { if (versions === null) { versions = {}; emit(); } }, 300);
    });
}

export function useStampVersions(): Record<string, string> | null {
  return useSyncExternalStore(
    cb => { listeners.add(cb); start(); return () => { listeners.delete(cb); }; },
    () => versions,
  );
}

/** Full URL of a stamp image path from stampImagePath. */
export const stampImageUri = (path: string) => `${BASE}${path}`;
