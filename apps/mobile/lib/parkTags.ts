import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Each park's NPS activity and topic names, lowercase, for matching interests
// and trips to parks (INTEREST_TAGS and taste.ts in @parkquest/types). From the
// public /api/parks/activities and /topics, once per session. They can take a
// few seconds and rarely change, so the last ones are kept on the phone: a
// launch uses those, and the fresh ones are for the next launch.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const KEY = 'pq.park-tags.v1';

type Tags = Map<string, Set<string>>;
let cached: Tags | null = null;
let loading: Promise<Tags | null> | null = null;

export const cachedParkTags = () => cached;

async function fetchTags(): Promise<Tags | null> {
  try {
    const sources = await Promise.all(['activities', 'topics'].map(async kind => {
      const r = await fetch(`${BASE}/api/parks/${kind}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json() as Record<string, string[]>;
    }));
    const map: Tags = new Map();
    for (const src of sources) {
      for (const [code, names] of Object.entries(src ?? {})) {
        const set = map.get(code) ?? new Set<string>();
        (names ?? []).forEach(n => set.add(n.toLowerCase()));
        map.set(code, set);
      }
    }
    if (!map.size) return null;
    AsyncStorage.setItem(KEY, JSON.stringify([...map].map(([code, names]) => [code, [...names]]))).catch(() => {});
    return map;
  } catch {
    return null;
  }
}

async function savedTags(): Promise<Tags | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? new Map((JSON.parse(raw) as [string, string[]][]).map(([code, names]) => [code, new Set(names)])) : null;
  } catch {
    return null;
  }
}

export function loadParkTags(): Promise<Tags | null> {
  if (cached) return Promise.resolve(cached);
  loading ??= (async () => {
    const fresh = fetchTags();
    cached = (await savedTags()) ?? (await fresh);
    return cached;
  })().finally(() => { loading = null; });
  return loading;
}

export function useParkTags(): Tags | null {
  const [tags, setTags] = useState(cached);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadParkTags().then(t => { if (alive && t) setTags(t); });
    return () => { alive = false; };
  }, []);
  return tags;
}
