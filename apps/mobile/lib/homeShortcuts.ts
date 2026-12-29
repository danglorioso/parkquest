import type { HomeShortcut } from '@/modules/home-shortcuts';

// The menu from a long press on the app icon, for anyone signed in (Dan, Dec
// 29). iOS shows four at most, so admins get Admin in place of Map. The first
// is the one nearest the icon.

const LOG = { id: 'log', title: 'Log a visit', symbol: 'plus', page: '/log-visit' };
const FEED = { id: 'feed', title: 'Feed', symbol: 'newspaper', page: '/feed' };
const PASSPORT = { id: 'passport', title: 'Your passport', symbol: 'book.closed', page: '/profile' };
const MAP = { id: 'map', title: 'Map', symbol: 'map', page: '/map' };
const ADMIN = { id: 'admin', title: 'Admin', symbol: 'shield', page: '/admin' };
const ALL = [LOG, FEED, PASSPORT, MAP, ADMIN];

export const homeShortcuts = (isAdmin: boolean): HomeShortcut[] =>
  [LOG, FEED, PASSPORT, isAdmin ? ADMIN : MAP].map(({ id, title, symbol }) => ({ id, title, symbol }));

/** The page a shortcut opens. */
export const pageForShortcut = (id: string) => ALL.find(s => s.id === id)?.page ?? null;

/** Shortcuts to a tab, by the page they open, and the tab's name. */
export const TAB_PAGES: Record<string, string> = { '/feed': 'feed', '/map': 'map', '/profile': 'profile' };
