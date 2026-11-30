import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { r2, R2_BUCKET, R2_PUBLIC_URL } from "./r2";
import { isUserId } from "./userId";

// visits.photos is string[]; posts.photos is nominally { url, key, name }[] but in
// practice visit-linked posts get the same string[] as visits — handle both shapes.
export function extractPhotoUrls(photos: unknown): string[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .map(p => {
      if (typeof p === "string") return p;
      if (p && typeof p === "object" && "url" in p) return String((p as { url: unknown }).url);
      return null;
    })
    .filter((u): u is string => !!u);
}

function r2KeyFromUrl(url: string): string | null {
  const prefix = `${R2_PUBLIC_URL}/`;
  return url.startsWith(prefix) ? url.slice(prefix.length) : null;
}

const sendDelete = (keys: string[]) =>
  r2.send(new DeleteObjectsCommand({
    Bucket: R2_BUCKET,
    Delete: { Objects: keys.map(Key => ({ Key })) },
  }));

async function deleteR2Keys(keys: string[]): Promise<number> {
  if (keys.length === 0) return 0;
  await sendDelete(keys);
  return keys.length;
}

// Only deletes photos in this user's own folder. Other URLs are skipped.
export async function deleteR2PhotosForUser(urls: string[], userId: string): Promise<number> {
  const ownerPrefix = `visits/${userId}/`;
  const keys = urls
    .map(r2KeyFromUrl)
    .filter((k): k is string => !!k && k.startsWith(ownerPrefix));
  return deleteR2Keys(keys);
}

// Deletes everything in this user's folder, for account deletion. Throws if
// anything can't be deleted, so the account is kept and they can try again.
export async function deleteAllR2PhotosForUser(userId: string): Promise<void> {
  // Checked so the folder can only ever be one person's.
  if (!isUserId(userId)) throw new Error("Invalid user ID");
  const folder = `visits/${userId}/`;

  let nextPage: string | undefined;
  do {
    const page = await r2.send(new ListObjectsV2Command({
      Bucket: R2_BUCKET,
      Prefix: folder,
      ContinuationToken: nextPage,
    }));
    const keys = (page.Contents ?? []).flatMap(({ Key }) => (Key?.startsWith(folder) ? [Key] : []));
    if (keys.length > 0) {
      // A delete can succeed overall while some files in it fail.
      const { Errors } = await sendDelete(keys);
      if (Errors?.length) throw new Error(`${Errors.length} photos couldn't be deleted`);
    }
    nextPage = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (nextPage);
}
