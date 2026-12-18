import { after, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { deleteDraft, deleteRemovedDraftPhotos, getDrafts, isDraftId, ownsEditTargets, parseDraft, saveDraft } from '@/lib/drafts';

type Params = { params: Promise<{ id: string }> };

// PUT /api/drafts/[id] — save or replace one of the signed-in user's drafts.
// Returns the updated list, since saving a sixth draft removes the oldest (and
// that draft's photos, unless something else still uses them). A draft that
// edits a visit or post must edit the signed-in user's own: 404 otherwise.
export async function PUT(request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    if (!isDraftId(id)) return NextResponse.json({ error: 'Invalid draft id' }, { status: 400 });

    const draft = parseDraft(await request.json().catch(() => null));
    if (typeof draft === 'string') return NextResponse.json({ error: draft }, { status: 400 });

    if (!(await ownsEditTargets(userId, draft.edit_visit_id, draft.edit_post_id))) {
      return NextResponse.json({ error: 'Visit not found' }, { status: 404 });
    }

    const removed = await saveDraft(userId, id, draft);
    if (removed.length > 0) {
      after(() => deleteRemovedDraftPhotos(userId, removed).catch((e) => console.error('Draft photo cleanup failed:', e)));
    }
    return NextResponse.json({ drafts: await getDrafts(userId) });
  } catch (error) {
    console.error('Error saving draft:', error);
    return NextResponse.json({ error: 'Failed to save draft' }, { status: 500 });
  }
}

// DELETE /api/drafts/[id] — delete one of the signed-in user's drafts. It also
// succeeds if the draft is already gone, so it's safe to retry.
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    if (!isDraftId(id)) return NextResponse.json({ error: 'Invalid draft id' }, { status: 400 });

    await deleteDraft(userId, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Error deleting draft:', error);
    return NextResponse.json({ error: 'Failed to delete draft' }, { status: 500 });
  }
}
