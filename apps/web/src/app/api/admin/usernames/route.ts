import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { USERNAME_PATTERN, isReservedUsername } from '@parkquest/types';
import { requireAdmin } from '@/lib/admin';
import { db } from '@/lib/db';
import { reservedUsernames } from '@/lib/db/schema';

// Admin › Usernames. POST { username, note? } reserves a name, DELETE
// ?username= frees it again. Someone who already has the name keeps it: a
// reservation only stops anyone new from taking it (see lib/reservedUsernames.ts).

const NOTE_MAX = 200;

const clean = (raw: unknown) => (typeof raw === 'string' ? raw.trim().toLowerCase().replace(/^@/, '') : '');

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const username = clean(body.username);
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, NOTE_MAX) : '';

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json({ error: 'Usernames are 3 to 20 lowercase letters, numbers or underscores.' }, { status: 400 });
  }
  if (isReservedUsername(username)) {
    return NextResponse.json({ error: `@${username} is always reserved already.` }, { status: 409 });
  }

  const [row] = await db
    .insert(reservedUsernames)
    .values({ username, note: note || null, reserved_by: admin.id })
    .onConflictDoNothing()
    .returning({ username: reservedUsernames.username });
  if (!row) return NextResponse.json({ error: `@${username} is already reserved.` }, { status: 409 });

  return NextResponse.json({ reserved: row.username });
}

export async function DELETE(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const username = clean(new URL(request.url).searchParams.get('username'));
  const [row] = await db
    .delete(reservedUsernames)
    .where(eq(reservedUsernames.username, username))
    .returning({ username: reservedUsernames.username });
  if (!row) return NextResponse.json({ error: `@${username} isn't reserved.` }, { status: 404 });

  return NextResponse.json({ freed: row.username });
}
