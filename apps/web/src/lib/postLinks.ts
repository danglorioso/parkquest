import { eq, sql, type SQL } from 'drizzle-orm';
import { isPostNumber, isPostShareId } from '@parkquest/types';
import { posts } from '@/lib/db/schema';

// Whether apps share random links (Dan, Dec 31: on, so shared public posts can
// name who posted). App version 2.0.4 can't open them, so /p hands the app the
// post's number instead. Changing it doesn't need an app update.
const SHARE_RANDOM_LINKS: boolean = true;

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
