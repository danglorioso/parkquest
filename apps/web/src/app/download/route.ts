import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/download: an install link (see lib/installLinks.ts).
export const GET = installRedirect('download');
export const dynamic = 'force-dynamic';
