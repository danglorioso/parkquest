// What tapping an admin broadcast opens, as the website's address for it. The
// app turns it into its own page (apps/mobile/lib/incoming.ts, pageForPush).

export const BROADCAST_PAGES = [
  { path: '/map', label: 'Map' },
  { path: '/feed', label: 'Feed' },
  { path: '/badges', label: 'Badges' },
  { path: '/friends', label: 'Friends' },
  { path: '/profile', label: 'Passport' },
] as const;

export const broadcastParkUrl = (parkCode: string) => `/parks/${parkCode}`;

/** The park a broadcast opens, or null. */
export const broadcastParkCode = (url: string | null | undefined): string | null =>
  url?.match(/^\/parks\/([a-z0-9_-]{2,20})$/)?.[1] ?? null;

export const isBroadcastUrl = (url: unknown): url is string =>
  typeof url === 'string' && (BROADCAST_PAGES.some(p => p.path === url) || broadcastParkCode(url) !== null);

/** What it opens, in words. */
export const broadcastLinkLabel = (url: string, parkName?: string | null): string =>
  BROADCAST_PAGES.find(p => p.path === url)?.label ?? parkName ?? broadcastParkCode(url) ?? url;
