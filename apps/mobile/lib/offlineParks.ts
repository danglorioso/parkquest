import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import type { ParkDetail, NpsData } from './api';

// Same AsyncStorage-blob + DeviceEventEmitter shape as drafts.ts, applied to
// the full parks list so Parks/Map tabs can fall back to it when offline.
const CACHE_KEY = 'pq-parks-offline-cache';
const CHANGE_EVENT = 'pq-parks-offline-changed';

export interface ParksCache {
  parks: ParkDetail[];
  fetchedAt: string; // ISO
}

export async function loadOfflineParks(): Promise<ParksCache | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const cache: ParksCache | null = raw ? JSON.parse(raw) : null;
    // Earlier versions could save a server error in place of the list.
    return Array.isArray(cache?.parks) ? cache : null;
  } catch { return null; }
}

export async function saveOfflineParks(parks: ParkDetail[]): Promise<void> {
  const cache: ParksCache = { parks, fetchedAt: new Date().toISOString() };
  try { await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
  DeviceEventEmitter.emit(CHANGE_EVENT);
}

export function onOfflineParksChanged(cb: () => void) {
  const sub = DeviceEventEmitter.addListener(CHANGE_EVENT, cb);
  return () => sub.remove();
}

// ── Full park detail (NPS) cache ────────────────────────────────────────────────
// Separate blob/key from the base parks list above — deliberately kept apart so
// that the silent background refreshes map.tsx/parks/index.tsx already do against
// the lightweight `/api/parks` list (just the base ParkDetail fields) never clobber
// this richer cache, which is only ever written by the explicit "download for
// offline" action (it requires the much heavier bulk NPS fetch + image prefetch).
// Without this split, any ordinary tab visit while online would silently wipe out
// a user's downloaded gallery/trail/hours/fees data with an empty map.
const NPS_CACHE_KEY = 'pq-parks-nps-offline-cache';
const NPS_CHANGE_EVENT = 'pq-parks-nps-offline-changed';

export interface ParksNpsCache {
  npsByCode: Record<string, NpsData>;
  fetchedAt: string; // ISO
}

export async function loadOfflineParksNps(): Promise<ParksNpsCache | null> {
  try {
    const raw = await AsyncStorage.getItem(NPS_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export async function saveOfflineParksNps(npsByCode: Record<string, NpsData>): Promise<void> {
  const cache: ParksNpsCache = { npsByCode, fetchedAt: new Date().toISOString() };
  try { await AsyncStorage.setItem(NPS_CACHE_KEY, JSON.stringify(cache)); } catch { /* ignore */ }
  DeviceEventEmitter.emit(NPS_CHANGE_EVENT);
}

export function onOfflineParksNpsChanged(cb: () => void) {
  const sub = DeviceEventEmitter.addListener(NPS_CHANGE_EVENT, cb);
  return () => sub.remove();
}

/** About how much the saved park data takes, in bytes (photos not included). */
export async function offlineDataBytes(): Promise<number> {
  try {
    const [a, b] = await Promise.all([AsyncStorage.getItem(CACHE_KEY), AsyncStorage.getItem(NPS_CACHE_KEY)]);
    return (a?.length ?? 0) + (b?.length ?? 0);
  } catch {
    return 0;
  }
}
