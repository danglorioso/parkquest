import { useEffect } from 'react';
import { useAuth, useUser } from '@clerk/clerk-expo';
import * as Notifications from 'expo-notifications';
import { useNavigationContainerRef, usePathname, useRouter, useSegments } from 'expo-router';
import { clearIncoming, openWhenReady, pageForPush, useIncoming } from '@/lib/incoming';
import { homeShortcuts, pageForShortcut, TAB_PAGES } from '@/lib/homeShortcuts';
import { closeModals, useModalsClear } from '@/lib/modals';
import { openYouMenuItem } from '@/lib/youMenu';
import { onHomeShortcut, setHomeShortcuts } from '@/modules/home-shortcuts';

// Opens pages asked for from outside the app (lib/incoming.ts): shared links,
// tapped push notifications, and the menu from a long press on the app icon (lib/homeShortcuts.ts). The
// menu is gone after signing out. The admin API checks the role itself, so
// Admin in the menu is only a way in.

/** Sheets that are fine to close on the way to a page. */
const CLOSES = new Set(['settings', 'notifications', 'interests', 'location', 'whats-new']);
/** Sign-in, or something half finished: the page opens once it's done. */
const WAITS = new Set(['(auth)', 'onboarding', '(modals)', 'feedback', 'passport-share']);

export function IncomingHost({ appReady }: { appReady: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const segments = useSegments() as string[];
  const at = segments[0] as string | undefined;
  const tab = segments[1] as string | undefined;
  const pathname = usePathname();
  const page = useIncoming();
  const modalsClear = useModalsClear();
  const isAdmin = !!isSignedIn && user?.publicMetadata?.role === 'admin';

  // Not while the account is still loading, or offline: the menu stays as it was.
  const known = isLoaded && (!isSignedIn || !!user);
  useEffect(() => {
    if (known) setHomeShortcuts(isSignedIn ? homeShortcuts(isAdmin) : []);
  }, [known, isSignedIn, isAdmin]);

  useEffect(() => onHomeShortcut(id => {
    const asked = pageForShortcut(id);
    if (asked) openWhenReady(asked);
  }), []);

  // A tapped push, including the one that launched the app.
  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!tapped || tapped.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const asked = pageForPush(tapped.notification.request.content.data?.url);
    // Cleared, so the same tap isn't opened again later.
    Notifications.clearLastNotificationResponse();
    if (asked) openWhenReady(asked);
  }, [tapped]);

  useEffect(() => {
    if (!page || !appReady || !at) return;
    const toTab = TAB_PAGES[page];
    // Log a visit and the tabs work offline too, when the account can't load.
    if (toTab || page === '/log-visit') {
      if (WAITS.has(at)) {
        // Already logging a visit, or in the middle of something else: stay
        // there, rather than jumping away whenever it's finished.
        if (at !== '(auth)' && at !== 'onboarding') clearIncoming();
        return;
      }
    } else {
      if (!known) return;
      if (page === '/admin' && !isAdmin) { clearIncoming(); return; }
      // A shared link opened while signed out waits for the sign-in.
      if (!isSignedIn || WAITS.has(at)) return;
    }

    // Search, a photo, or another modal closes first (lib/modals.ts), and being
    // clear of it brings us back here.
    if (!modalsClear) { closeModals(); return; }

    // Closing what's on top changes where we are, which brings us back here.
    // Settings can take two goes: its own pages, then the sheet.
    if (CLOSES.has(at) || (toTab && at !== '(tabs)')) { router.dismissAll(); return; }

    clearIncoming();
    if (page === '/profile') openYouMenuItem(router, 'passport');
    else if (toTab) {
      // The same as tapping the tab. On a page inside it, back to its first.
      if (tab === toTab && pathname !== page) router.dismissAll();
      else navigation.dispatch({ type: 'JUMP_TO', payload: { name: toTab } });
    } else if (pathname !== page) {
      router.push((page === '/log-visit' ? '/(modals)/log-visit' : page) as never);
    }
  }, [page, appReady, known, isSignedIn, isAdmin, at, tab, pathname, modalsClear]);

  return null;
}
