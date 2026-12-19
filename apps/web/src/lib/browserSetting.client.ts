"use client";

import { useSyncExternalStore } from "react";

/**
 * A choice kept in this browser (Temperature, Distance), shared by every
 * component and tab. Until it's picked it's `fallback(navigator.language)`;
 * `server` while rendering on the server.
 */
export function browserSetting<T extends string>(key: string, valid: readonly T[], fallback: (locale: string | null) => T, server: T) {
  const event = key;

  function current(): T {
    try {
      const v = localStorage.getItem(key);
      if (v && (valid as readonly string[]).includes(v)) return v as T;
    } catch { /* private mode */ }
    return fallback(typeof navigator !== "undefined" ? navigator.language : null);
  }

  function subscribe(onChange: () => void) {
    const onStorage = (e: StorageEvent) => { if (e.key === key) onChange(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(event, onChange);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener(event, onChange); };
  }

  return {
    use(): T {
      return useSyncExternalStore(subscribe, current, () => server);
    },
    set(next: T) {
      try { localStorage.setItem(key, next); } catch { /* private mode */ }
      window.dispatchEvent(new Event(event));
    },
  };
}
