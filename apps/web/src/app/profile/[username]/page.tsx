import { redirect } from "next/navigation";

// The old public profile. /u/{handle} is the profile for everyone now, signed
// in or out (Dan, Dec 12), so older /profile links land there.
export default async function OldProfileRoute({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  redirect(`/u/${encodeURIComponent(decodeURIComponent(username))}`);
}
