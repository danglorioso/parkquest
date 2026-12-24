import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, DeviceEventEmitter } from 'react-native';
import {
  DRAFT_CACHE_PREFIX, LEGACY_DRAFT_KEYS, MAX_DRAFTS, draftCacheKey, mergeDrafts,
  type CachedDraft, type DraftCache, type DraftKind, type PastTripsDraftData, type VisitDraftData, type VisitDraftEntry,
} from '@parkquest/types';

// Log drafts belong to the account, not the device (design v2.1.1 §2.1.1.2). The
// server keeps them (/api/drafts, MAX_DRAFTS per account, shared with the
// web), and this device keeps a copy for the signed-in account only, under a
// key with its user ID, so drafts still save with no signal and the tab bar's
// dot shows straight away. Signing out deletes the copy.
//
// Saves go to the copy at once and reach the server a few seconds later
// (PUSH_DELAY_MS), or straight away on flushDrafts(). A draft the server
// doesn't have yet is `pending` and is sent again on the next sync.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const CHANGE_EVENT = 'pq-drafts-changed';
const PUSH_DELAY_MS = 4000;
const FLUSH_TIMEOUT_MS = 4000;

export { MAX_DRAFTS };
export type { CachedDraft, DraftKind, PastTripsDraftData, VisitDraftData };

/** What a log form saves. The time is added here. */
export type DraftInput = Omit<VisitDraftEntry, 'saved_at'>;

interface Session { userId: string; getToken: () => Promise<string | null> }

let session: Session | null = null;
let cache: DraftCache = { drafts: [], deleted: [] };
let ready: Promise<void> = Promise.resolve();
let syncing: Promise<void> | null = null;
let syncAgain = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let paused = false;
let watchingForeground = false;

const emit = () => DeviceEventEmitter.emit(CHANGE_EVENT);
const newestFirst = (list: CachedDraft[]) =>
  [...list].sort((a, b) => b.saved_at.localeCompare(a.saved_at)).slice(0, MAX_DRAFTS);

function parseCache(raw: string | null): DraftCache {
  try {
    const c = raw ? JSON.parse(raw) : null;
    return { drafts: Array.isArray(c?.drafts) ? c.drafts : [], deleted: Array.isArray(c?.deleted) ? c.deleted : [] };
  } catch { return { drafts: [], deleted: [] }; }
}

async function persist() {
  if (!session) return;
  try { await AsyncStorage.setItem(draftCacheKey(session.userId), JSON.stringify(cache)); } catch { /* full */ }
}

async function removeCopies(keep?: string) {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const stale = keys.filter(k => k.startsWith(DRAFT_CACHE_PREFIX) && k !== keep);
    if (stale.length) await AsyncStorage.multiRemove(stale);
  } catch { /* ignore */ }
}

/**
 * Drafts saved before the v2.1 redesign have no owner. They go to the account
 * signed in now only if it's the one this device last remembered
 * (lib/lastAccount); otherwise they're deleted, so nobody sees someone else's.
 */
async function claimLegacyDrafts(userId: string, lastUserId: string | null) {
  try {
    const [[, visitRaw], [, pastRaw]] = await AsyncStorage.multiGet([LEGACY_DRAFT_KEYS.visit, LEGACY_DRAFT_KEYS.past_trips]);
    if (!visitRaw && !pastRaw) return;
    if (lastUserId === userId) {
      type OldVisit = { id: string; savedAt: string; parkName?: string; editVisitId?: number; editPostId?: number | null; draft: VisitDraftData };
      type OldPast = { id: string; savedAt: string } & PastTripsDraftData;
      const visits: OldVisit[] = visitRaw ? JSON.parse(visitRaw) : [];
      const past: OldPast[] = pastRaw ? JSON.parse(pastRaw) : [];
      const claimed: CachedDraft[] = [
        ...visits.map(v => ({
          id: v.id, kind: 'visit' as const, park_name: v.parkName ?? null,
          edit_visit_id: v.editVisitId ?? null, edit_post_id: v.editPostId ?? null,
          draft: v.draft as Record<string, unknown>, saved_at: v.savedAt, pending: true,
        })),
        ...past.map(p => ({
          id: p.id, kind: 'past_trips' as const, park_name: null, edit_visit_id: null, edit_post_id: null,
          draft: { picked: p.picked, dates: p.dates }, saved_at: p.savedAt, pending: true,
        })),
      ].filter(d => d.id && d.saved_at && d.draft);
      const ids = new Set(claimed.map(d => d.id));
      cache = { ...cache, drafts: newestFirst([...claimed, ...cache.drafts.filter(d => !ids.has(d.id))]) };
      await persist();
    }
  } catch { /* unreadable: deleted below */ }
  try { await AsyncStorage.multiRemove([LEGACY_DRAFT_KEYS.visit, LEGACY_DRAFT_KEYS.past_trips]); } catch { /* ignore */ }
}

/**
 * Call when an account is signed in, before lib/lastAccount is updated to it.
 * Loads that account's copy, deletes any other account's, claims drafts from
 * before the v2.1 redesign, then syncs with the server.
 */
