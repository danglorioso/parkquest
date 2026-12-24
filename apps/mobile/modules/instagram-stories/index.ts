import { requireOptionalNativeModule } from 'expo';

type InstagramStoriesNative = {
  canShare(): Promise<boolean>;
  share(
    appId: string,
    fileUri: string,
    asSticker: boolean,
    topColor: string | null,
    bottomColor: string | null,
  ): Promise<boolean>;
};

// Null on builds made before this module existed (an old TestFlight or dev
// client running a newer JS bundle), so callers can ask for an update.
const native = requireOptionalNativeModule<InstagramStoriesNative>('InstagramStories');

export const instagramStoriesAvailable = native != null;

export async function canShareToInstagramStory(): Promise<boolean> {
  return native ? native.canShare() : false;
}

/**
 * Opens Instagram's Story composer with the image at fileUri. As a
 * background it fills the story; as a sticker it sits over a gradient from
 * topColor to bottomColor (hex like "#141D16"). Resolves false when
 * Instagram isn't installed.
 */
export async function shareToInstagramStory(
  appId: string,
  fileUri: string,
  opts: { asSticker?: boolean; topColor?: string; bottomColor?: string } = {},
): Promise<boolean> {
  if (!native) return false;
  return native.share(appId, fileUri, !!opts.asSticker, opts.topColor ?? null, opts.bottomColor ?? null);
}
