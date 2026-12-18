import { NextResponse, after } from 'next/server';
import { Webhook } from 'svix';
import { cleanUpDeletedAccount } from '@/lib/deleteUser';
import { createUserProfileFromWebhook } from '@/lib/ensureUserProfile';
import { sendWelcomeEmail } from '@/lib/sendWelcomeEmail';
import { isUserId } from '@/lib/userId';

const DAY_MS = 24 * 60 * 60 * 1000;

// Closes the gap where a user exists in Clerk but never gets a
// user_profiles row — previously that only happened reactively, via
// ensureUserProfile() inside routes the user themselves hit (post, like,
// comment, friend request). A user who signs up via Apple/Google SSO and
// never triggers one of those before someone else looks them up (e.g. a
// friend request landing on their username, or clicking through from a
// notification) hits a hard 404 with no profile to fall back to — the
// notification shows "Someone" and their profile page 404s, even though
// the account is real. This listens for Clerk's own `user.created` event
// so the row gets created unconditionally, at signup, regardless of which
// client flow (or none) runs afterward.
//
// It also sends the welcome email. That isn't done when the profile row is
// created, because older accounts can get theirs much later.
//
// `user.deleted` cleans up accounts deleted in Clerk. Our own delete buttons
// also trigger it, after they've cleaned up, so it finds nothing left to do.
//
// Setup required in the Clerk Dashboard (Webhooks): endpoint URL
// https://www.parkquest.me/api/webhooks/clerk, subscribed to `user.created`
// and `user.deleted`, with the signing secret set here as CLERK_WEBHOOK_SECRET.
export async function POST(request: Request) {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    console.error('CLERK_WEBHOOK_SECRET is not set');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  const svixId = request.headers.get('svix-id');
  const svixTimestamp = request.headers.get('svix-timestamp');
  const svixSignature = request.headers.get('svix-signature');
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: 'Missing svix headers' }, { status: 400 });
  }

  const body = await request.text();
  let event: { type: string; data: Record<string, unknown> };
  try {
    event = new Webhook(secret).verify(body, {
      'svix-id': svixId,
      'svix-timestamp': svixTimestamp,
      'svix-signature': svixSignature,
    }) as typeof event;
  } catch (error) {
    console.error('Clerk webhook signature verification failed:', error);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  if (event.type === 'user.created') {
    const data = event.data as {
      id: string;
      username: string | null;
      email_addresses: { id: string; email_address: string }[];
      primary_email_address_id: string | null;
      created_at: number;
      first_name: string | null;
      last_name: string | null;
      image_url: string | null;
    };
    const fullName = [data.first_name, data.last_name].filter(Boolean).join(' ') || null;
    try {
      await createUserProfileFromWebhook(data.id, {
        username: data.username,
        emailAddresses: data.email_addresses.map((e) => ({ emailAddress: e.email_address })),
        fullName,
        imageUrl: data.image_url,
      });
    } catch (error) {
      console.error('Error creating user_profiles row from Clerk webhook:', error);
      return NextResponse.json({ error: 'Failed to create profile' }, { status: 500 });
    }

    const email =
      data.email_addresses.find((e) => e.id === data.primary_email_address_id) ?? data.email_addresses[0];
    // Clerk can send an event again later. Resend ignores repeats for a day, so
    // skip anything older than that.
    const isNewAccount = Date.now() - data.created_at < DAY_MS;
    if (email && isNewAccount) {
      after(() =>
        sendWelcomeEmail({
          userId: data.id,
          email: email.email_address,
          firstName: data.first_name,
        }).catch((error) => console.error('Error sending the welcome email:', error))
      );
    }
  }

  if (event.type === 'user.deleted') {
    const { id } = event.data;
    if (!isUserId(id)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 });
    }
    try {
      await cleanUpDeletedAccount(id);
    } catch (error) {
      // Clerk sends the event again after an error.
      console.error('Error cleaning up a deleted account:', error);
      return NextResponse.json({ error: 'Failed to clean up account' }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
