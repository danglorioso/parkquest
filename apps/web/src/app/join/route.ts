import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/join: the X profile's install link (see lib/installLinks.ts).
export const GET = installRedirect('join');
export const dynamic = 'force-dynamic';
