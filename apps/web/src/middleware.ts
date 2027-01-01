import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { withoutMalformedTokens } from '@/lib/malformedTokens';
import { isInstallPath } from '@/lib/installLinks';
import { wwwPageRedirect } from '@/lib/canonicalHost';

const withClerk = clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();
  
  // Always allow landing page
  if (req.nextUrl.pathname === '/') {
    return NextResponse.next();
  }

  // Install links (parkquest.me/app, /get, …) are for people without an account
  if (isInstallPath(req.nextUrl.pathname)) {
    return NextResponse.next();
  }

  // Always allow parks index and detail pages (public browsing)
  if (req.nextUrl.pathname === '/parks' || req.nextUrl.pathname.startsWith('/parks/')) {
    return NextResponse.next();
  }

  // Collection pages: the app's share button sends /collections/{slug}
  // links, so they open signed out too.
  if (req.nextUrl.pathname.startsWith('/collections/')) {
    return NextResponse.next();
  }

  // Public map — signed-out visitors get a read-only view (see app/map)
  if (req.nextUrl.pathname === '/map') {
    return NextResponse.next();
  }

  // Old public profile links, which redirect to /u/<username>
  if (req.nextUrl.pathname.startsWith('/profile/')) {
    return NextResponse.next();
  }

  // App share links (/u/<username> profiles, /p/<id> posts) and
  // Apple/Google app-association files must be publicly reachable
  if (
    req.nextUrl.pathname.startsWith('/u/') ||
    req.nextUrl.pathname.startsWith('/p/') ||
    req.nextUrl.pathname.startsWith('/.well-known/')
  ) {
    return NextResponse.next();
  }
  
  // Always allow API routes (they handle their own auth)
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  // Link-preview image routes must be publicly reachable — crawlers (iMessage,
  // Slack, etc.) fetch these signed-out; a redirect-to-/ here breaks the preview
  if (req.nextUrl.pathname.startsWith('/opengraph-image') || req.nextUrl.pathname.startsWith('/twitter-image')) {
    return NextResponse.next();
  }
  
  // Allow auth pages — page components handle their own redirect logic
  if (req.nextUrl.pathname.startsWith('/sign-in') || req.nextUrl.pathname.startsWith('/sign-up')) {
    return NextResponse.next();
  }

  // Always allow sso-callback for OAuth to complete
  if (req.nextUrl.pathname === '/sso-callback') {
    return NextResponse.next();
  }

  // Allow onboarding — new SSO users may not have a session yet (missing_requirements)
  if (req.nextUrl.pathname.startsWith('/onboarding')) {
    return NextResponse.next();
  }

  // Public support / contact page
  if (req.nextUrl.pathname === '/support') {
    return NextResponse.next();
  }

  // Public legal pages
  if (req.nextUrl.pathname === '/privacy' || req.nextUrl.pathname === '/terms') {
    return NextResponse.next();
  }

  // Search engines read these signed out
  if (req.nextUrl.pathname === '/robots.txt' || req.nextUrl.pathname === '/sitemap.xml') {
    return NextResponse.next();
  }
  
  // For ALL other routes, require auth
  // Signed out: the landing page signs you in, then sends you back to the
  // page you asked for (AuthHeroLayout reads ?redirect=, query included).
  if (!userId) {
    const url = req.nextUrl.clone();
    const wanted = req.nextUrl.pathname + req.nextUrl.search;
    url.pathname = '/';
    url.search = '';
    url.searchParams.set('redirect', wanted);
    return NextResponse.redirect(url);
  }
  
  // User is authenticated, allow access
  return NextResponse.next();
});

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  // Pages on www move to parkquest.me; the API stays on both (lib/canonicalHost.ts).
  const toApex = wwwPageRedirect(req.headers.get('host'), req.nextUrl.pathname, req.nextUrl.search, req.method);
  if (toApex) return NextResponse.redirect(toApex, 308);

  return withClerk(withoutMalformedTokens(req), event);
}

export const config = {
  matcher: [
    '/((?!_next|park-outlines/|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};