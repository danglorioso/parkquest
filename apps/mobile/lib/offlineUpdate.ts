import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { prefetchToDisk } from './imagePrefetch';
import { getParks, getParksNpsAll, type ParkDetail } from './api';
import { loadOfflineParksNps, saveOfflineParks, saveOfflineParksNps } from './offlineParks';
import { npsImage } from './npsImage';
import { offlineStampsComplete, saveOfflineStamps } from './offlineStamps';
import { getOfflineAutoUpdate, getOfflinePhotos, getOfflineStamps } from './settings';

// Saving park data for offline (v2.1 redesign, Settings › Offline data): every
// park's details, with "Include park photos" on, one photo per park, and with
// "Include all stamps" on, every park's stamp.
// "Update automatically" refreshes it weekly, on Wi-Fi.

const WEEK = 7 * 24 * 60 * 60 * 1000;
const PHOTO_BATCH = 12;

export interface OfflineProgress { what: 'photos'; done: number; total: number }

let running: Promise<number> | null = null;

/** Each park's cover photo into expo-image's disk cache, a batch at a time. */
export async function saveParkPhotos(parks: ParkDetail[], onProgress?: (p: OfflineProgress) => void) {
  // The same resized URL every screen asks for, or the cache misses.
  const urls = [...new Set(parks.map(p => p.image_url).filter((u): u is string => !!u).map(u => npsImage(u)))];
  for (let i = 0; i < urls.length; i += PHOTO_BATCH) {
    // Only the photos not saved yet: Image.prefetch itself downloads every one
    // again each week (lib/imagePrefetch). A few missing photos are fine.
    await prefetchToDisk(urls.slice(i, i + PHOTO_BATCH)).catch(() => {});
    onProgress?.({ what: 'photos', done: Math.min(i + PHOTO_BATCH, urls.length), total: urls.length });
  }
}

/** Downloads the park list and every park's details, then the photos and stamps if they're on. Returns the park count. */
export function updateOfflineData(
  token: string,
  onProgress?: (p: OfflineProgress) => void,
): Promise<number> {
  if (running) return running;
  running = (async () => {
    const [parks, nps] = await Promise.all([getParks(token), getParksNpsAll(token)]);
    // An empty answer for the details (NPS down, or no key) would overwrite a
    // good cache with nothing.
    if (Object.keys(nps).length === 0 && parks.length > 0) throw new Error('Park details unavailable');
    await Promise.all([saveOfflineParks(parks), saveOfflineParksNps(nps)]);
    if (await getOfflinePhotos()) await saveParkPhotos(parks, onProgress);
    // A few missing stamps are fine: the next update gets them.
    if (await getOfflineStamps()) await saveOfflineStamps().catch(() => {});
    return parks.length;
  })().finally(() => { running = null; });
  return running;
}

/**
 * Update automatically: once the app is open (or comes back) on Wi-Fi, and
 * the saved details are a week old or missing, refresh them quietly.
 */
export function useOfflineAutoUpdate(signedIn: boolean, getToken: () => Promise<string | null>) {
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  useEffect(() => {
    if (!signedIn) return;
    const check = async () => {
      if (running || !(await getOfflineAutoUpdate())) return;
      const net = await NetInfo.fetch();
      if (net.type !== 'wifi' || net.isConnected === false) return;
      const saved = await loadOfflineParksNps();
      if (saved && Date.now() - new Date(saved.fetchedAt).getTime() < WEEK) {
        // Include all stamps was turned on with no signal, the app closed before
        // they were all saved, or iOS cleared them.
        if (await getOfflineStamps() && !offlineStampsComplete()) saveOfflineStamps().catch(() => {});
        return;
      }
      const token = await getTokenRef.current();
      if (token) updateOfflineData(token).catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') check(); });
    return () => sub.remove();
  }, [signedIn]);
}
