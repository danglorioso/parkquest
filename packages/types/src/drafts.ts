/** The newest drafts each person keeps. Saving another removes the oldest. */
export const MAX_DRAFTS = 5;

/** Both modes of the log sheet share one list. */
export type DraftKind = 'visit' | 'past_trips';

/** GET /api/drafts and PUT /api/drafts/[id] return { drafts: VisitDraftEntry[] }, newest first. */
export interface VisitDraftEntry {
  /** Made by the client, so saving the same draft again replaces it. */
  id: string;
  kind: DraftKind;
  park_name: string | null;
  /** Set when the draft edits an existing visit, so restoring it updates that visit. */
  edit_visit_id: number | null;
  edit_post_id: number | null;
  /**
   * The log form's contents, which the server saves without reading. Photos
   * are uploaded URLs, except ones the app picked with no signal: those are
   * file:// paths on that phone, which every other device leaves out.
   */
  draft: Record<string, unknown>;
  /** ISO time, set by the server. */
  saved_at: string;
}

/** PUT /api/drafts/[id] body. Replaces the whole draft. */
export interface SaveVisitDraft {
  kind: DraftKind;
  draft: Record<string, unknown>;
  park_name?: string | null;
  edit_visit_id?: number | null;
  edit_post_id?: number | null;
}

/**
 * A 'visit' draft's `draft`: the Log one visit form, in the same shape on
 * iPhone, iPad and the web, so a draft saved on one opens on the others. Dates
 * are ISO strings. Any field can be missing from an older draft.
 */
export interface VisitDraftData {
  parkCode?: string;
  startDate?: string | null;
  endDate?: string | null;
  /** false: only the month and year are known. */
  startDateExact?: boolean;
  endDateExact?: boolean;
  /** Only the year is known (a past trip logged with a year). */
  startYearOnly?: boolean;
  /** Editing a visit with no post yet: share it as one when saving. */
  shareAsPost?: boolean;
  title?: string;
  rating?: number;
  crowd?: number;
  difficulty?: number;
  weather?: string[];
  wouldReturn?: 'yes' | 'maybe' | 'no' | null;
  highlight?: string;
  notes?: string;
  activities?: string[];
  /** Clerk user IDs. */
  companions?: string[];
  /** The companions' names and pictures, saved by the app so it can show them straight away. */
  companionObjs?: unknown[];
  /** Uploaded photo URLs. The first is the cover. */
  photos?: string[];
  visibility?: 'Private' | 'Friends' | 'Public';
  caption?: string;
  /** A hike from a GPX file (iPhone and iPad only). */
  hikeSource?: 'gpx' | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  elevationGainMeters?: number | null;
  routePolyline?: string | null;
}

/** A year, or a date from the calendar (a day, or a month and year). */
export type PastTripDate = { kind: 'year'; year: number } | { kind: 'date'; date: string; exact: boolean };

/** A 'past_trips' draft's `draft`: the parks ticked in Add past trips and the dates picked so far. */
export interface PastTripsDraftData {
  picked: string[];
  dates: Record<string, PastTripDate>;
  /** Who can see the trips, if it was changed from the default. */
  visibility?: 'private' | 'friends' | 'public';
}

/**
 * A draft kept on the device, as a copy of the signed-in account's drafts.
 * `pending` means the server doesn't have this version yet.
 */
export interface CachedDraft extends VisitDraftEntry {
  pending?: boolean;
}

/** The device's copy of one account's drafts, and the drafts deleted there that the server hasn't been told about. */
export interface DraftCache {
  drafts: CachedDraft[];
  deleted: string[];
}

/**
 * The server's drafts with this device's unsent changes on top, newest first,
 * MAX_DRAFTS at most. A pending draft replaces the server's copy of it.
 */
export function mergeDrafts(server: VisitDraftEntry[], cache: DraftCache): CachedDraft[] {
  const pending = cache.drafts.filter((d) => d.pending);
  const skip = new Set([...cache.deleted, ...pending.map((d) => d.id)]);
  return [...pending, ...server.filter((d) => !skip.has(d.id))]
    .sort((a, b) => b.saved_at.localeCompare(a.saved_at))
    .slice(0, MAX_DRAFTS);
}

/** The device's copy key for one account: `pq-visit-drafts:{userId}`. Drafts are never kept without an owner. */
export const draftCacheKey = (userId: string) => `pq-visit-drafts:${userId}`;
export const DRAFT_CACHE_PREFIX = 'pq-visit-drafts:';
/** Before the v2.1 redesign, drafts were kept under these keys with no owner. */
export const LEGACY_DRAFT_KEYS = { visit: 'pq-visit-drafts', past_trips: 'pq-past-trip-drafts' } as const;
