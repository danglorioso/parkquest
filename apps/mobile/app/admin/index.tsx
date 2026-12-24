import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { AdminMenu } from '@/components/AdminMenu';
import { AdminGoProvider, SECTIONS, isSection, type AdminSection } from '@/components/admin/AdminNav';
import Dashboard from '@/components/admin/sections/Dashboard';
import Activity from '@/components/admin/sections/Activity';
import Parks from '@/components/admin/sections/Parks';
import Posts from '@/components/admin/sections/Posts';
import Users from '@/components/admin/sections/Users';
import Badges from '@/components/admin/sections/Badges';
import Visits from '@/components/admin/sections/Visits';
import Reports from '@/components/admin/sections/Reports';

// The app's admin (v2.1 redesign, item 58): one screen whose menu swaps the
// section in place, so moving around admin never stacks screens. Back always
// leaves admin. /admin?section=reports opens a section directly.

const BODY: Record<AdminSection, () => React.ReactNode> = {
  dashboard: Dashboard, activity: Activity, parks: Parks, posts: Posts,
  users: Users, badges: Badges, visits: Visits, reports: Reports,
};

export default function AdminRoute() {
  const { section: initial } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<AdminSection>(isSection(initial) ? initial : 'dashboard');
  const Body = BODY[section];
  const label = SECTIONS.find(s => s.key === section)!.label;

  return (
    <AdminGoProvider value={setSection}>
      <Stack.Screen
        options={{
          title: section === 'dashboard' ? 'Admin' : label,
          // The header renders outside this tree, so the menu gets props, not context.
          headerRight: () => <AdminMenu value={section} onChange={setSection} />,
        }}
      />
      <Body key={section} />
    </AdminGoProvider>
  );
}
