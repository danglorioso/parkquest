import { useEffect, useState } from 'react';

// Each park's NPS activity and topic names, lowercase, for matching the newer
// interests (see INTEREST_TAGS in @parkquest/types). Loaded once per session
// from the public /api/parks/activities and /topics.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

let cached: Map<string, Set<string>> | null = null;
let loading: Promise<Map<string, Set<string>> | null> | null = null;

export const cachedParkTags = () => cached;

export function loadParkTags(): Promise<Map<string, Set<string>> | null> {
  if (cached) return Promise.resolve(cached);
  if (loading) return loading;
  loading = Promise.all([
    fetch(`${BASE}/api/parks/activities`).then(r => (r.ok ? r.json() : {})),
    fetch(`${BASE}/api/parks/topics`).then(r => (r.ok ? r.json() : {})),
  ]).then(([acts, tops]: [Record<string, string[]>, Record<string, string[]>]) => {
    const map = new Map<string, Set<string>>();
    for (const src of [acts, tops]) {
      for (const [code, names] of Object.entries(src ?? {})) {
        const set = map.get(code) ?? new Set<string>();
        (names ?? []).forEach(n => set.add(n.toLowerCase()));
        map.set(code, set);
      }
    }
    cached = map;
    return map;
  }).catch(() => null).finally(() => { loading = null; });
  return loading;
}

export function useParkTags(): Map<string, Set<string>> | null {
  const [tags, setTags] = useState(cached);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadParkTags().then(t => { if (alive && t) setTags(t); });
    return () => { alive = false; };
  }, []);
  return tags;
}
