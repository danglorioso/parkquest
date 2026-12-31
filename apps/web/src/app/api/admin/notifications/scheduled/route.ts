import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { parseBroadcast } from '@/lib/broadcasts';
import { cancelBroadcast, listScheduledBroadcasts, parseSendAt, scheduleBroadcast } from '@/lib/scheduledBroadcasts';

// Admin › Broadcast, for later. GET lists the ones waiting, POST takes the same
// body as /api/admin/notifications plus `send_at`, and DELETE ?id= cancels one.

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  return NextResponse.json({ scheduled: await listScheduledBroadcasts() });
}

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  const broadcast = parseBroadcast(body, { needsMessage: true });
  if ('error' in broadcast) return NextResponse.json({ error: broadcast.error }, { status: 400 });
  const sendAt = parseSendAt(body.send_at);
  if ('error' in sendAt) return NextResponse.json({ error: sendAt.error }, { status: 400 });

  try {
    const id = await scheduleBroadcast(broadcast, sendAt, admin.id);
    return NextResponse.json({ id, send_at: sendAt.toISOString() });
  } catch (error) {
    console.error('Error scheduling a broadcast:', error);
    return NextResponse.json({ error: 'Couldn’t schedule it, so nothing will be sent. Try again.' }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
  if (!(await cancelBroadcast(id))) return NextResponse.json({ error: 'Too late to cancel: it’s already going out.' }, { status: 409 });
  return NextResponse.json({ canceled: id });
}
