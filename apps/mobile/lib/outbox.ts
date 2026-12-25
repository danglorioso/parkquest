import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { AppState, DeviceEventEmitter } from 'react-native';

import { CLIENT_HEADERS } from '@/lib/clientPlatform';
import { saveDraft } from '@/lib/drafts';
import { badgeOutcome } from '@/lib/moments';
import { fitUnderUploadCap } from '@/lib/uploadImage';
import type { Badge } from '@parkquest/types';

// The outbox (app 2.1.1, docs/v2.2-plan.md): a visit stamped with no signal
// waits here, on the phone, and posts itself once there's a connection. Many
// parks have little or no service, and that's where people log visits.
//
// Each queued visit has its own random ID, sent as the post's client_id, so a
// retry after a dropped response gets the post the server already made
// instead of a second one. POST /api/visits is already safe to repeat (it
// updates that park's visit). Visits send one at a time, oldest first.
//
// Kept per account, under a key with its user ID, like drafts. Signing out
// stops sending but keeps the queue (the sign-out prompt asks first), so an
// expired sign-in never drops a visit: it sends once they sign back in.
// Photos picked offline are files in the app's documents folder
// (OFFLINE_PHOTO_DIR), which iOS doesn't clear the way it clears caches.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const KEY_PREFIX = 'pq-outbox:';
const CHANGE_EVENT = 'pq-outbox-changed';
const RESULT_EVENT = 'pq-outbox-result';
// One bar of signal can hang a request for a minute: past these, it counts as no signal.
const JSON_TIMEOUT_MS = 25_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const BACKOFF_MS = [15_000, 30_000, 60_000, 2 * 60_000, 5 * 60_000, 15 * 60_000];
// Unused offline photos are deleted only once they're this old: a form still
// open, or a draft another account on this phone left, may still need one.
const SWEEP_MIN_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const OFFLINE_PHOTO_DIR = 'offline-photos';

export interface OutboxPark {
  park_code: string;
  name: string;
  states: string;
  is_national_park?: boolean;
}

export interface OutboxItem {
  /** Random; sent as the post's client_id. */
  id: string;
  queued_at: string;
  park: OutboxPark;
  /** The visit's start date, for the waiting card and the Stamped moment. */
  date: { iso: string; precision: 'day' | 'month' | 'year' };
  /** POST /api/visits' body, without photos (added when it sends). */
  visit: Record<string, unknown>;
  caption: string | null;
  /** Uploaded URLs, or file:// paths still to upload. */
  photos: string[];
  /** The log form's draft data, to edit it or turn it back into a draft. */
  draft: Record<string, unknown>;
  draft_id: string;
  /** Set once POST /api/visits has gone through. */
  visit_id?: number;
  tries: number;
  /** Not before this time (ms), after a failed try. */
  next_at?: number;
}

export type OutboxResult =
  | { kind: 'posted'; item: OutboxItem; badges: Badge[] }
  | { kind: 'refused'; item: OutboxItem };

interface Session { userId: string; getToken: () => Promise<string | null> }

let session: Session | null = null;
let items: OutboxItem[] = [];
let ready: Promise<void> = Promise.resolve();
let sending: Promise<void> | null = null;
let sendAgain = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;
let lastOnline = true;
let paused = false;

const keyFor = (userId: string) => `${KEY_PREFIX}${userId}`;
const emit = () => DeviceEventEmitter.emit(CHANGE_EVENT);
const isLocal = (uri: string) => uri.startsWith('file:');

async function persist() {
  if (!session) return;
  try { await AsyncStorage.setItem(keyFor(session.userId), JSON.stringify(items)); } catch { /* full */ }
}

function parse(raw: string | null): OutboxItem[] {
  try {
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(i => i && typeof i.id === 'string' && i.park?.park_code) : [];
  } catch { return []; }
}

// ── Photos kept on the phone ────────────────────────────────────────────────

