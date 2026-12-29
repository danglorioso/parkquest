import { useEffect } from 'react';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { usePathname, useRouter, useSegments } from 'expo-router';
import { clearIncoming, openWhenReady, useIncoming } from '@/lib/incoming';
import { onHomeShortcut, setHomeShortcuts } from '@/modules/home-shortcuts';

// Opens pages asked for from outside the app (lib/incoming.ts): shared links,
// and "Admin" in the menu from a long press on the app icon. Only admins have
// that menu, and it's gone after signing out. The admin API checks the role
// itself, so the menu is only a way in.

/** Sheets that are fine to close on the way to a page. */
const CLOSES = new Set(['settings', 'notifications', 'interests', 'location', 'whats-new']);
/** Sign-in, or something half finished: the page opens once it's done. */
const WAITS = new Set(['(auth)', 'onboarding', '(modals)', 'feedback', 'passport-share']);

export function IncomingHost({ appReady }: { appReady: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const at = useSegments()[0] as string | undefined;
  const pathname = usePathname();
  const page = useIncoming();
  const isAdmin = !!isSignedIn && user?.publicMetadata?.role === 'admin';

  // Not while the account is still loading, or offline: the menu stays as it was.
  const known = isLoaded && (!isSignedIn || !!user);
  useEffect(() => {
    if (known) setHomeShortcuts(isAdmin ? [{ id: 'admin', title: 'Admin', symbol: 'shield' }] : []);
  }, [known, isAdmin]);

  useEffect(() => onHomeShortcut(id => { if (id === 'admin') openWhenReady('/admin'); }), []);

  useEffect(() => {
    if (!page || !appReady || !known || !at) return;
    if (page === '/admin' && !isAdmin) { clearIncoming(); return; }
    // A shared link opened while signed out waits for the sign-in.
    if (!isSignedIn || WAITS.has(at)) return;
    clearIncoming();
    if (pathname === page) return;
    if (CLOSES.has(at)) router.dismissAll();
    router.push(page as never);
  }, [page, appReady, known, isSignedIn, isAdmin, at, pathname]);

  return null;
}
