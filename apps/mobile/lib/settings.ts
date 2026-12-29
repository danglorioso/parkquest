import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_MAP_VIEW, type MapShow, type MapView, type UserPreferences } from '@parkquest/types';

export type DefaultVisibility = 'public' | 'friends' | 'private';

const KEY = 'pq-default-visibility';
const FALLBACK: DefaultVisibility = 'public';

export async function getDefaultVisibility(): Promise<DefaultVisibility> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw === 'public' || raw === 'friends' || raw === 'private' ? raw : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

export async function setDefaultVisibility(v: DefaultVisibility): Promise<void> {
  try { await AsyncStorage.setItem(KEY, v); } catch { /* ignore */ }
}

// Which park designations the map + all-parks list start with enabled —
// user-configurable (Settings › Default map view). Until it's changed: National
// Parks only (v2.1 redesign; it was every type).
const PARK_TYPES_KEY = 'pq-default-park-types';
export const DEFAULT_PARK_TYPES = ['national_park'];

export async function getDefaultParkTypes(): Promise<string[]> {
  const fallback = DEFAULT_PARK_TYPES;
  try {
    const raw = await AsyncStorage.getItem(PARK_TYPES_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(x => typeof x === 'string') ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export async function setDefaultParkTypes(keys: string[]): Promise<void> {
  try { await AsyncStorage.setItem(PARK_TYPES_KEY, JSON.stringify(keys)); } catch { /* ignore */ }
}

// ── Default map view (v2.1 redesign, Settings › Default map view) ──────────────
// What the map shows first: all parks, visited, bucket list or to go. With
// the park types above it's also saved to your account (map_view in
// /api/preferences), so another phone gets it; the phone's copy is used first.

const MAP_SHOW_KEY = 'pq-default-map-show';
const MAP_SHOWS: MapShow[] = ['all', 'visited', 'bucket_list', 'to_go'];
const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export async function getDefaultMapShow(): Promise<MapShow> {
  try {
    const raw = await AsyncStorage.getItem(MAP_SHOW_KEY);
    return MAP_SHOWS.includes(raw as MapShow) ? (raw as MapShow) : DEFAULT_MAP_VIEW.show;
  } catch {
    return DEFAULT_MAP_VIEW.show;
  }
}

async function keepMapViewOnPhone(view: MapView) {
  try { await AsyncStorage.setItem(MAP_SHOW_KEY, view.show); } catch { /* ignore */ }
  await setDefaultParkTypes(view.park_types);
}

/** Saves the default map view on the phone, then to your account. */
export async function saveDefaultMapView(view: MapView, token: string | null): Promise<void> {
  await keepMapViewOnPhone(view);
  if (!token || view.park_types.length === 0) return;
  try {
    await fetch(`${API}/api/preferences`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ map_view: view }),
    });
  } catch { /* the phone's copy still applies */ }
}

/** Your account's default map view, if you've saved one; also kept on the phone. */
export async function syncDefaultMapView(token: string): Promise<MapView | null> {
  try {
    const res = await fetch(`${API}/api/preferences`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const view = (await res.json() as UserPreferences).map_view;
    if (!view) return null;
    await keepMapViewOnPhone(view);
    return view;
  } catch {
    return null;
  }
}

// ── Offline data (Settings › Offline data) ───────────────────────────────────
// Update automatically: weekly, on Wi-Fi (on unless turned off). Include park
// photos: one photo per park (off unless turned on; Dan, Dec 4). Include all
// stamps: lib/offlineStamps.ts (off unless turned on; Dan, Dec 29).

const OFFLINE_AUTO_KEY = 'pq-offline-auto-update';
const OFFLINE_PHOTOS_KEY = 'pq-offline-photos';
const OFFLINE_STAMPS_KEY = 'pq-offline-stamps';

async function getFlag(key: string, fallback: boolean): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? fallback : raw === '1';
  } catch {
    return fallback;
  }
}

async function setFlag(key: string, on: boolean) {
  try { await AsyncStorage.setItem(key, on ? '1' : '0'); } catch { /* ignore */ }
}

export const getOfflineAutoUpdate = () => getFlag(OFFLINE_AUTO_KEY, true);
export const setOfflineAutoUpdate = (on: boolean) => setFlag(OFFLINE_AUTO_KEY, on);
export const getOfflinePhotos = () => getFlag(OFFLINE_PHOTOS_KEY, false);
export const setOfflinePhotos = (on: boolean) => setFlag(OFFLINE_PHOTOS_KEY, on);
export const getOfflineStamps = () => getFlag(OFFLINE_STAMPS_KEY, false);
export const setOfflineStamps = (on: boolean) => setFlag(OFFLINE_STAMPS_KEY, on);
