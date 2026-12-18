import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/install: an install link (see lib/installLinks.ts).
export const GET = installRedirect('install');
export const dynamic = 'force-dynamic';
