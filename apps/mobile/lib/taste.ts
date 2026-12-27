import { useEffect, useMemo, useRef, useState } from 'react';
import { buildTaste, type Taste, type TasteTrip } from '@parkquest/types';
import { useAuth } from '@clerk/clerk-expo';
import { activeInterests, cachedInterests, loadInterests, onInterestsChange } from '@/lib/interests';
import { cachedCollections, loadCollections } from '@/lib/collections';
import { cachedParkTags, loadParkTags } from '@/lib/parkTags';

/**
 * How well parks fit you (packages/types/src/taste.ts), for screens that don't
 * already load the interests, collections and tags. Null until everything is
 * in, so a match never shows one number and then another. `trips` is all of
 * your visits; null while they load.
 */
export function useTaste(trips: readonly TasteTrip[] | null): Taste | null {
  const { getToken } = useAuth();
  // Clerk's getToken changes identity every render: a ref, never a dependency.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [interests, setInterests] = useState(cachedInterests);
  const [collections, setCollections] = useState(cachedCollections);
  const [tags, setTags] = useState(cachedParkTags);
  const [settled, setSettled] = useState(() => !!(cachedInterests() && cachedCollections() && cachedParkTags()));

  useEffect(() => {
    let alive = true;
    const off = onInterestsChange(() => setInterests(cachedInterests()));
    Promise.all([
      getTokenRef.current().catch(() => null).then(tok => (tok ? loadInterests(tok) : null)),
      loadCollections(),
      loadParkTags(),
    ]).then(([i, c, t]) => {
      if (!alive) return;
      setInterests(i); setCollections(c); setTags(t); setSettled(true);
    });
    return () => { alive = false; off(); };
  }, []);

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
