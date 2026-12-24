import type { MetadataRoute } from "next";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db";
import { parks } from "@/lib/db/schema";
import { getCollections } from "@/lib/collections";

const SITE = "https://parkquest.me";

// Rebuilt once a day, so new parks and collections show up without a deploy.
export const revalidate = 86400;

// Public pages only: no profiles, posts or signed-in screens.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [parkRows, collections] = await Promise.all([
    db.select({ park_code: parks.park_code }).from(parks).orderBy(asc(parks.park_code)),
    getCollections(),
  ]);

  const pages = ["", "/parks", "/map", "/privacy", "/terms", "/support"].map((route) => ({
    url: `${SITE}${route}`,
  }));
  const parkPages = parkRows.map((p) => ({ url: `${SITE}/parks/${p.park_code}` }));
  // "Near you" depends on where the visitor is, so it has nothing to index.
  const collectionPages = collections
    .filter((c) => c.kind === "parks")
    .map((c) => ({ url: `${SITE}/collections/${c.slug}` }));

  return [...pages, ...parkPages, ...collectionPages];
}
