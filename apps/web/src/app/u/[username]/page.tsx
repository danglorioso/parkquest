import { notFound } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';
import { getBlockedIds } from '@/lib/blocks';
import { PersonPage } from './PersonPage';

// /u/{handle}: the share link for a person, and since the v2.1 redesign
// (session 36) the web profile itself. On iOS with ParkQuest installed the
// app opens /u/* before this page loads. Signed in or out it's the v2.1 person
// page; signed out it sits in the public header and reads only what the
// public sees (Dan, Dec 12). Blocked: not found.
export default async function PersonRoute({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const handle = decodeURIComponent(username);
  const { userId } = await auth();

  const [profile] = await db
    .select({ clerk_user_id: userProfiles.clerk_user_id, username: userProfiles.username })
    .from(userProfiles)
    .where(eq(userProfiles.username, handle))
    .limit(1);
  if (!profile) notFound();
  if (!userId) return <PersonPage userId={profile.clerk_user_id} username={profile.username ?? handle} isOwn={false} signedOut />;
  if (profile.clerk_user_id !== userId && (await getBlockedIds(userId)).includes(profile.clerk_user_id)) notFound();

  return <PersonPage userId={profile.clerk_user_id} username={profile.username ?? handle} isOwn={profile.clerk_user_id === userId} />;
}
