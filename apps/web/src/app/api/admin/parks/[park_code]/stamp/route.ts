import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { parks, parkStamps } from '@/lib/db/schema';
import { requireAdmin } from '@/lib/admin';
import { sanitizeStampSvg } from '@/lib/stampSvg';

// PUT /api/admin/parks/[park_code]/stamp — set a park's full stamp from an
// uploaded stamp SVG ({ svg }). The server stores its own sanitized copy
// (lib/stampSvg.ts). Only park_stamps changes, so the live app is untouched.
export async function PUT(request: Request, { params }: { params: Promise<{ park_code: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const { park_code } = await params;
  const [park] = await db.select({ park_code: parks.park_code }).from(parks).where(eq(parks.park_code, park_code));
  if (!park) return NextResponse.json({ error: 'Park not found' }, { status: 404 });

  const body = await request.json().catch(() => null);
  const result = sanitizeStampSvg(typeof body?.svg === 'string' ? body.svg : '');
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });

  const { svg, ink, version, warnings } = result;
  await db.insert(parkStamps)
    .values({ park_code, svg, ink, version })
    .onConflictDoUpdate({ target: parkStamps.park_code, set: { svg, ink, version, updated_at: new Date() } });

  return NextResponse.json({ park_code, version, ink, warnings });
}

// DELETE /api/admin/parks/[park_code]/stamp — remove the full stamp; the park
// goes back to the drawn ring with its glyph (or the default scene).
export async function DELETE(_request: Request, { params }: { params: Promise<{ park_code: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const { park_code } = await params;
  await db.delete(parkStamps).where(eq(parkStamps.park_code, park_code));
  return NextResponse.json({ message: 'Removed' });
}
