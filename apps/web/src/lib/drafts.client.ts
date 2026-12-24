import {
  DRAFT_CACHE_PREFIX, LEGACY_DRAFT_KEYS, MAX_DRAFTS, draftCacheKey, mergeDrafts,
  type CachedDraft, type DraftCache, type DraftKind, type PastTripsDraftData, type VisitDraftData, type VisitDraftEntry,
} from "@parkquest/types";

// Log drafts belong to the account, not the browser (design v2.1.1 §2.1.1.2). The
// server keeps them (/api/drafts, MAX_DRAFTS per account, shared with the
// iPhone and iPad app), and this browser keeps a copy for the signed-in
// account only, under a key with its user ID. Signing out deletes the copy.
// Same model as the app's lib/drafts.ts.
//
// <DraftsSession /> in the root layout starts and ends the session. Saves go
// to the copy at once and reach the server right after. A draft the server
// doesn't have yet is `pending` and is sent again on the next sync.

const CHANGE_EVENT = "pq-drafts-changed";
const PUSH_DELAY_MS = 300;

export { MAX_DRAFTS };
export type { CachedDraft, DraftKind, PastTripsDraftData, VisitDraftData };

/** What a log form saves. The time is added here. */
export type DraftInput = Omit<VisitDraftEntry, "saved_at">;

let userId: string | null = null;
let cache: DraftCache = { drafts: [], deleted: [] };
let syncing: Promise<void> | null = null;
let syncAgain = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let paused = false;

const emit = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT)); };
const newestFirst = (list: CachedDraft[]) =>
  [...list].sort((a, b) => b.saved_at.localeCompare(a.saved_at)).slice(0, MAX_DRAFTS);

function readCache(id: string): DraftCache {
  try {
    const c = JSON.parse(localStorage.getItem(draftCacheKey(id)) ?? "null");
    return { drafts: Array.isArray(c?.drafts) ? c.drafts : [], deleted: Array.isArray(c?.deleted) ? c.deleted : [] };
  } catch { return { drafts: [], deleted: [] }; }
}

function persist() {
  if (!userId) return;
  try { localStorage.setItem(draftCacheKey(userId), JSON.stringify(cache)); } catch { /* full or blocked */ }
}

function removeCopies(keep?: string) {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(DRAFT_CACHE_PREFIX) && k !== keep) stale.push(k);
    }
    stale.forEach(k => localStorage.removeItem(k));
  } catch { /* blocked */ }
}

/** Drafts saved on this browser before the v2.1 redesign, in the web's old format. */
type OldVisitDraft = {
  id: string; savedAt: string; parkName?: string;
  draft: {
    parkCode?: string; dates?: { start?: string | null; end?: string | null }; startExact?: boolean; endExact?: boolean;
    yearOnly?: boolean; title?: string; rating?: number; crowd?: number; difficulty?: number; weather?: { conds?: string[] };
    activities?: string[]; companions?: string[]; wouldReturn?: string | null; highlight?: string; notes?: string;
    photos?: string[]; visibility?: VisitDraftData["visibility"]; caption?: string; visitId?: number; postId?: number | null;
    shareAsPost?: boolean;
  };
};

function fromOldVisit(o: OldVisitDraft): CachedDraft {
  const d = o.draft;
  const data: VisitDraftData = {
    parkCode: d.parkCode ?? "", startDate: d.dates?.start ?? null, endDate: d.dates?.end ?? null,
    startDateExact: d.startExact !== false, endDateExact: d.endExact !== false, startYearOnly: !!d.yearOnly,
    shareAsPost: d.shareAsPost, title: d.title ?? "", rating: d.rating ?? 0, crowd: d.crowd ?? 0, difficulty: d.difficulty ?? 0,
    weather: d.weather?.conds ?? [], activities: d.activities ?? [], companions: d.companions ?? [],
    wouldReturn: (d.wouldReturn ?? null) as VisitDraftData["wouldReturn"], highlight: d.highlight ?? "", notes: d.notes ?? "",
    photos: d.photos ?? [], visibility: d.visibility, caption: d.caption ?? "",
  };
  return {
    id: o.id, kind: "visit", park_name: o.parkName ?? null, edit_visit_id: d.visitId ?? null, edit_post_id: d.postId ?? null,
    draft: data as Record<string, unknown>, saved_at: o.savedAt, pending: true,
  };
}

/**
 * Drafts saved before the v2.1 redesign have no owner. They go to the account
 * signed in now only if it's the one this browser last remembered (the sign-in
 * screen's "Welcome back" card); otherwise they're deleted, so nobody sees
 * someone else's.
 */
