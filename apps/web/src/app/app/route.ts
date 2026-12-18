import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/app: an install link (see lib/installLinks.ts).
export const GET = installRedirect('app');
export const dynamic = 'force-dynamic';
