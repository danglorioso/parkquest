import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/from-footer: the website footer's App Store links (see lib/installLinks.ts).
export const GET = installRedirect('from-footer');
export const dynamic = 'force-dynamic';