function claimLegacyDrafts(isLastAccount: boolean) {
  try {
    const visitRaw = localStorage.getItem(LEGACY_DRAFT_KEYS.visit);
    const pastRaw = localStorage.getItem(LEGACY_DRAFT_KEYS.past_trips);
    if (!visitRaw && !pastRaw) return;
    if (isLastAccount) {
      const visits: OldVisitDraft[] = visitRaw ? JSON.parse(visitRaw) : [];
      const past: ({ id: string; savedAt: string } & PastTripsDraftData)[] = pastRaw ? JSON.parse(pastRaw) : [];
      const claimed: CachedDraft[] = [
        ...visits.filter(v => v?.draft).map(fromOldVisit),
        ...past.map(p => ({
          id: p.id, kind: "past_trips" as const, park_name: null, edit_visit_id: null, edit_post_id: null,
          draft: { picked: p.picked ?? [], dates: p.dates ?? {} }, saved_at: p.savedAt, pending: true,
        })),
      ].filter(d => d.id && d.saved_at);
      const ids = new Set(claimed.map(d => d.id));
      cache = { ...cache, drafts: newestFirst([...claimed, ...cache.drafts.filter(d => !ids.has(d.id))]) };
      persist();
    }
  } catch { /* unreadable: deleted below */ }
  try {
    localStorage.removeItem(LEGACY_DRAFT_KEYS.visit);
    localStorage.removeItem(LEGACY_DRAFT_KEYS.past_trips);
  } catch { /* blocked */ }
}

/**
 * Call when an account is signed in, before the remembered account is updated
 * to it. Loads its copy, deletes any other account's, claims drafts from
 * before the v2.1 redesign, then syncs with the server.
 */
export function startDraftsSession(id: string, isLastAccount: boolean) {
  if (userId === id) return;
  userId = id;
  paused = false;
  removeCopies(draftCacheKey(id));
  cache = readCache(id);
  claimLegacyDrafts(isLastAccount);
  emit();
  syncDrafts();
}

/** Call when signed out: forgets drafts on this browser (the server keeps them). */
export function endDraftsSession() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  const wasActive = userId !== null;
  userId = null;
  cache = { drafts: [], deleted: [] };
  removeCopies();
  if (wasActive) emit();
}

/**
 * Stops sending drafts to the server, for deleting the account. Returns a
 * function that starts sending again, if the delete fails.
 */
export function pauseDraftSync() {
  paused = true;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  return () => { paused = false; schedulePush(); };
}

export function getDrafts(kind?: DraftKind): CachedDraft[] {
  return kind ? cache.drafts.filter(d => d.kind === kind) : cache.drafts;
}

/** Saves or replaces a draft. Saving a sixth removes the oldest. */
export function saveDraft(input: DraftInput) {
  if (!userId) return;
  const entry: CachedDraft = { ...input, saved_at: new Date().toISOString(), pending: true };
  cache = {
    drafts: newestFirst([entry, ...cache.drafts.filter(d => d.id !== input.id)]),
    deleted: cache.deleted.filter(x => x !== input.id),
  };
  persist();
  emit();
  schedulePush();
}

export function deleteDraft(id: string) {
  if (!userId) return;
  cache = {
    drafts: cache.drafts.filter(d => d.id !== id),
    deleted: cache.deleted.includes(id) ? cache.deleted : [...cache.deleted, id],
  };
  persist();
  emit();
  schedulePush();
}

function schedulePush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushTimer = null; syncDrafts(); }, PUSH_DELAY_MS);
}

/** Sends this browser's changes, then refreshes the copy from the server. One at a time. */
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
  const id = userId;
  if (!id || paused) return;
  const call = (path: string, init: RequestInit = {}) =>
    fetch(path, { ...init, headers: { "Content-Type": "application/json" } }).catch(() => null);
  let server: VisitDraftEntry[] | null = null;

  for (const draftId of cache.deleted) {
    if (paused) return;
    const res = await call(`/api/drafts/${encodeURIComponent(draftId)}`, { method: "DELETE" });
    if (userId !== id) return;
    if (res && (res.ok || refused(res.status))) cache = { ...cache, deleted: cache.deleted.filter(x => x !== draftId) };
  }

  for (const sent of cache.drafts.filter(d => d.pending)) {
    if (paused) return;
    const res = await call(`/api/drafts/${encodeURIComponent(sent.id)}`, {
      method: "PUT",
      body: JSON.stringify({
        kind: sent.kind, draft: sent.draft, park_name: sent.park_name,
        edit_visit_id: sent.edit_visit_id, edit_post_id: sent.edit_post_id,
      }),
    });
    if (userId !== id) return;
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
    const res = await call("/api/drafts");
    if (userId !== id) return;
    if (res?.ok) server = (await res.json().catch(() => null))?.drafts ?? null;
  }
  if (userId !== id) return;
  if (server) cache = { ...cache, drafts: mergeDrafts(server, cache) };
  persist();
  emit();
}

export function onDraftsChanged(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  return () => window.removeEventListener(CHANGE_EVENT, cb);
}
