// Signed out, a post's photo is only ever a blurred copy made on the server
// (api/posts/[id]/blurred-photo). The real photo's address is never sent, so
// it can't be read from the page or the API.

export const blurredPhotoUrl = (postId: number | string) => `/api/posts/${postId}/blurred-photo`;

/** What a signed-out visitor gets in place of a post's photos: one, blurred. */
export const blurredPhotos = (postId: number | string, photos: unknown): string[] | null =>
  Array.isArray(photos) ? (photos.length > 0 ? [blurredPhotoUrl(postId)] : []) : null;

export const isBlurredPhoto = (url: string | undefined) => !!url && /^\/api\/posts\/\d+\/blurred-photo$/.test(url);
