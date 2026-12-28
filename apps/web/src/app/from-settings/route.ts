import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/from-settings: the website settings page's App Store links (see lib/installLinks.ts).
export const GET = installRedirect('from-settings');
export const dynamic = 'force-dynamic';
