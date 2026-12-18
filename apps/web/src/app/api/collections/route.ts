import { NextResponse } from 'next/server';
import { getCollections } from '@/lib/collections';

// GET /api/collections — visible collections. Public: contains no user data.
export async function GET() {
  try {
    return NextResponse.json(
      { collections: await getCollections() },
      { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } },
    );
  } catch (error) {
    console.error('Error fetching collections:', error);
    return NextResponse.json({ error: 'Failed to fetch collections' }, { status: 500 });
  }
}