function photoDir(): Directory {
  const dir = new Directory(Paths.document, OFFLINE_PHOTO_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Copies a picked (cropped) photo out of the cache, which iOS can clear, into
 * the documents folder. Returns its new file:// URI.
 */
export function keepPhotoOffline(uri: string): string {
  const dest = new File(photoDir(), `${Crypto.randomUUID()}.jpg`);
  new File(uri).copy(dest);
  return dest.uri;
}

const offlineName = (uri: string) => {
  const m = uri.match(new RegExp(`/${OFFLINE_PHOTO_DIR}/([^/?#]+)$`));
  return m ? m[1] : null;
};

/**
 * An offline photo's path as of this launch. iOS can move the app's folder
 * when the app updates, so a saved file:// path is rebuilt from the file's
 * name; any other URI comes back as it was.
 */
export function resolveOfflinePhoto(uri: string): string {
  const name = isLocal(uri) ? offlineName(uri) : null;
  if (!name) return uri;
  try { return new File(Paths.document, OFFLINE_PHOTO_DIR, name).uri; } catch { return uri; }
}

/** True when a draft or queued photo is a file on this phone that's still there. */
export function localPhotoExists(uri: string): boolean {
  if (!isLocal(uri)) return true;
  try { return new File(resolveOfflinePhoto(uri)).exists; } catch { return false; }
}

function deleteLocal(uris: string[]) {
  for (const uri of uris.filter(isLocal)) {
    try { const f = new File(resolveOfflinePhoto(uri)); if (f.exists) f.delete(); } catch { /* gone */ }
  }
}

/**
 * Deletes offline photos nothing uses any more (a removed photo, a discarded
 * draft), once they're a month old. `inUse` is every photo the signed-in
 * account's drafts keep. Only runs once an account's queue has loaded, and
 * keeps every photo any account on this phone has queued.
 */
export async function sweepOfflinePhotos(inUse: string[]) {
  await ready;
  if (!session) return;
  let queued: string[] = [];
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(KEY_PREFIX));
    queued = (await AsyncStorage.multiGet(keys)).flatMap(([, raw]) => parse(raw).flatMap(i => i.photos));
  } catch { return; }
  const keep = new Set(
    [...inUse, ...queued, ...items.flatMap(i => i.photos)].map(offlineName).filter((n): n is string => !!n),
  );
  try {
    const dir = new Directory(Paths.document, OFFLINE_PHOTO_DIR);
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (!(entry instanceof File) || keep.has(entry.name)) continue;
      const t = entry.modificationTime;
      if (typeof t === 'number' && Date.now() - t > SWEEP_MIN_AGE_MS) entry.delete();
    }
  } catch { /* try again next time */ }
}

// ── Session ─────────────────────────────────────────────────────────────────

/** Call when an account is signed in: loads its queue and starts sending. */
export function startOutboxSession(userId: string, getToken: () => Promise<string | null>) {
  if (session?.userId === userId) {
    session.getToken = getToken;
    return ready;
  }
  session = { userId, getToken };
  items = [];
  paused = false;
  ready = (async () => {
    let raw: string | null = null;
    try { raw = await AsyncStorage.getItem(keyFor(userId)); } catch { /* none */ }
    if (session?.userId !== userId) return;
    items = parse(raw);
    emit();
  })();
  ready.then(() => kick(true));
  listen();
  return ready;
}

/**
 * Call when signed out. Stops sending but keeps the account's queue on the
 * phone, so nothing waiting is lost if the sign-in only expired.
 */
export function endOutboxSession() {
  if (timer) clearTimeout(timer);
  timer = null;
  const had = items.length > 0;
  session = null;
  items = [];
  if (had) emit();
}

/** Drops everything waiting for this account (sign out "Delete them", or deleting the account). */
export async function clearOutbox(): Promise<void> {
  await ready;
  if (!session) return;
  const photos = items.flatMap(i => i.photos);
  items = [];
  await persist();
  deleteLocal(photos);
  emit();
}

/**
 * Stops sending, once any send in progress is done, until the returned
 * function is called. For deleting the account: nothing may post meanwhile.
 */
export async function pauseOutbox(): Promise<() => void> {
  paused = true;
  if (timer) { clearTimeout(timer); timer = null; }
  await sending?.catch(() => {});
  return () => { paused = false; kick(true); };
}

