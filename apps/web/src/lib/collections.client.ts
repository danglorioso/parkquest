"use client";

import type { Collection } from "@parkquest/types";

// The collections (GET /api/collections), loaded once per page session and
// shared by Explore and the park guide (match line).

let cache: Collection[] | null = null;
let loading: Promise<Collection[] | null> | null = null;

export const cachedCollections = () => cache;

export function loadCollections(): Promise<Collection[] | null> {
  if (cache) return Promise.resolve(cache);
  if (loading) return loading;
  loading = fetch("/api/collections")
    .then(r => (r.ok ? r.json() : null))
    .then((d: { collections?: Collection[] } | null) => { cache = d?.collections ?? null; return cache; })
    .catch(() => null)
    .finally(() => { loading = null; });
  return loading;
}
