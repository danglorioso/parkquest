import { eq, sql, type SQL } from 'drizzle-orm';
import { isPostNumber, isPostShareId } from '@parkquest/types';
import { posts } from '@/lib/db/schema';

// Whether apps share random links. App version 2.0.5 can't open them, so keep
// this off until most people have 3.0.0. Changing it doesn't need an app update.
const SHARE_RANDOM_LINKS: boolean = false;

const MAX_INTEGER = 2_147_483_647;

/** What the post's link ends in. Only send this to signed-in people. */
export const postLinkId: SQL<string> = SHARE_RANDOM_LINKS
  ? sql<string>`COALESCE(${posts.share_id}, ${posts.id}::text)`
  : sql<string>`${posts.id}::text`;

/** Matches the post a link is for, or null if the ID isn't valid. */
export function postFromLink(id: string): SQL | null {
  if (isPostShareId(id)) return eq(posts.share_id, id);
  return isPostNumber(id) && Number(id) <= MAX_INTEGER ? eq(posts.id, Number(id)) : null;
}
