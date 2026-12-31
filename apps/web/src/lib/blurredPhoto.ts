// Signed out, posts in a list (a park's community, a profile) come with a
// blurred copy of their photo made on the server (api/posts/[id]/blurred-photo)
// instead of the photo's address. Opening a public post by its link shows the
// real photos (Dan, Dec 31).

export const blurredPhotoUrl = (postId: number | string) => `/api/posts/${postId}/blurred-photo`;

/** What a signed-out visitor gets in place of a post's photos: one, blurred. */
export const blurredPhotos = (postId: number | string, photos: unknown): string[] | null =>
  Array.isArray(photos) ? (photos.length > 0 ? [blurredPhotoUrl(postId)] : []) : null;

export const isBlurredPhoto = (url: string | undefined) => !!url && /^\/api\/posts\/\d+\/blurred-photo$/.test(url);
