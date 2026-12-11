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
        <Stack.Screen name="stats"    options={{ title: 'Your stats', headerBackButtonDisplayMode: 'minimal' }} />
        {/* Route/folder name (journal/*) is unchanged internally — this is a
            user-facing rename only ("Journal" → "Visits"). */}
        <Stack.Screen name="journal/index" options={{ title: 'Visits' }} />
        <Stack.Screen name="journal/[id]" options={{ headerBackTitle: 'Visits' }} />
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
