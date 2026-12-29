import { useSyncExternalStore } from 'react';

// Pages asked for from outside the app: a parkquest.me link, or the menu on
// the app icon. They can arrive before the app has loaded or signed in, so
// they wait here until IncomingHost can open them.

let waiting: string | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

/** Opens a page as soon as the app is ready for it. The latest one wins. */
export function openWhenReady(href: string) { waiting = href; changed(); }
export function clearIncoming() { waiting = null; changed(); }
export const useIncoming = () =>
  useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => waiting);

/**
 * The page a shared link opens, or null for any other link: posts, people,
 * and parks, whose page is /parks/<code> on the web and /park/<code> here.
 */
export function pageForLink(url: string): string | null {
  const m = url.match(/^(?:https?:\/\/(?:www\.)?parkquest\.me|parkquest:\/)?\/(p|u|parks)\/([\w.%~@-]+)\/?(?:[?#].*)?$/i);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  return kind === 'parks' ? `/park/${m[2].toLowerCase()}` : `/${kind}/${m[2]}`;
}
