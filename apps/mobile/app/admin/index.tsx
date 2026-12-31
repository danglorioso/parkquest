import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/lib/palette';
import { AdminSearch } from '@/components/admin/AdminSearch';
import { AdminPager } from '@/components/admin/AdminPager';
import { AdminTabs } from '@/components/admin/AdminTabs';
import { AdminGoProvider, isSection, type AdminSection } from '@/components/admin/AdminNav';
import Dashboard from '@/components/admin/sections/Dashboard';
import Activity from '@/components/admin/sections/Activity';
import Parks from '@/components/admin/sections/Parks';
import Posts from '@/components/admin/sections/Posts';
import Users from '@/components/admin/sections/Users';
import Badges from '@/components/admin/sections/Badges';
import Collections from '@/components/admin/sections/Collections';
import Visits from '@/components/admin/sections/Visits';
import Broadcast from '@/components/admin/sections/Broadcast';
import Email from '@/components/admin/sections/Email';
import Reports from '@/components/admin/sections/Reports';
import Usernames from '@/components/admin/sections/Usernames';

// The app's admin (v2.1 redesign, item 58): one screen whose sections sit side
// by side under their tabs, so moving around admin never stacks screens. Back always
// leaves admin. /admin?section=reports opens a section directly.

const BODY: Record<AdminSection, React.ComponentType> = {
  dashboard: Dashboard, activity: Activity, parks: Parks, posts: Posts,
  users: Users, badges: Badges, collections: Collections, visits: Visits,
  broadcast: Broadcast, email: Email, reports: Reports, usernames: Usernames,
};

export default function AdminRoute() {
  const router = useRouter();
  const T = useColors();
  const [searching, setSearching] = useState(false);
  const { section: initial } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<AdminSection>(isSection(initial) ? initial : 'dashboard');

  return (
    <AdminGoProvider value={setSection}>
      <Stack.Screen options={{
        title: 'Admin',
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Search admin" onPress={() => setSearching(true)} hitSlop={10} style={{ padding: 6 }}>
            <Ionicons name="search" size={21} color={T.primary} />
          </Pressable>
        ),
      }} />
      <View style={{ flex: 1 }}>
        <AdminTabs value={section} onChange={setSection} />
        <AdminPager value={section} onChange={setSection} bodies={BODY} />
      </View>
      {searching && (
        <AdminSearch onClose={() => setSearching(false)} onSection={s => { setSearching(false); setSection(s); }}
          onOpen={href => { setSearching(false); router.push(href as never); }} />
      )}
    </AdminGoProvider>
  );
}
