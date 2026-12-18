import { NextResponse } from 'next/server';
import { getCollection } from '@/lib/collections';

// GET /api/collections/[slug] — one visible collection and its parks. Public:
// contains no user data. Hidden collections return 404.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const collection = await getCollection((await params).slug);
    if (!collection) return NextResponse.json({ error: 'Collection not found' }, { status: 404 });

    return NextResponse.json(
      { collection },
      { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('Error fetching collection:', error);
    return NextResponse.json({ error: 'Failed to fetch collection' }, { status: 500 });
  }
}
