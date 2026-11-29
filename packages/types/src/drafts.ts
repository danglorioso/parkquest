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
   * The log form's contents, which the server saves without reading. Include
   * only uploaded photo URLs: a path on one device won't open on another.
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
