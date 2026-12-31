import { Image } from 'expo-image';

// Saving images to disk ahead of use, without downloading them again.
//
// expo-image's Image.prefetch (3.0, iOS) never looks in the disk cache for a
// plain URL. It turns SDWebImage's normal cache lookup off for prefetches and
// relies on the "original image" cache instead, which SDWebImage 5.21 only
// reads when a transform changes the cache key. So every call downloaded the
// image again, even with the file already on disk. Explore's National Park stamp popups
// downloaded about three times a launch (Dec 23, 2026: ~45 requests a day for
// each stamp from two test devices). Image views aren't affected: they read
// the normal cache, which is the same file.
//
// This checks the disk first, and remembers what's already on its way this
// session, so a screen that asks again while the first batch is downloading
// doesn't start a second one.

const requested = new Set<string>();

/** Saves images to the disk cache, downloading only the ones not there yet. */
export async function prefetchToDisk(urls: string[]): Promise<boolean> {
  const fresh = [...new Set(urls)].filter(u => !requested.has(u));
  if (!fresh.length) return true;
  fresh.forEach(u => requested.add(u));
  const onDisk = await Promise.all(
    fresh.map(u => Image.getCachePathAsync(u).then(path => !!path, () => false)),
  );
  const missing = fresh.filter((_, i) => !onDisk[i]);
  if (!missing.length) return true;
  // A failed batch can be asked for again; the ones that did arrive are on
  // disk by then and get skipped.
  const retry = () => missing.forEach(u => requested.delete(u));
  try {
    const ok = await Image.prefetch(missing, 'disk');
    if (!ok) retry();
    return ok;
  } catch {
    retry();
    return false;
  }
}
