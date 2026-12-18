// Short install links: parkquest.me/<word>, one word per place we post a
// link, so we can tell which place brought an install. Each word sends
// iPhones to the App Store listing tagged with its campaign (ct), which App
// Store Connect reports downloads by. The word itself stays a plain one on
// purpose: Instagram shows a bio link exactly as typed, and parkquest.me/app
// looks trustworthy where a link full of tracking parameters wouldn't.
//
// To add one: an entry here, plus src/app/<word>/route.ts (copy app/route.ts).
// Keep a campaign once it's been posted, so its numbers stay comparable.
// No server-only imports: middleware.ts reads this.

export const INSTALL_LINKS = {
  app: { campaign: 'ig-bio', where: 'Instagram profile link' },
  get: { campaign: 'ig-story', where: 'Instagram story link stickers' },
  install: { campaign: 'install', where: 'Original short link' },
  download: { campaign: 'download', where: 'Original short link' },
} as const;

export type InstallWord = keyof typeof INSTALL_LINKS;

export const APP_STORE_ID = '6778208311';

/**
 * App Store Connect's provider token (pt), from Apps › ParkQuest › Analytics
 * › Campaigns › Generate campaign link. It isn't a secret: it's printed in
 * every campaign link. Until it's set, Apple ignores the campaign and these
 * installs count as plain web referrals; the click counts still work.
 */
export const APP_STORE_PROVIDER_TOKEN: string = '';

export function isInstallPath(pathname: string) {
  return Object.hasOwn(INSTALL_LINKS, pathname.slice(1));
}

export function appStoreCampaignUrl(campaign: string) {
  const q = new URLSearchParams();
  if (APP_STORE_PROVIDER_TOKEN) q.set('pt', APP_STORE_PROVIDER_TOKEN);
  q.set('ct', campaign);
  q.set('mt', '8');
  return `https://apps.apple.com/us/app/parkquest-national-park-log/id${APP_STORE_ID}?${q}`;
}
