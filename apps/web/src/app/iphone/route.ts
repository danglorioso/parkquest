import { installRedirect } from '@/lib/installRedirect';

// parkquest.me/iphone: the welcome email's install link (see lib/installLinks.ts).
export const GET = installRedirect('iphone');
export const dynamic = 'force-dynamic';
