import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/lib/db';
import { friendships, userProfiles } from '@/lib/db/schema';
import { blurredPhotos, postPhotoUrls } from '@/lib/blurredPhoto';
import { hideNames, type NamedPerson } from '@/lib/hideNames';

// Strips identity + personal fields from a post before it's sent to a
// signed-out caller — not just hidden in the UI, actually left out of the
// response, so a crawler or scraper hitting the API directly never sees a
// real name, avatar, or date either. Text is teased (names hidden, then cut
// short with an ellipsis), not hidden outright, so the content still reads
// as worth signing up for.
const TEASE_CHARS = 140;

// The only fields sent as they are. Any other field is null, so a field added
// to a post later stays hidden until it's listed here.
const PUBLIC_FIELDS = new Set([
  'id',
  'park_code',
  'park_name',
  'park_image_url',
  'park_states',
  'park_stamp_glyph',
  'is_national_park',
  'visit_id',
  'visit_ordinal',
  'visit_rating',
  'visit_activities',
  'visit_weather',
  'visit_crowd',
  'visit_difficulty',
  'visit_would_return',
  'visit_companion_count',
  'visit_distance_meters',
  'visit_duration_seconds',
  'visit_elevation_gain_meters',
  'badge_id',
  'visibility',
  'like_count',
  'comment_count',
  // Always false when signed out.
  'liked_by_me',
  'viewer_visited',
  'viewer_bucket_listed',
  'is_friend_post',
]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PostFields = Record<string, any>;

function tease(text: string): string {
  if (text.length <= TEASE_CHARS) return text;
  const cut = text.slice(0, TEASE_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : TEASE_CHARS)}…`;
}

/**
 * `friends` are the author's friends, who could be named in the text.
 * `opened`: someone followed a link to this public post, so they get all its
 * photos and text (Dan, Dec 31). Who posted it and when stay hidden, since a
 * numbered link can be guessed; see linkedPost for random ones.
 */
export function redactAnonPost<T extends PostFields>(post: T, friends: NamedPerson[], opened = false): T {
  const people: NamedPerson[] = [
    { username: post.username, display_name: post.display_name },
    ...(post.visit_companion_names ?? []),
    ...friends,
  ];
  // Hide names before cutting, so the cut can't leave part of one.
  const cleanText = (text: string | null | undefined) => {
    if (!text) return text ?? null;
    const nameless = hideNames(text, people, post.park_name ?? '');
    return opened ? nameless : tease(nameless);
  };

  const redacted: PostFields = {};
  for (const key of Object.keys(post)) redacted[key] = PUBLIC_FIELDS.has(key) ? post[key] : null;

  return {
    ...redacted,
    clerk_user_id: "",
    caption: cleanText(post.caption),
    ...('visit_title' in post && { visit_title: cleanText(post.visit_title) }),
    ...('visit_highlight' in post && { visit_highlight: cleanText(post.visit_highlight) }),
    // In a park's community posts, one blurred photo is enough of a teaser.
    photos: opened ? postPhotoUrls(post.id, post.photos) : blurredPhotos(post.id, post.photos),
  } as unknown as T;
}

/**
 * A public post for a signed-out visitor who has its random link. That can't
 * be guessed, so someone shared it: they see who posted it, when, and all of
 * it. The people tagged, the notes, and the route stay hidden.
 */
export function linkedPost<T extends PostFields>(post: T, shareId: string): T {
  return {
    ...redactAnonPost(post, [], true),
    link_id: shareId,
    username: post.username,
    display_name: post.display_name,
    avatar_url: post.avatar_url,
    created_at: post.created_at,
    visit_date: post.visit_date,
    visit_date_precision: post.visit_date_precision,
    photos: post.photos,
    caption: post.caption,
    visit_title: post.visit_title,
    visit_highlight: post.visit_highlight,
  };
}

/** Each author's friends. */
async function getFriendNames(authorIds: string[]): Promise<Map<string, NamedPerson[]>> {
  const friendsByAuthor = new Map<string, NamedPerson[]>(authorIds.map((id) => [id, []]));
  if (authorIds.length === 0) return friendsByAuthor;

  const rows = await db
    .select({ requester_id: friendships.requester_id, recipient_id: friendships.recipient_id })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(inArray(friendships.requester_id, authorIds), inArray(friendships.recipient_id, authorIds))
      )
    );
  if (rows.length === 0) return friendsByAuthor;

  const profiles = await db
    .select({
      id: userProfiles.clerk_user_id,
      username: userProfiles.username,
      display_name: userProfiles.display_name,
    })
    .from(userProfiles)
    .where(inArray(userProfiles.clerk_user_id, [...new Set(rows.flatMap((r) => [r.requester_id, r.recipient_id]))]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  for (const { requester_id, recipient_id } of rows) {
    for (const [author, friend] of [[requester_id, recipient_id], [recipient_id, requester_id]]) {
      const profile = profileById.get(friend);
      if (profile) friendsByAuthor.get(author)?.push(profile);
    }
  }
  return friendsByAuthor;
}

/** Redacts posts for a signed-out caller. Use this in routes. `opened`: see redactAnonPost. */
export async function redactAnonPosts<T extends PostFields>(posts: T[], { opened = false } = {}): Promise<T[]> {
  const friends = await getFriendNames([...new Set(posts.map((p) => p.clerk_user_id as string))]);
  return posts.map((post) => redactAnonPost(post, friends.get(post.clerk_user_id) ?? [], opened));
}
