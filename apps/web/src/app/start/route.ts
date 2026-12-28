import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/start: the TikTok profile's install link (see lib/installLinks.ts).
export const GET = installRedirect('start');
export const dynamic = 'force-dynamic';
