import type { Metadata } from "next";
import { getCollection } from "@/lib/collections";
import { npsSized } from "@/components/explore/format";

// The app's share button sends /collections/{slug} links, so a shared one
// shows the collection's name, description and banner (or its first park's
// photo) instead of the site's generic card. v2.1 redesign, session 52.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollection(slug);
  if (!collection) return { title: "Collection" };

  const title = collection.name;
  const description = collection.description || collection.subtitle;
  const image = npsSized(collection.banner_image ?? collection.parks[0]?.image_url, 1200);
  const images = image ? [{ url: image, alt: title }] : ["/opengraph-image"];
  return {
    title,
    description,
    openGraph: { title, description, url: `/collections/${slug}`, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
