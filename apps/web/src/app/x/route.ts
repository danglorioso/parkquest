import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/x: the X profile's install link (see lib/installLinks.ts).
export const GET = installRedirect('x');
export const dynamic = 'force-dynamic';
