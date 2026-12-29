import type { useRouter } from 'expo-router';
import type { MenuAction } from '@react-native-menu/menu';

// The menu of your own places (Dan, Dec 18): Explore's avatar on iPhone and
// your name at the bottom of the iPad sidebar both open it. Admins also get
// the admin dashboard, first in the list (Dan, Dec 29).

type Router = ReturnType<typeof useRouter>;

export function youMenuActions(isAdmin: boolean, ink: string): MenuAction[] {
  const items = [
    ...(isAdmin ? [{ id: 'admin', title: 'Admin', image: 'shield' }] : []),
    { id: 'passport', title: 'Your passport', image: 'book.closed' },
    { id: 'stamps', title: 'Stamps', image: 'seal' },
    { id: 'journal', title: 'Journal', image: 'text.book.closed' },
    { id: 'badges', title: 'Badges', image: 'rosette' },
    { id: 'friends', title: 'Friends', image: 'person.2' },
    { id: 'settings', title: 'Settings', image: 'gearshape' },
  ];
  // Explicit imageColor: the menu lib's new-arch bridge tints icons wrong
  // without one.
  return items.map(a => ({ ...a, imageColor: ink }));
}

/** The VoiceOver hint for whatever opens the menu. */
export const youMenuHint = (isAdmin: boolean) =>
  `Opens a menu: ${isAdmin ? 'admin, ' : ''}your passport, stamps, journal, badges, friends, and settings`;

/** Opens a menu item. The You page takes a fresh `at` with each ask, so asking twice still works. */
export function openYouMenuItem(router: Router, id: string) {
  const at = String(Date.now());
  if (id === 'passport') router.navigate({ pathname: '/profile', params: { passport: '1', at } } as never);
  else if (id === 'stamps' || id === 'journal' || id === 'badges') {
    router.navigate({ pathname: '/profile', params: { tab: id, at } } as never);
  } else if (id === 'friends') router.push('/profile/friends' as never);
  else if (id === 'settings') router.push('/settings' as never);
  else if (id === 'admin') router.push('/admin' as never);
}
