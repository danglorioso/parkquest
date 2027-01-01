// Signed out, posts in a list (a park's community, a profile) come with a
// blurred copy of their photo made on the server (api/posts/[id]/blurred-photo)
// instead of the photo's address. Opening a public post by its link shows the
// real photos (Dan, Dec 31). By its number, they come from
// api/posts/[id]/photos/[n].

export const blurredPhotoUrl = (postId: number | string) => `/api/posts/${postId}/blurred-photo`;

/** What a signed-out visitor gets in place of a post's photos: one, blurred. */
export const blurredPhotos = (postId: number | string, photos: unknown): string[] | null =>
  Array.isArray(photos) ? (photos.length > 0 ? [blurredPhotoUrl(postId)] : []) : null;

/** A public post's real photos, from the post's own address. */
export const postPhotoUrls = (postId: number | string, photos: unknown): string[] | null =>
  Array.isArray(photos) ? photos.map((_, n) => `/api/posts/${postId}/photos/${n}`) : null;

export const isBlurredPhoto = (url: string | undefined) => !!url && /^\/api\/posts\/\d+\/blurred-photo$/.test(url);
