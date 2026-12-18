import { createContext, useContext } from 'react';
import { useRouter } from 'expo-router';

// The app's admin is one screen (v2.1 redesign, item 58): the menu swaps the
// section in place instead of pushing another screen, so admin never stacks
// deeper. Only leaving admin (a person, a post, a park) pushes.

export type AdminSection = 'dashboard' | 'activity' | 'parks' | 'posts' | 'users' | 'badges' | 'visits' | 'reports';

/** In the web admin sidebar's order (apps/web/src/components/admin/nav.ts). */
export const SECTIONS: { key: AdminSection; label: string; icon: string }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'square.grid.2x2' },
  { key: 'activity', label: 'Activity', icon: 'waveform.path.ecg' },
  { key: 'parks', label: 'Parks', icon: 'tree' },
  { key: 'posts', label: 'Posts', icon: 'photo' },
  { key: 'users', label: 'Users', icon: 'person.2' },
  { key: 'badges', label: 'Badges', icon: 'rosette' },
  { key: 'visits', label: 'Visits', icon: 'mappin.and.ellipse' },
  { key: 'reports', label: 'Reports', icon: 'flag' },
];

export const isSection = (s: unknown): s is AdminSection => SECTIONS.some(x => x.key === s);

/** A web admin link ("/admin/reports") as the section it opens, or null. */
export function sectionOf(href: string): AdminSection | null {
  if (href === '/admin') return 'dashboard';
  const m = href.match(/^\/admin\/([a-z-]+)$/);
  return m && isSection(m[1]) ? m[1] : null;
}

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
