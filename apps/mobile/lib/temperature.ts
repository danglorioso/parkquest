import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultTempUnit, tempIn, type TempUnit } from '@parkquest/types';

// °F or °C for every temperature in the app (Settings › Preferences ›
// Temperature). Kept on the phone; until it's picked, it follows the phone's
// region (US → °F, most other places → °C).

const KEY = 'pq-temperature-unit';

function phoneDefault(): TempUnit {
  try { return defaultTempUnit(Intl.DateTimeFormat().resolvedOptions().locale); } catch { return 'F'; }
}

let unit: TempUnit = phoneDefault();
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => unit;

function loadOnce() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then(v => { if ((v === 'F' || v === 'C') && v !== unit) { unit = v; emit(); } })
    .catch(() => {});
}

export function useTemperatureUnit(): TempUnit {
  loadOnce();
  return useSyncExternalStore(subscribe, snapshot);
}

export function setTemperatureUnit(next: TempUnit) {
  unit = next;
  loaded = true;
  emit();
  AsyncStorage.setItem(KEY, next).catch(() => {});
}

/** `fmt(72)` → "72°" or "22°" in the chosen unit; `from` is the forecast's own unit. */
export function useFormatTemp() {
  const u = useTemperatureUnit();
  return (value: number, from?: string | null) => `${tempIn(value, u, from)}°`;
}
