"use client";

import { useEffect, useMemo, useState } from "react";
import { buildTaste, type Taste, type TasteTrip } from "@parkquest/types";
import { activeInterests, cachedInterests, loadInterests, onInterestsChange } from "@/lib/interests.client";
import { cachedCollections, loadCollections } from "@/lib/collections.client";

// Each park's NPS activity and topic names, lowercase, loaded once per page
// session (as in the app's lib/parkTags.ts).
type Tags = Map<string, Set<string>>;
let tagCache: Tags | null = null;
let loading: Promise<Tags | null> | null = null;

function loadParkTags(): Promise<Tags | null> {
  if (tagCache) return Promise.resolve(tagCache);
  loading ??= Promise.all(["activities", "topics"].map(k => fetch(`/api/parks/${k}`).then(r => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<Record<string, string[]>>;
  })))
    .then(sources => {
      const map: Tags = new Map();
      for (const src of sources) {
        for (const [code, names] of Object.entries(src ?? {})) {
          const set = map.get(code) ?? new Set<string>();
          (names ?? []).forEach(n => set.add(n.toLowerCase()));
          map.set(code, set);
        }
      }
      return (tagCache = map);
    })
    .catch(() => null)
    .finally(() => { loading = null; });
  return loading;
}

/**
 * How well parks fit you (packages/types/src/taste.ts), the same as the app's
 * useTaste. Null until everything is in, so a match never shows one number and
 * then another. `trips` is all of your visits; null while they load, or to
 * leave the match out (signed out).
 */
export function useTaste(trips: readonly TasteTrip[] | null): Taste | null {
  const [interests, setInterests] = useState(cachedInterests);
  const [collections, setCollections] = useState(cachedCollections);
  const [tags, setTags] = useState<Tags | null>(() => tagCache);
  const [settled, setSettled] = useState(false);
  const wanted = trips !== null;

  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    const off = onInterestsChange(() => { const s = cachedInterests(); setInterests(s && { ...s }); });
    Promise.all([loadInterests(), loadCollections(), loadParkTags()]).then(([i, c, t]) => {
      if (!alive) return;
      setInterests(i); setCollections(c); setTags(t); setSettled(true);
    });
    return () => { alive = false; off(); };
  }, [wanted]);

  const active = activeInterests(interests);
  const activeKey = active.join();
  return useMemo(
    () => (settled && trips && collections
      ? buildTaste({ collections, tags, interests: active, trips, now: new Date() })
      : null),
    // `active` is rebuilt every render; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settled, trips, collections, tags, activeKey],
  );
}
