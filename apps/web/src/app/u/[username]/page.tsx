import { notFound, redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';
import { getBlockedIds } from '@/lib/blocks';
import { PersonPage } from './PersonPage';

// /u/{handle}: the share link for a person, and since the v3 redesign
// (session 36) the web profile itself. On iOS with ParkQuest installed the
// app opens /u/* before this page loads. Signed in, it's the v3 person page;
// signed out, it goes to the public profile at /profile/{handle} until the
// public pages are redone. Blocked either way: not found.
export default async function PersonRoute({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const handle = decodeURIComponent(username);
  const { userId } = await auth();
  if (!userId) redirect(`/profile/${encodeURIComponent(handle)}`);

  const [profile] = await db
    .select({ clerk_user_id: userProfiles.clerk_user_id, username: userProfiles.username })
    .from(userProfiles)
    .where(eq(userProfiles.username, handle))
    .limit(1);
  if (!profile) notFound();
  if (profile.clerk_user_id !== userId && (await getBlockedIds(userId)).includes(profile.clerk_user_id)) notFound();

  return <PersonPage userId={profile.clerk_user_id} username={profile.username ?? handle} isOwn={profile.clerk_user_id === userId} />;
}