export function startDraftsSession(userId: string, getToken: () => Promise<string | null>, lastUserId: string | null) {
  if (session?.userId === userId) {
    session.getToken = getToken;
    return ready;
  }
  session = { userId, getToken };
  cache = { drafts: [], deleted: [] };
  paused = false;
  ready = (async () => {
    await removeCopies(draftCacheKey(userId));
    let raw: string | null = null;
    try { raw = await AsyncStorage.getItem(draftCacheKey(userId)); } catch { /* none */ }
    if (session?.userId !== userId) return;
    cache = parseCache(raw);
    await claimLegacyDrafts(userId, lastUserId);
    emit();
  })();
  ready.then(() => syncDrafts());
  if (!watchingForeground) {
    watchingForeground = true;
    // Picks up drafts saved on another device.
    AppState.addEventListener('change', state => { if (state === 'active') syncDrafts(); });
  }
  return ready;
}

/** Call when signed out: forgets the account's drafts on this device (the server keeps them). */
export function endDraftsSession() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  const wasActive = session !== null || cache.drafts.length > 0;
  session = null;
  cache = { drafts: [], deleted: [] };
  ready = removeCopies();
  if (wasActive) emit();
}

/**
 * Stops sending drafts to the server, for deleting the account: a save
 * arriving after the account is gone would leave drafts with no account.
 * Returns a function that starts sending again, if the delete fails.
 */
export function pauseDraftSync() {
  paused = true;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  return () => { paused = false; schedulePush(); };
}

export async function getDrafts(kind?: DraftKind): Promise<CachedDraft[]> {
  await ready;
  return kind ? cache.drafts.filter(d => d.kind === kind) : cache.drafts;
}

export async function hasDrafts(): Promise<boolean> {
  return (await getDrafts()).length > 0;
}

/** Saves or replaces a draft. Saving a sixth removes the oldest. */
export async function saveDraft(input: DraftInput): Promise<void> {
  await ready;
  if (!session) return;
  const entry: CachedDraft = { ...input, saved_at: new Date().toISOString(), pending: true };
  cache = {
    drafts: newestFirst([entry, ...cache.drafts.filter(d => d.id !== input.id)]),
    deleted: cache.deleted.filter(id => id !== input.id),
  };
  await persist();
  emit();
  schedulePush();
}

export async function deleteDraft(id: string): Promise<void> {
  await ready;
  if (!session) return;
  cache = {
    drafts: cache.drafts.filter(d => d.id !== id),
    deleted: cache.deleted.includes(id) ? cache.deleted : [...cache.deleted, id],
  };
  await persist();
  emit();
  schedulePush();
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushTimer = null; syncDrafts(); }, PUSH_DELAY_MS);
}

/** Sends this device's changes now. Waits a few seconds at most (for signing out). */
export async function flushDrafts(): Promise<void> {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  await Promise.race([syncDrafts(), new Promise(resolve => setTimeout(resolve, FLUSH_TIMEOUT_MS))]);
}

/** Sends this device's changes, then refreshes the copy from the server. One at a time. */
export function syncDrafts(): Promise<void> {
  if (syncing) { syncAgain = true; return syncing; }
  syncing = (async () => {
    do { syncAgain = false; await syncOnce(); } while (syncAgain);
  })().finally(() => { syncing = null; });
  return syncing;
}

// The server won't ever take it: a visit that isn't yours (or is gone), or a bad draft.
const refused = (status: number) => status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;

async function syncOnce() {
  await ready;
  const s = session;
  if (!s || paused) return;
  const token = await s.getToken().catch(() => null);
  if (!token || session !== s) return;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const call = (path: string, init: RequestInit = {}) =>
    fetch(`${BASE}${path}`, { ...init, headers }).catch(() => null);
  let server: VisitDraftEntry[] | null = null;

  for (const id of cache.deleted) {
    if (paused) return;
    const res = await call(`/api/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (session !== s) return;
    if (res && (res.ok || refused(res.status))) cache = { ...cache, deleted: cache.deleted.filter(x => x !== id) };
  }

  for (const sent of cache.drafts.filter(d => d.pending)) {
    if (paused) return;
    const res = await call(`/api/drafts/${encodeURIComponent(sent.id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        kind: sent.kind, draft: sent.draft, park_name: sent.park_name,
        edit_visit_id: sent.edit_visit_id, edit_post_id: sent.edit_post_id,
      }),
    });
    if (session !== s) return;
    if (!res) continue;
    // Changed again while this was sending: still pending.
    const same = (d: CachedDraft) => d.id === sent.id && d.saved_at === sent.saved_at;
    if (res.ok) {
      server = (await res.json().catch(() => null))?.drafts ?? server;
      cache = { ...cache, drafts: cache.drafts.map(d => (same(d) ? { ...d, pending: false } : d)) };
    } else if (refused(res.status)) {
      cache = { ...cache, drafts: cache.drafts.filter(d => !same(d)) };
    }
  }

  if (!server) {
    const res = await call('/api/drafts');
    if (session !== s) return;
    if (res?.ok) server = (await res.json().catch(() => null))?.drafts ?? null;
  }
  if (session !== s) return;
  if (server) cache = { ...cache, drafts: mergeDrafts(server, cache) };
  await persist();
  emit();
}

export function onDraftsChanged(cb: () => void) {
  const sub = DeviceEventEmitter.addListener(CHANGE_EVENT, cb);
  return () => sub.remove();
}
