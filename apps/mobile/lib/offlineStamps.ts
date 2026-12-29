import { useSyncExternalStore } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { stampImagePath, type StampVersionsResponse } from '@parkquest/types';
import { stampImageUri } from './stampVersions';

// Every park's stamp saved on the phone (Settings › Offline data › Include all
// stamps, off unless turned on: about 10 MB; Dan, Dec 29). A stamp is one ink
// on a clear background, so one picture per park is enough: ParkStamp tints it
// to whatever ink a screen needs, at any size. They're kept as our own files
// rather than in the image cache, so turning the setting off can remove them.
// The cache folder, because they can be downloaded again: iOS leaves it out of
// backups, and may empty it when the phone is full.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// 180 a minute, so all of them take about two minutes. The server turns away a
// connection that makes over 300 API requests a minute, and everything else in
// the app counts toward that too.
const BATCH = 6;
const BATCH_MS = 2000;
/** The pictures' width in device pixels. */
export const SAVED_STAMP_PX = 512;

export interface SavedStamp { version: string; uri: string }

const dir = () => new Directory(Paths.cache, 'offline-stamps');
// <park code>__<version>.png
const fileName = (code: string, version: string) => `${code}__${version}.png`;
// Written once every stamp is saved, so a download cut short is picked up again.
const DONE = 'complete';

let saved: Map<string, SavedStamp> | null = null;
const listeners = new Set<() => void>();

function readFolder(): Map<string, SavedStamp> {
  const out = new Map<string, SavedStamp>();
  try {
    const d = dir();
    if (!d.exists) return out;
    for (const f of d.list()) {
      const m = /^(.+?)__(.+)\.png$/.exec(f.name);
      if (m) out.set(m[1], { version: m[2], uri: f.uri });
    }
  } catch { /* none saved */ }
  return out;
}

const current = () => (saved ??= readFolder());
function changed() {
  saved = null;
  listeners.forEach(l => l());
}

/** The stamps saved on the phone, by park code. */
export function useSavedStamps(): Map<string, SavedStamp> {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    current,
  );
}

export function offlineStampBytes(): number {
  try {
    const d = dir();
    return d.exists ? d.size ?? 0 : 0;
  } catch {
    return 0;
  }
}

/** Whether every stamp was saved, as of the last download. */
export function offlineStampsComplete(): boolean {
  try { return new File(dir(), DONE).exists; } catch { return false; }
}

export interface StampProgress { done: number; total: number }
let progress: StampProgress | null = null;
const progressListeners = new Set<() => void>();
function setProgress(p: StampProgress | null) {
  progress = p;
  progressListeners.forEach(l => l());
}

/** How far a download has got, or null when none is running. It carries on when the screen that started it closes. */
export function useStampProgress(): StampProgress | null {
  return useSyncExternalStore(
    cb => { progressListeners.add(cb); return () => { progressListeners.delete(cb); }; },
    () => progress,
  );
}

// Turning the setting off starts a new round, which stops the round before it.
let round = 0;
let running: { round: number; promise: Promise<boolean> } | null = null;

/**
 * Downloads the stamps that aren't saved yet or have changed. False if the
 * setting was turned off partway; throws if any couldn't be saved.
 */
export function saveOfflineStamps(): Promise<boolean> {
  if (running?.round === round) return running.promise;
  const mine = round;
  const before = running?.promise.catch(() => {}) ?? Promise.resolve();
  const promise = before.then(() => download(mine)).finally(() => {
    if (running?.promise === promise) running = null;
  });
  running = { round: mine, promise };
  return promise;
}

async function download(mine: number): Promise<boolean> {
  const stopped = () => mine !== round;
  if (stopped()) return false;
  setProgress({ done: 0, total: 0 });
  try {
    const res = await fetch(`${BASE}/api/parks/stamps`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { stamps } = await res.json() as StampVersionsResponse;
    if (stopped()) return false;
    const folder = dir();
    folder.create({ intermediates: true, idempotent: true });
    const marker = new File(folder, DONE);
    const have = readFolder();
    const all = Object.entries(stamps);
    const missing = all.filter(([code, version]) => have.get(code)?.version !== version);
    if (missing.length && marker.exists) marker.delete();
    let done = all.length - missing.length;
    let failed = 0;
    setProgress({ done, total: all.length });
    for (let i = 0; i < missing.length; i += BATCH) {
      const next = new Promise(r => setTimeout(r, BATCH_MS));
      await Promise.all(missing.slice(i, i + BATCH).map(async ([code, version]) => {
        // Downloaded under another name first, so a broken-off download never
        // counts as a saved stamp.
        const part = new File(folder, `${code}.part`);
        try {
          if (part.exists) part.delete();
          await File.downloadFileAsync(
            stampImageUri(stampImagePath(code, version, { theme: 'light', format: 'png', width: SAVED_STAMP_PX })),
            part,
          );
          const old = have.get(code);
          if (old) new File(old.uri).delete();
          part.move(new File(folder, fileName(code, version)));
          done += 1;
        } catch { failed += 1; }
      }));
      if (stopped()) return false;
      setProgress({ done, total: all.length });
      if (i + BATCH < missing.length) await next;
      if (stopped()) return false;
    }
    if (failed) throw new Error(`${failed} stamps not saved`);
    if (!marker.exists) marker.create();
    return true;
  } finally {
    // The last few may have landed after the folder was removed.
    if (stopped()) removeFolder();
    setProgress(null);
    changed();
  }
}

function removeFolder() {
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch { /* gone */ }
}

/** Removes every saved stamp, and stops a download that's running. */
export function removeOfflineStamps() {
  round += 1;
  removeFolder();
  changed();
}
