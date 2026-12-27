import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { collections } from '@/lib/db/schema';
import { requireAdmin } from '@/lib/admin';
import { getAdminCollections } from '@/lib/collections';
import { insertParks, unknownParkCodes } from './parks';
import { slugifyCollection, validateCollection } from './validate';

// GET /api/admin/collections — every collection, including hidden ones
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  return NextResponse.json({ collections: await getAdminCollections() });
}

// POST /api/admin/collections — create a collection
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const parsed = validateCollection(await request.json().catch(() => null));
  if (typeof parsed === 'string') return NextResponse.json({ error: parsed }, { status: 400 });

  const unknown = await unknownParkCodes(parsed.park_codes);
  if (unknown.length > 0) {
    return NextResponse.json({ error: `Unknown park codes: ${unknown.join(', ')}` }, { status: 400 });
  }

  // Derive a unique slug from the name
  const base = slugifyCollection(parsed.name);
  let slug = base;
  for (let i = 2; ; i++) {
    const [existing] = await db
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.slug, slug));
    if (!existing) break;
    slug = `${base}-${i}`;
  }

  const { park_codes, release_at, ...fields } = parsed;
  // A batch is one transaction, so the collection and its parks save together.
  await db.batch([
    db.insert(collections).values({ ...fields, slug, release_at: release_at ? new Date(release_at) : null }),
    insertParks(eq(collections.slug, slug), park_codes),
  ]);

  const created = (await getAdminCollections()).find((c) => c.slug === slug);
  return NextResponse.json({ collection: created }, { status: 201 });
}
