import { eq, sql } from 'drizzle-orm';
import { Resend } from 'resend';
import { db } from '@/lib/db';
import { customBadges, parks } from '@/lib/db/schema';
import { welcomeEmail } from '@/lib/emails';

interface NewAccount {
  userId: string;
  email: string;
  firstName: string | null;
}

/** Without a Resend key, such as on previews, this does nothing. */
export async function sendWelcomeEmail({ userId, email, firstName }: NewAccount) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const [[parkCounts], [badgeCount]] = await Promise.all([
    db
      .select({
        national: sql<number>`(COUNT(*) FILTER (WHERE ${parks.is_national_park}))::int`,
        all: sql<number>`COUNT(*)::int`,
      })
      .from(parks),
    db
      .select({ enabled: sql<number>`COUNT(*)::int` })
      .from(customBadges)
      .where(eq(customBadges.enabled, true)),
  ]);

  const { error } = await new Resend(apiKey).emails.send(
    {
      from: 'ParkQuest <notifications@parkquest.me>',
      replyTo: 'support@parkquest.me',
      to: email,
      ...welcomeEmail({
        firstName,
        nationalParks: parkCounts.national,
        parkAreas: parkCounts.all,
        badges: badgeCount.enabled,
      }),
    },
    // Resend ignores repeats of the same key for 24 hours.
    { idempotencyKey: `welcome/${userId}` }
  );
  // Only the error's name, because its message can include the email address.
  if (error) throw new Error(`Resend error: ${error.name}`);
}