function listen() {
  if (listening) return;
  listening = true;
  // A connection coming back, or the app coming to the front, tries straight
  // away, whatever the backoff says.
  NetInfo.addEventListener(state => {
    const online = state.isConnected !== false && state.isInternetReachable !== false;
    if (online && !lastOnline) kick(true);
    lastOnline = online;
  });
  AppState.addEventListener('change', state => { if (state === 'active') kick(true); });
}

// ── Queue ───────────────────────────────────────────────────────────────────

export async function getOutbox(): Promise<OutboxItem[]> {
  await ready;
  return items;
}

export function onOutboxChanged(cb: () => void) {
  const sub = DeviceEventEmitter.addListener(CHANGE_EVENT, cb);
  return () => sub.remove();
}

/** Each visit that posts (with any badges it earned), or that the server refused. */
export function onOutboxResult(cb: (r: OutboxResult) => void) {
  const sub = DeviceEventEmitter.addListener(RESULT_EVENT, cb);
  return () => sub.remove();
}

/** visit_id when the visit went through but the post didn't. */
export type OutboxInput = Omit<OutboxItem, 'id' | 'queued_at' | 'tries' | 'next_at'>;

/** Queues a visit. Local photos must already be in OFFLINE_PHOTO_DIR (keepPhotoOffline). */
export async function queueVisit(input: OutboxInput): Promise<OutboxItem | null> {
  await ready;
  if (!session) return null;
  const item: OutboxItem = { ...input, id: Crypto.randomUUID(), queued_at: new Date().toISOString(), tries: 0 };
  items = [...items, item];
  await persist();
  emit();
  kick(true);
  return item;
}

/** Takes a waiting visit out of the queue (Cancel, or Edit, which reopens it as a draft). */
export async function removeFromOutbox(id: string, opts: { keepPhotos?: boolean } = {}): Promise<OutboxItem | null> {
  await ready;
  const item = items.find(i => i.id === id) ?? null;
  if (!item) return null;
  // Mid-send, it may already be on the server: let that finish instead.
  if (sendingId === id) return null;
  items = items.filter(i => i.id !== id);
  await persist();
  if (!opts.keepPhotos) deleteLocal(item.photos);
  emit();
  return item;
}

/** True while this visit is being sent, so it can't be cancelled or edited. */
export function isSending(id: string) {
  return sendingId === id;
}

// ── Sending ─────────────────────────────────────────────────────────────────

let sendingId: string | null = null;
// Set when a step of the current send goes through (a photo, the visit).
let progressed = false;

/** Starts a send now (`force` ignores the backoff), or schedules the next one. */
export function kick(force = false) {
  if (force) {
    items = items.map(i => (i.next_at ? { ...i, next_at: undefined } : i));
  }
  if (timer) { clearTimeout(timer); timer = null; }
  if (sending) { sendAgain = true; return; }
  sending = (async () => {
    do { sendAgain = false; await sendAll(); } while (sendAgain);
  })().finally(() => { sending = null; });
}

type Outcome = 'posted' | 'later' | 'signed-out' | 'refused';

class Refused extends Error {}
class Later extends Error {}
class SignedOut extends Error {}

