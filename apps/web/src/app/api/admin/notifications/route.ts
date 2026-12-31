import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { deliverBroadcast, getRecipients, parseBroadcast } from '@/lib/broadcasts';

const PREVIEW_LIMIT = 60;

export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  // A message is only required to actually send — previewing who a segment
  // matches shouldn't be gated behind having written the copy yet.
  const dryRun = body.dry_run === true;
  const broadcast = parseBroadcast(body, { needsMessage: !dryRun });
  if ('error' in broadcast) return NextResponse.json({ error: broadcast.error }, { status: 400 });

  if (dryRun) {
    const recipients = await getRecipients(broadcast);
    const recipientIds = recipients.map(r => r.clerk_user_id);
    // How many of them can get the push too (an app token or a web push
    // subscription); everyone gets the in-app notification.
    let pushCount = 0;
    if (recipientIds.length > 0) {
      const res = await db.execute(sql`
        SELECT COUNT(DISTINCT u)::int AS n FROM (
          SELECT clerk_user_id AS u FROM expo_push_tokens
          UNION ALL SELECT clerk_user_id FROM push_subscriptions
        ) t WHERE u IN ${recipientIds}
      `);
      pushCount = Number((res.rows[0] as { n: number }).n);
    }
    return NextResponse.json({
      recipient_count: recipients.length,
      push_count: pushCount,
      preview: recipients.slice(0, PREVIEW_LIMIT),
    });
  }

  return NextResponse.json({ recipient_count: await deliverBroadcast(broadcast), sent: true });
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const rows = await db.execute(sql`
    SELECT
      metadata->>'message' AS message,
      metadata->>'title' AS title,
      metadata->>'audience_label' AS audience_label,
      MIN(created_at) AS sent_at,
      COUNT(*)::int AS recipient_count,
      COUNT(*) FILTER (WHERE read)::int AS read_count
    FROM notifications
    WHERE type = 'system' AND actor_id IS NULL
    GROUP BY metadata->>'message', metadata->>'title', metadata->>'audience_label', date_trunc('minute', created_at)
    ORDER BY sent_at DESC
    LIMIT 20
  `);

  return NextResponse.json({
    broadcasts: rows.rows as { message: string; title: string | null; audience_label: string | null; sent_at: string; recipient_count: number; read_count: number }[],
  });
}
