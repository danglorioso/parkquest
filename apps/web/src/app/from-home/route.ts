import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/from-home: the homepage's App Store button (see lib/installLinks.ts).
export const GET = installRedirect('from-home');
export const dynamic = 'force-dynamic';
