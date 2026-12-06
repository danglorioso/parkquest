import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const [profile] = await db
    .select({ display_name: userProfiles.display_name, username: userProfiles.username })
    .from(userProfiles)
    .where(eq(userProfiles.username, username))
    .limit(1);

  if (!profile) return { title: "Profile" };

  const handle = `@${profile.username}`;
  const title = profile.display_name?.trim()
    ? `${profile.display_name.trim()} (${handle}) - ParkQuest`
    : `${handle} - ParkQuest`;
  return { title };
}

// The public profile, for people who aren't signed in. Signed in, the v3
// redesign's person page at /u/{handle} is the profile (session 36).
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ username: string }> }) {
  const { userId } = await auth();
  if (userId) {
    const { username } = await params;
    redirect(`/u/${encodeURIComponent(decodeURIComponent(username))}`);
  }
  return <>{children}</>;
}
