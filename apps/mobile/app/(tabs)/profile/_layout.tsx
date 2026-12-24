import { Stack } from 'expo-router';
import { TabInsets } from '@/components/TabInsets';
import { STATIC, colorStr, useColors } from '@/lib/palette';

export default function ProfileStackLayout() {
  const T = useColors();
  const HEADER = {
    headerStyle: { backgroundColor: colorStr(STATIC.bg) },
    headerTitleStyle: { color: colorStr(STATIC.ink) },
    headerTintColor: T.primary,
    headerShadowVisible: false,
    headerBackTitle: 'Profile',
  };
  return (
    <TabInsets>
      <Stack screenOptions={HEADER}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="badges"   options={{ title: 'Badges' }} />
        {/* Route/folder name (journal/*) is unchanged internally — this is a
            user-facing name: "Journal", each entry in it a visit (Dan, Dec 12). */}
        <Stack.Screen name="journal/index" options={{ title: 'Journal' }} />
        <Stack.Screen name="journal/[id]" options={{ headerBackTitle: 'Journal' }} />
        {/* Plain default back — arrow only, no label. headerBackTitle: '' falls
            back to the previous screen's route name ("index") instead of
            hiding the label, so this needs headerBackButtonDisplayMode
            instead. The feed opens its own copy of this screen in the Feed
            stack (app/(tabs)/feed/friends.tsx), so it never lands here. */}
        <Stack.Screen
          name="friends"
          options={{ title: 'Friends', headerBackButtonDisplayMode: 'minimal' }}
        />
      </Stack>
    </TabInsets>
  );
}
