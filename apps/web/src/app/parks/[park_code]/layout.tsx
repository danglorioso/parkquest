import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { parks } from "@/lib/db/schema";
import { STATE_NAMES } from "@/lib/stateNames";
import { npsSized } from "@/components/explore/format";

// "Wyoming, Montana and Idaho"
function statesList(states: string): string {
  const names = states.split(",").map(s => s.trim()).filter(Boolean).map(s => STATE_NAMES[s] ?? s);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// A shared park link shows the park's photo, its designation and states
// (v2.1 redesign, session 52), instead of the site's generic card.
export async function generateMetadata({ params }: { params: Promise<{ park_code: string }> }): Promise<Metadata> {
  const { park_code } = await params;
  const [park] = await db
    .select({
      name: parks.name,
      states: parks.states,
      designation: parks.designation,
      is_national_park: parks.is_national_park,
      image_url: parks.image_url,
    })
    .from(parks)
    .where(eq(parks.park_code, park_code))
    .limit(1);

  if (!park) return { title: "Park not found" };

  const kind = park.is_national_park ? "National Park" : park.designation || "Park";
  const where = statesList(park.states);
  const description = `${kind}${where ? ` in ${where}` : ""}. Stamp it in your ParkQuest passport.`;
  const image = npsSized(park.image_url, 1200);
  const images = image ? [{ url: image, alt: park.name }] : undefined;

  return {
    title: park.name,
    description,
    openGraph: { title: park.name, description, url: `https://parkquest.me/parks/${park_code}`, images },
    twitter: { card: image ? "summary_large_image" : "summary", title: park.name, description, images },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
