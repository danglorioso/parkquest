// Short install links: parkquest.me/<word>, one word per place we post a
// link, so we can tell which place brought an install. Each word sends
// iPhones and iPads to the App Store listing tagged with its campaign (ct),
// which App Store Connect reports downloads by, and everyone else to the
// website (lib/installRedirect.ts). The word itself stays a plain one on
// purpose: Instagram shows a bio link exactly as typed, and parkquest.me/app
// looks trustworthy where a link full of tracking parameters wouldn't.
//
// The from-… words are our own website's App Store buttons, so their taps and
// downloads are counted the same way.
//
// To add one: an entry here, plus src/app/<word>/route.ts (copy app/route.ts).
// Keep a campaign once it's been posted, so its numbers stay comparable.
// No server-only imports: middleware.ts reads this.

export const INSTALL_LINKS = {
  app: { campaign: 'ig-bio', where: 'Instagram profile link' },
  get: { campaign: 'ig-story', where: 'Instagram story link stickers' },
  join: { campaign: 'x-bio', where: 'X profile link' },
  start: { campaign: 'tiktok-bio', where: 'TikTok profile link' },
  install: { campaign: 'install', where: 'Original short link' },
  download: { campaign: 'download', where: 'Original short link' },
  'from-home': { campaign: 'site-home', where: 'Website homepage button' },
  'from-footer': { campaign: 'site-footer', where: 'Website footer' },
  'from-settings': { campaign: 'site-settings', where: 'Website settings page' },
  iphone: { campaign: 'welcome-email', where: 'Welcome email' },
} as const;

export type InstallWord = keyof typeof INSTALL_LINKS;

export const APP_STORE_ID = '6778208311';

/**
 * App Store Connect's provider token (pt), from Apps › ParkQuest › Analytics
 * › Campaigns › Generate campaign link. It isn't a secret: it's printed in
 * every campaign link. Without it Apple ignores the campaign (ct).
 */
export const APP_STORE_PROVIDER_TOKEN = '128064591';

export function isInstallPath(pathname: string) {
  return Object.hasOwn(INSTALL_LINKS, pathname.slice(1));
}

export function appStoreCampaignUrl(campaign: string) {
  // Same shape as App Store Connect's campaign link generator. No country in
  // the path, so each person lands in their own storefront.
  const q = new URLSearchParams({ pt: APP_STORE_PROVIDER_TOKEN, ct: campaign, mt: '8' });
  return `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?${q}`;
}
