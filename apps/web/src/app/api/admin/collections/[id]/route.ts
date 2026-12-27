import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { collectionParks, collections } from '@/lib/db/schema';
import { requireAdmin } from '@/lib/admin';
import { getAdminCollections } from '@/lib/collections';
import { insertParks, unknownParkCodes } from '../parks';
import { validateCollection } from '../validate';

type Params = { params: Promise<{ id: string }> };

async function findCollectionId({ params }: Params): Promise<number | null> {
  const id = Number((await params).id);
  // Larger ids don't fit the integer column, so Postgres would throw an error.
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) return null;
  const [row] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(eq(collections.id, id));
  return row?.id ?? null;
}

// PATCH /api/admin/collections/[id] — replace a collection's fields and parks.
// The slug never changes, so links to the collection keep working.
export async function PATCH(request: Request, context: Params) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const id = await findCollectionId(context);
  if (id === null) return NextResponse.json({ error: 'Collection not found' }, { status: 404 });

  const parsed = validateCollection(await request.json().catch(() => null));
  if (typeof parsed === 'string') return NextResponse.json({ error: parsed }, { status: 400 });

  const unknown = await unknownParkCodes(parsed.park_codes);
  if (unknown.length > 0) {
    return NextResponse.json({ error: `Unknown park codes: ${unknown.join(', ')}` }, { status: 400 });
  }

  const { park_codes, release_at, ...fields } = parsed;
  // A batch is one transaction, so either everything saves or nothing does.
  await db.batch([
    db.update(collections).set({
      ...fields,
      ...(release_at !== undefined ? { release_at: release_at ? new Date(release_at) : null } : {}),
      updated_at: new Date(),
    }).where(eq(collections.id, id)),
    db.delete(collectionParks).where(eq(collectionParks.collection_id, id)),
    insertParks(eq(collections.id, id), park_codes),
  ]);

  const updated = (await getAdminCollections()).find((c) => c.id === id);
  return NextResponse.json({ collection: updated });
}

// DELETE /api/admin/collections/[id] — remove a collection. Its saved park
// list is removed with it; the parks themselves aren't affected.
export async function DELETE(_request: Request, context: Params) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const id = await findCollectionId(context);
  if (id === null) return NextResponse.json({ error: 'Collection not found' }, { status: 404 });

  await db.delete(collections).where(eq(collections.id, id));
  return NextResponse.json({ message: 'Deleted' });
}
