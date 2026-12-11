import type { Metadata } from "next";
import { and, count, countDistinct, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { parks, userProfiles, visits } from "@/lib/db/schema";
import { isPrivateProfile } from "@/lib/profileAccess";

// Setting openGraph here drops the site-wide image from app/opengraph-image,
// so name it again. The passport share image is still in "Later".
const SHARE_IMAGE = ["/opengraph-image"];

/**
 * Tags for a shared profile link (/u/{handle} and /profile/{handle}). A
 * public profile gets its National Park count, the same number the profile
 * itself shows; a private one gets only the name.
 */
export async function profileMetadata(username: string): Promise<Metadata> {
  const [profile] = await db
    .select({
      clerk_user_id: userProfiles.clerk_user_id,
      display_name: userProfiles.display_name,
      username: userProfiles.username,
    })
    .from(userProfiles)
    .where(eq(userProfiles.username, username))
    .limit(1);

  if (!profile) return { title: "Profile" };

  const handle = `@${profile.username}`;
  const name = profile.display_name?.trim();
  const title = name ? `${name} (${handle})` : handle;

  if (await isPrivateProfile(profile.clerk_user_id)) {
    return { title, openGraph: { title, images: SHARE_IMAGE }, twitter: { card: "summary_large_image", title, images: SHARE_IMAGE } };
  }

  const [[visited], [total]] = await Promise.all([
    db.select({ count: countDistinct(visits.park_code) })
      .from(visits)
      .innerJoin(parks, eq(parks.park_code, visits.park_code))
      .where(and(
        eq(visits.clerk_user_id, profile.clerk_user_id),
        eq(visits.is_bucket_list, false),
        isNotNull(visits.visited_date),
        eq(parks.is_national_park, true),
      )),
    db.select({ count: count() }).from(parks).where(eq(parks.is_national_park, true)),
  ]);

  const who = name || handle;
  const description = `${who} has been to ${visited?.count ?? 0} of ${total?.count ?? 0} National Parks on ParkQuest.`;
  return {
    title,
    description,
    openGraph: { title, description, images: SHARE_IMAGE },
    twitter: { card: "summary_large_image", title, description, images: SHARE_IMAGE },
  };
}
