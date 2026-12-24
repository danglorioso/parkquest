"use client";

import { useSyncExternalStore } from "react";
import type { StampVersionsResponse } from "@parkquest/types";

// Which parks have a full stamp ({ code: version }, see
// packages/types/src/parkStamps.ts), fetched once per page load and shared by
// every ParkStamp. The last list is kept in localStorage so stamps draw at
// once on the next visit; null means nothing is known yet.

const KEY = "pq_stamp_versions";
const INKS_KEY = "pq_stamp_inks";
let versions: Record<string, string> | null = null;
let inks: Record<string, string> = {};
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function fetchVersions() {
  fetch("/api/parks/stamps", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<StampVersionsResponse>) : null))
    .then((d) => {
      if (d?.stamps) {
        versions = d.stamps;
        inks = d.inks ?? {};
        try {
          localStorage.setItem(KEY, JSON.stringify(d.stamps));
          localStorage.setItem(INKS_KEY, JSON.stringify(inks));
        } catch { /* blocked */ }
      } else if (versions === null) versions = {};
      emit();
    })
    .catch(() => { if (versions === null) { versions = {}; emit(); } });
}

function start() {
  if (started) return;
  started = true;
  try {
    const cached = localStorage.getItem(KEY);
    const cachedInks = localStorage.getItem(INKS_KEY);
    if (cachedInks) inks = JSON.parse(cachedInks);
    if (cached) { versions = JSON.parse(cached); emit(); }
  } catch { /* blocked or bad JSON: wait for the fetch */ }
  fetchVersions();
}

/** Fetches the list again, e.g. after an admin uploads or removes a stamp. */
export function refreshStampVersions() {
  started = true;
  fetchVersions();
}

export function useStampVersions(): Record<string, string> | null {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); start(); return () => { listeners.delete(cb); }; },
    () => versions,
    () => null,
  );
}

/** Each full stamp's own ink ("#RRGGBB" by park code); empty until known. */
export function useStampInks(): Record<string, string> {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); start(); return () => { listeners.delete(cb); }; },
    () => inks,
    () => NO_INKS,
  );
}
const NO_INKS: Record<string, string> = {};
