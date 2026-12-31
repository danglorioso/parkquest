import { createContext, useCallback, useContext } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

// The app's admin is one screen (v2.1 redesign, item 58): its sections sit side
// by side (AdminPager) instead of pushing another screen, so admin never stacks
// deeper. Only opening something (a person, a post, a park) pushes.

export type AdminSection = 'dashboard' | 'activity' | 'parks' | 'posts' | 'users' | 'badges' | 'visits' | 'reports';

/** In the web admin sidebar's order (apps/web/src/components/admin/nav.ts). */
export const SECTIONS: { key: AdminSection; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'activity', label: 'Activity' },
  { key: 'parks', label: 'Parks' },
  { key: 'posts', label: 'Posts' },
  { key: 'users', label: 'Users' },
  { key: 'badges', label: 'Badges' },
  { key: 'visits', label: 'Visits' },
  { key: 'reports', label: 'Reports' },
];

export const isSection = (s: unknown): s is AdminSection => SECTIONS.some(x => x.key === s);

/** A web admin link ("/admin/reports") as the section it opens, or null. */
export function sectionOf(href: string): AdminSection | null {
  if (href === '/admin') return 'dashboard';
  const m = href.match(/^\/admin\/([a-z-]+)$/);
  return m && isSection(m[1]) ? m[1] : null;
}

// Whether this section is the one showing. A swipe keeps the others around.
const ShownContext = createContext(true);
export const SectionShownProvider = ShownContext.Provider;
export const useSectionShown = () => useContext(ShownContext);

/** useFocusEffect, for the section showing only: loading and polling stop when you swipe away. */
export function useSectionFocus(effect: () => undefined | void | (() => void)) {
  const shown = useSectionShown();
  useFocusEffect(useCallback(() => (shown ? effect() : undefined), [shown, effect]));
}

// Holds the sections still while a finger drags across a chart.
const PagerLockContext = createContext<(locked: boolean) => void>(() => {});
export const PagerLockProvider = PagerLockContext.Provider;
export const usePagerLock = () => useContext(PagerLockContext);

const GoContext = createContext<(s: AdminSection) => void>(() => {});
export const AdminGoProvider = GoContext.Provider;

/** Opens an admin link in place, or pushes anything outside admin. */
export function useAdminLink() {
  const router = useRouter();
  const go = useContext(GoContext);
  return (href: string) => {
    const s = sectionOf(href);
    if (s) go(s);
    else router.push(href as never);
  };
}
