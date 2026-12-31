import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import type { FavoritePlace } from '@parkquest/types';
import { getFavorites, removeFavorite, setFavorite } from '@/lib/favorites';
import { userLimit } from '@/lib/rateLimit';

// Your own ranked list of favorite parks (2.2). Each change sends one park, so
// two devices can't overwrite each other's lists, and returns the whole list.
// Other people's come with their profile.

const isCode = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{2,10}$/i.test(v);

// GET /api/favorites
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    return NextResponse.json({ favorites: await getFavorites(userId) });
  } catch (error) {
    console.error('Error fetching favorites:', error);
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500 });
  }
}

// PUT /api/favorites { park_code, before? | after? }: adds or moves a park. Last without either.
export async function PUT(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'favorite');
    if (limited) return limited;

    const body = await request.json().catch(() => null);
    if (!isCode(body?.park_code)) return NextResponse.json({ error: 'Park code is required' }, { status: 400 });
    const place: FavoritePlace = isCode(body.before) ? { before: body.before } : isCode(body.after) ? { after: body.after } : null;

    if (!(await setFavorite(userId, body.park_code, place))) {
      return NextResponse.json({ error: 'Only parks you’ve visited can be favorites' }, { status: 400 });
    }
    return NextResponse.json({ favorites: await getFavorites(userId) });
  } catch (error) {
    console.error('Error saving favorite:', error);
    return NextResponse.json({ error: 'Failed to save favorite' }, { status: 500 });
  }
}

// DELETE /api/favorites?park_code=
export async function DELETE(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const limited = userLimit(userId, 'favorite');
    if (limited) return limited;

    const code = new URL(request.url).searchParams.get('park_code');
    if (!isCode(code)) return NextResponse.json({ error: 'Park code is required' }, { status: 400 });
    await removeFavorite(userId, code);
    return NextResponse.json({ favorites: await getFavorites(userId) });
  } catch (error) {
    console.error('Error removing favorite:', error);
    return NextResponse.json({ error: 'Failed to remove favorite' }, { status: 500 });
  }
}
