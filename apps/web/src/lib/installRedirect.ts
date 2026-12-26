import { after, NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { INSTALL_LINKS, appStoreCampaignUrl, type InstallWord } from '@/lib/installLinks';

// Link previews (Instagram, iMessage, Slack…) fetch the link too; they
// aren't people tapping it.
const PREVIEW_BOT = /bot|crawl|spider|preview|facebookexternalhit|meta-externalagent|whatsapp|telegram|discord|slack|embedly|curl|wget/i;

/**
 * The GET handler for one install link (see lib/installLinks.ts). iPhones,
 * iPads and computers go to the App Store listing tagged with the link's
 * campaign; Android goes to the website, which does everything the app
 * does, unless the tap came from there. Each tap is counted by day, link and device.
 */
export function installRedirect(word: InstallWord) {
  const { campaign } = INSTALL_LINKS[word];
  return function GET(req: NextRequest) {
    const ua = req.headers.get('user-agent') ?? '';
    const device = /iphone|ipad|ipod/i.test(ua) ? 'ios' : /android/i.test(ua) ? 'android' : 'other';
    const to = device === 'android' && !word.startsWith('from-') ? new URL('/', req.url) : appStoreCampaignUrl(campaign);
    if (req.method === 'GET' && !PREVIEW_BOT.test(ua)) after(() => countClick(campaign, device));
    return NextResponse.redirect(to, { status: 302, headers: { 'Cache-Control': 'no-store' } });
  };
}

async function countClick(campaign: string, device: string) {
  await db.execute(sql`
    INSERT INTO install_link_clicks (day, campaign, device, clicks)
    VALUES ((now() AT TIME ZONE 'America/New_York')::date, ${campaign}, ${device}, 1)
    ON CONFLICT (day, campaign, device) DO UPDATE SET clicks = install_link_clicks.clicks + 1
  `).catch(err => console.error('[install link] click not counted', err));
}