async function sendAll() {
  await ready;
  const s = session;
  while (s && session === s && items.length && !paused) {
    const item = items[0];
    // In order: a later visit never goes before an earlier one.
    if (item.next_at && item.next_at > Date.now()) {
      timer = setTimeout(() => { timer = null; kick(); }, item.next_at - Date.now());
      return;
    }
    const state = await NetInfo.fetch().catch(() => null);
    if (state && (state.isConnected === false || state.isInternetReachable === false)) return;

    sendingId = item.id;
    progressed = false;
    emit();
    let outcome: Outcome;
    let badges: Badge[] = [];
    try {
      badges = await sendItem(s, item);
      outcome = 'posted';
    } catch (e) {
      outcome = e instanceof Refused ? 'refused' : e instanceof SignedOut ? 'signed-out' : 'later';
    } finally {
      sendingId = null;
    }
    if (session !== s) return;

    const current = items.find(i => i.id === item.id) ?? item;
    if (outcome === 'posted' || outcome === 'refused') {
      items = items.filter(i => i.id !== item.id);
      await persist();
      if (outcome === 'refused') {
        // Not a signal problem: back to a draft, with whatever photos made it
        // up (the rest stay on the phone in the draft), and say so.
        await saveDraft({
          id: current.draft_id, kind: 'visit', park_name: current.park.name,
          edit_visit_id: null, edit_post_id: null,
          draft: { ...current.draft, photos: current.photos },
        });
        DeviceEventEmitter.emit(RESULT_EVENT, { kind: 'refused', item: current } satisfies OutboxResult);
      } else {
        deleteLocal(item.photos);
        DeviceEventEmitter.emit(RESULT_EVENT, { kind: 'posted', item: current, badges } satisfies OutboxResult);
      }
      emit();
      continue;
    }
    if (outcome === 'signed-out') { emit(); return; }
    // No signal, a timeout, or the server having a bad moment: try again later.
    // If part of it went through, there's signal again: back to the shortest wait.
    const tries = progressed ? 1 : current.tries + 1;
    items = items.map(i => (i.id === item.id ? { ...i, tries, next_at: Date.now() + BACKOFF_MS[Math.min(tries - 1, BACKOFF_MS.length - 1)] } : i));
    await persist();
    emit();
  }
}

async function call(token: string, path: string, init: RequestInit, timeoutMs = JSON_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { ...CLIENT_HEADERS, 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    });
    if (res.status === 401) throw new SignedOut();
    if (res.status === 408 || res.status === 429 || res.status >= 500) throw new Later(`HTTP ${res.status}`);
    if (!res.ok) throw new Refused(`HTTP ${res.status}`);
    return res;
  } catch (e) {
    if (e instanceof Refused || e instanceof SignedOut || e instanceof Later) throw e;
    // fetch's network error or our own timeout: no signal.
    throw new Later(String(e));
  } finally {
    clearTimeout(t);
  }
}

/** Updates a queued item in place and saves it, so a later try picks up where this one stopped. */
async function update(id: string, patch: Partial<OutboxItem>) {
  progressed = true;
  items = items.map(i => (i.id === id ? { ...i, ...patch } : i));
  await persist();
}

async function sendItem(s: Session, item: OutboxItem): Promise<Badge[]> {
  let token: string | null = null;
  try { token = await s.getToken(); } catch { throw new Later('token'); }
  if (!token) throw new SignedOut();

  // 1. Photos still on the phone. Each one's URL is saved as soon as it's up.
  let photos = item.photos.map(resolveOfflinePhoto);
  for (let i = 0; i < photos.length; i++) {
    if (!isLocal(photos[i])) continue;
    if (!localPhotoExists(photos[i])) { photos.splice(i--, 1); continue; }
    const { blob, mimeType } = await fitUnderUploadCap(photos[i], 'image/jpeg');
    const res = await call(token, '/api/upload', { method: 'POST', headers: { 'Content-Type': mimeType }, body: blob }, UPLOAD_TIMEOUT_MS);
    const { publicUrl } = await res.json() as { publicUrl: string };
    const local = photos[i];
    photos[i] = publicUrl;
    await update(item.id, { photos });
    deleteLocal([local]);
  }

  // 2. The visit. Safe to repeat: the server updates that park's visit.
  let visitId = items.find(i => i.id === item.id)?.visit_id ?? item.visit_id;
  if (!visitId) {
    const res = await call(token, '/api/visits', {
      method: 'POST',
      body: JSON.stringify({ ...item.visit, photos: photos.length ? photos : null, cover_photo: photos[0] ?? null }),
    });
    const body = await res.json() as { visit?: { id: number } };
    visitId = body.visit?.id;
    if (!visitId) throw new Refused('no visit');
    await update(item.id, { visit_id: visitId });
  }

  // 3. The post, with the client_id that makes a repeat return the first one.
  await call(token, '/api/posts', {
    method: 'POST',
    body: JSON.stringify({
      caption: item.caption,
      photos: photos.length ? photos : null,
      park_code: item.park.park_code,
      visit_id: visitId,
      client_id: item.id,
    }),
  });

  // Badges are checked once it's in.
  const fresh = await s.getToken().catch(() => token);
  return fresh ? (await badgeOutcome(fresh)).badges : [];
}
