import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * A choice kept on the phone (Temperature, Distance): read once from
 * storage, shared by every screen, and saved when it changes. Until it's
 * picked it's `fallback()`, e.g. from the phone's region.
 */
export function deviceSetting<T extends string>(key: string, valid: readonly T[], fallback: () => T) {
  let value: T = fallback();
  let loaded = false;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach(l => l());
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  const snapshot = () => value;

  function loadOnce() {
    if (loaded) return;
    loaded = true;
    AsyncStorage.getItem(key)
      .then(v => { if (v && (valid as readonly string[]).includes(v) && v !== value) { value = v as T; emit(); } })
      .catch(() => {});
  }

  return {
    use(): T {
      loadOnce();
      return useSyncExternalStore(subscribe, snapshot);
    },
    set(next: T) {
      value = next;
      loaded = true;
      emit();
      AsyncStorage.setItem(key, next).catch(() => {});
    },
  };
}

/** The phone's locale, like "en-US". */
export function phoneLocale(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().locale; } catch { return null; }
}
