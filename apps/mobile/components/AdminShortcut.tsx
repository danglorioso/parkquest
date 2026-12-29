import { useEffect, useState } from 'react';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { useRouter, useSegments } from 'expo-router';
import { onHomeShortcut, setHomeShortcuts } from '@/modules/home-shortcuts';

// Admins get "Admin" in the menu from a long press on the app icon. It's gone
// after signing out, and nobody else ever has it. The admin API checks the
// role itself, so this is only a way in.

/** Sheets that are fine to close on the way to admin. */
const CLOSES = new Set(['settings', 'notifications', 'interests', 'location', 'whats-new']);
/** Sign-in, or something half finished: admin opens once it's done. */
const WAITS = new Set(['(auth)', 'onboarding', '(modals)', 'feedback', 'passport-share']);

export function AdminShortcut({ appReady }: { appReady: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const at = useSegments()[0] as string | undefined;
  const isAdmin = !!isSignedIn && user?.publicMetadata?.role === 'admin';
  const [asked, setAsked] = useState(false);

  // Not while the account is still loading, or offline: the menu stays as it was.
  const known = isLoaded && (!isSignedIn || !!user);
  useEffect(() => {
    if (known) setHomeShortcuts(isAdmin ? [{ id: 'admin', title: 'Admin', symbol: 'shield' }] : []);
  }, [known, isAdmin]);

  useEffect(() => onHomeShortcut(id => { if (id === 'admin') setAsked(true); }), []);

  useEffect(() => {
    if (!asked || !appReady || !known || !at) return;
    if (!isAdmin) { setAsked(false); return; }
    if (WAITS.has(at)) return;
    setAsked(false);
    if (at === 'admin') return;
    if (CLOSES.has(at)) router.dismissAll();
    router.push('/admin' as never);
  }, [asked, appReady, known, isAdmin, at]);

  return null;
}
