import type { Metadata } from 'next';
import { and, eq } from 'drizzle-orm';
import { isPostShareId } from '@parkquest/types';
import { db } from '@/lib/db';
import { posts, parks, userProfiles, visits } from '@/lib/db/schema';
import { postPhotoUrls } from '@/lib/blurredPhoto';
import { extractPhotoUrls } from '@/lib/photoCleanup';
import { visibilityFilter } from '@/lib/postAccess';
import { postFromLink } from '@/lib/postLinks';
import { PostFallbackClient } from './PostFallbackClient';

export const APP_STORE_ID: string | null = '6778208311';
export const APP_STORE_URL: string | null = 'https://apps.apple.com/us/app/parkquest-national-park-log/id6778208311';

/** Null unless anyone can see the post. */
async function getMetaPost(id: string) {
  const matchesLink = postFromLink(id);
  if (!matchesLink) return null;
  const [post] = await db
    .select({
      id: posts.id,
      caption: posts.caption,
      photos: posts.photos,
      park_name: parks.name,
      display_name: userProfiles.display_name,
      username: userProfiles.username,
    })
    .from(posts)
    .leftJoin(parks, eq(posts.park_code, parks.park_code))
    .leftJoin(userProfiles, eq(posts.clerk_user_id, userProfiles.clerk_user_id))
    .leftJoin(visits, eq(posts.visit_id, visits.id))
    .where(and(matchesLink, visibilityFilter(null)))
    .limit(1);
  return post ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const post = await getMetaPost(id);

  // Only public posts get a real preview — private/friends-only posts (and
  // missing posts) fall back to a generic teaser so nothing leaks to crawlers.
  if (!post) {
    return {
      title: 'A post on ParkQuest',
      description: "Download ParkQuest to see this post and follow friends' national park adventures.",
    };
  }

  let title = post.park_name ? `${post.park_name} on ParkQuest` : 'A post on ParkQuest';
  let description = 'See this national park adventure on ParkQuest.';
  // Only random links show who posted. Numbers can be guessed, and signed-out
  // posts include them without a name.
  if (isPostShareId(id)) {
    const author = post.display_name || (post.username ? `@${post.username}` : 'A ParkQuest explorer');
    title = post.park_name ? `${author} at ${post.park_name}` : `A post from ${author}`;
    description = post.caption || `See ${author}'s national park adventure on ParkQuest.`;
  }
  // Opened by number, the photo comes from the post's own address too.
  const image = isPostShareId(id) ? extractPhotoUrls(post.photos)[0] : postPhotoUrls(post.id, extractPhotoUrls(post.photos))?.[0];

  // The app gets the post's number, which every version can open (2.0.4 can't
  // open random links).
  return {
    title,
    description,
    openGraph: { title, description, images: image ? [image] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
    other: APP_STORE_ID ? { 'apple-itunes-app': `app-id=${APP_STORE_ID}, app-argument=https://parkquest.me/p/${post.id}` } : {},
  };
}

export default async function SharedPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PostFallbackClient id={id} appStoreUrl={APP_STORE_URL} />;
}
