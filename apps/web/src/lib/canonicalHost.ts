// Web pages live on parkquest.me. www.parkquest.me still answers the API, the
// webhooks and the app-link files itself: the iPhone app calls www, and iOS
// drops the sign-in when it follows a redirect, so a redirect there takes the
// app offline (Dec 12–18, 2026). Clerk's webhook doesn't follow redirects
// either. That's why this happens here, for pages only, and www must never get
// a redirect in Vercel's domain settings. No server-only imports: middleware.ts
// reads this.

const WWW_HOST = 'www.parkquest.me';
const CANONICAL_ORIGIN = 'https://parkquest.me';

// Served on both hosts.
const BOTH_HOSTS = ['/api/', '/.well-known/', '/trpc/'];

/** The apex URL for a page request on www, or null to serve it where it is. */
export function wwwPageRedirect(host: string | null, pathname: string, search: string, method: string): string | null {
  if (host?.toLowerCase().split(':')[0] !== WWW_HOST) return null;
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (pathname === '/api' || BOTH_HOSTS.some(prefix => pathname.startsWith(prefix))) return null;
  return `${CANONICAL_ORIGIN}${pathname}${search}`;
}
