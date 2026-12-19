"use client";

import { useSyncExternalStore } from "react";
import { defaultTempUnit, tempIn, type TempUnit } from "@parkquest/types";

// °F or °C for every temperature on the site (Settings › Appearance ›
// Temperature), as in the app. Kept in this browser; until it's picked, it
// follows the browser's language region (US → °F, most other places → °C).

const KEY = "pq-temperature-unit";
const EVENT = "pq-temperature-unit";

function current(): TempUnit {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "F" || v === "C") return v;
  } catch { /* private mode */ }
  return defaultTempUnit(typeof navigator !== "undefined" ? navigator.language : null);
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) onChange(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onChange);
  return () => { window.removeEventListener("storage", onStorage); window.removeEventListener(EVENT, onChange); };
}

export function useTemperatureUnit(): TempUnit {
  // °F while rendering on the server; the browser's choice right after.
  return useSyncExternalStore(subscribe, current, () => "F");
}

export function setTemperatureUnit(unit: TempUnit) {
  try { localStorage.setItem(KEY, unit); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}

/** `fmt(72)` → "72°" or "22°" in the chosen unit; `from` is the forecast's own unit. */
export function useFormatTemp() {
  const unit = useTemperatureUnit();
  return (value: number, from?: string | null) => `${tempIn(value, unit, from)}°`;
}
