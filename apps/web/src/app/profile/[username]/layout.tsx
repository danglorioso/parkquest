import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { profileMetadata } from "@/lib/profileMetadata";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return profileMetadata(username);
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
