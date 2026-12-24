import { and, desc, eq, notInArray } from 'drizzle-orm';
import { MAX_DRAFTS, type DraftKind, type SaveVisitDraft, type VisitDraftEntry } from '@parkquest/types';
import { db } from '@/lib/db';
import { posts, visitDrafts, visits } from '@/lib/db/schema';
import { deleteR2PhotosForUser, extractPhotoUrls } from '@/lib/photoCleanup';

const KINDS: DraftKind[] = ['visit', 'past_trips'];
// Far more than a full log with a GPX route, which is limited to about 500 points.
const MAX_DRAFT_CHARS = 100_000;
const MAX_INTEGER = 2_147_483_647;

export const isDraftId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

/**
 * Postgres can't store null characters, or half of an emoji (from text cut in
 * the middle of one), so this replaces them. JSON.stringify always escapes both.
 * Matching every escape means a typed "\u0000" isn't changed.
 */
function replaceUnstorable(value: unknown): unknown {
  const json = JSON.stringify(value).replace(/\\(?:u0000|ud[89a-f][0-9a-f]{2}|.)/g, (escape) =>
    escape.length === 6 ? '\uFFFD' : escape
  );
  return JSON.parse(json);
}

/** Checks a PUT /api/drafts/[id] body. Returns the draft, or a message saying what's wrong. */
export function parseDraft(body: unknown): Required<SaveVisitDraft> | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'A JSON object is required';
  const b = replaceUnstorable(body) as Record<string, unknown>;

  const kind = b.kind as DraftKind;
  if (!KINDS.includes(kind)) return `kind must be one of: ${KINDS.join(', ')}`;

  const draft = b.draft;
  if (typeof draft !== 'object' || draft === null || Array.isArray(draft)) return 'draft must be an object';

  const park_name = b.park_name ?? null;
  if (park_name !== null && (typeof park_name !== 'string' || park_name.length > 255)) {
    return 'park_name must be text (max 255 chars)';
  }

  const ids = { edit_visit_id: b.edit_visit_id ?? null, edit_post_id: b.edit_post_id ?? null };
  for (const [key, value] of Object.entries(ids)) {
    if (value !== null && (!Number.isInteger(value) || (value as number) < 1 || (value as number) > MAX_INTEGER)) {
      return `${key} must be a positive whole number`;
    }
  }

  if (JSON.stringify(draft).length > MAX_DRAFT_CHARS) return 'This draft is too big to save';

  return {
    kind,
    draft: draft as Record<string, unknown>,
    park_name: park_name as string | null,
    edit_visit_id: ids.edit_visit_id as number | null,
    edit_post_id: ids.edit_post_id as number | null,
  };
}

const newestFirst = [desc(visitDrafts.saved_at), desc(visitDrafts.id)];

export async function getDrafts(userId: string): Promise<VisitDraftEntry[]> {
  const rows = await db
    .select({
      id: visitDrafts.id,
      kind: visitDrafts.kind,
      park_name: visitDrafts.park_name,
      edit_visit_id: visitDrafts.edit_visit_id,
      edit_post_id: visitDrafts.edit_post_id,
      draft: visitDrafts.draft,
      saved_at: visitDrafts.saved_at,
    })
    .from(visitDrafts)
    .where(eq(visitDrafts.clerk_user_id, userId))
    .orderBy(...newestFirst)
    .limit(MAX_DRAFTS);
  return rows.map((row) => ({ ...row, saved_at: row.saved_at.toISOString() }));
}

/**
 * A draft that edits a visit or post can only point at the signed-in person's
 * own (v2.1.1 §2.1.1.2). The visit and post routes check this again on save.
 */
export async function ownsEditTargets(userId: string, visitId: number | null, postId: number | null) {
  const [visit, post] = await Promise.all([
    visitId === null ? null : db.select({ id: visits.id }).from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.clerk_user_id, userId))).limit(1),
    postId === null ? null : db.select({ id: posts.id }).from(posts)
      .where(and(eq(posts.id, postId), eq(posts.clerk_user_id, userId))).limit(1),
  ]);
  return (visit === null || visit.length > 0) && (post === null || post.length > 0);
}

/**
 * Saves or replaces a draft, then removes any past the newest MAX_DRAFTS.
 * Returns the drafts it removed, so their photos can be deleted.
 */
export async function saveDraft(userId: string, id: string, draft: Required<SaveVisitDraft>) {
  const fields = { ...draft, saved_at: new Date() };
  const newest = db
    .select({ id: visitDrafts.id })
    .from(visitDrafts)
    .where(eq(visitDrafts.clerk_user_id, userId))
    .orderBy(...newestFirst)
    .limit(MAX_DRAFTS);

  // A batch is one transaction, so either both steps save or neither does.
  const [, removed] = await db.batch([
    db
      .insert(visitDrafts)
      .values({ clerk_user_id: userId, id, ...fields })
      .onConflictDoUpdate({ target: [visitDrafts.clerk_user_id, visitDrafts.id], set: fields }),
    db
      .delete(visitDrafts)
      .where(and(eq(visitDrafts.clerk_user_id, userId), notInArray(visitDrafts.id, newest)))
      .returning({ draft: visitDrafts.draft }),
  ]);
  return removed;
}

/**
 * Deletes the photos of drafts that were pushed out by a newer one. A photo
 * still used by a visit, a post or another draft is kept: a draft that edits a
 * visit lists the visit's own photos too.
 */
export async function deleteRemovedDraftPhotos(userId: string, removed: { draft: Record<string, unknown> }[]) {
  const urls = removed.flatMap(({ draft }) => extractPhotoUrls(draft.photos));
  if (urls.length === 0) return;

  const [visitRows, postRows, draftRows] = await Promise.all([
    db.select({ photos: visits.photos, cover: visits.cover_photo }).from(visits).where(eq(visits.clerk_user_id, userId)),
    db.select({ photos: posts.photos }).from(posts).where(eq(posts.clerk_user_id, userId)),
    db.select({ draft: visitDrafts.draft }).from(visitDrafts).where(eq(visitDrafts.clerk_user_id, userId)),
  ]);
  const inUse = new Set([
    ...visitRows.flatMap((v) => [...extractPhotoUrls(v.photos), ...(v.cover ? [v.cover] : [])]),
    ...postRows.flatMap((p) => extractPhotoUrls(p.photos)),
    ...draftRows.flatMap((d) => extractPhotoUrls(d.draft.photos)),
  ]);
  await deleteR2PhotosForUser(urls.filter((url) => !inUse.has(url)), userId);
}

export async function deleteDraft(userId: string, id: string) {
  await db
    .delete(visitDrafts)
    .where(and(eq(visitDrafts.clerk_user_id, userId), eq(visitDrafts.id, id)));
}
