/**
 * A post's link can end in its number (/p/123) or its random ID
 * (/p/8f2ITOpmU5uU). A post always opens with either one, and who can see it is
 * the same for both. Numbers have at most 10 digits, so the two never overlap.
 */
export const isPostNumber = (id: string) => /^[0-9]{1,10}$/.test(id);
export const isPostShareId = (id: string) => /^[A-Za-z0-9]{12}$/.test(id);

/** The link to share. The server chooses `link_id`. Posts without one use their number. */
export const postUrl = (post: { id: number; link_id?: string | null }) =>
  `https://parkquest.me/p/${post.link_id ?? post.id}`;

/** A person's public passport page. Who can see what is decided by the page. */
export const profileUrl = (username: string) =>
  `https://parkquest.me/u/${encodeURIComponent(username)}`;

/** A collection's page. */
export const collectionUrl = (slug: string) =>
  `https://parkquest.me/collections/${encodeURIComponent(slug)}`;
