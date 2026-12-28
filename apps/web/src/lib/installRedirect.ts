import { after, NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { INSTALL_LINKS, appStoreCampaignUrl, type InstallWord } from '@/lib/installLinks';

// Link previews (Instagram, iMessage, Slack…) fetch the link too; they
// aren't people tapping it.
const PREVIEW_BOT = /bot|crawl|spider|preview|facebookexternalhit|meta-externalagent|whatsapp|telegram|discord|slack|embedly|curl|wget/i;

// Links that name the iPhone app itself: our own website's App Store buttons
// and the welcome email. Sending a computer to the website from those would
// go nowhere new, so they open the App Store listing there too.
const ALWAYS_APP = (word: InstallWord) => word.startsWith('from-') || word === 'iphone';

/**
 * The GET handler for one install link (see lib/installLinks.ts). iPhones and
 * iPads go to the App Store listing tagged with the link's campaign.
 * Computers and Android go to the website, which does everything the app
 * does. Each tap is counted by day, link and device.
 *
 * An iPad's browser says it's a Mac unless asked otherwise, and only the page
 * can tell (a Mac has no touch screen). So a possible iPad gets a blank page
 * that checks and comes straight back with ?on=ipad or ?on=computer.
 */
export function installRedirect(word: InstallWord) {
  const { campaign } = INSTALL_LINKS[word];
  return function GET(req: NextRequest) {
    const ua = req.headers.get('user-agent') ?? '';
    const on = req.nextUrl.searchParams.get('on');
    const bot = PREVIEW_BOT.test(ua);
    // Chrome, Edge, and Firefox on a Mac give themselves away; iPad browsers never say these.
    const maybeIpad = /macintosh/i.test(ua) && !/chrome\/|firefox\//i.test(ua);
    if (maybeIpad && !on && !bot && !ALWAYS_APP(word)) return checkForIpad(`/${word}`);

    const device = /iphone|ipad|ipod/i.test(ua) || (maybeIpad && on === 'ipad') ? 'ios' : /android/i.test(ua) ? 'android' : 'other';
    const toStore = device === 'ios' || word.startsWith('from-') || (device === 'other' && ALWAYS_APP(word));
    const to = toStore ? appStoreCampaignUrl(campaign) : new URL('/', req.url);
    if (req.method === 'GET' && !bot) after(() => countClick(campaign, device));
    return NextResponse.redirect(to, { status: 302, headers: { 'Cache-Control': 'no-store' } });
  };
}

function checkForIpad(path: string) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>ParkQuest</title>`
    + `<script>location.replace('${path}?on='+(navigator.maxTouchPoints>1?'ipad':'computer'))</script>`
    + `<noscript><meta http-equiv="refresh" content="0;url=${path}?on=computer"></noscript></head><body></body></html>`;
  return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function countClick(campaign: string, device: string) {
  await db.execute(sql`
    INSERT INTO install_link_clicks (day, campaign, device, clicks)
    VALUES ((now() AT TIME ZONE 'America/New_York')::date, ${campaign}, ${device}, 1)
    ON CONFLICT (day, campaign, device) DO UPDATE SET clicks = install_link_clicks.clicks + 1
  `).catch(err => console.error('[install link] click not counted', err));
}
