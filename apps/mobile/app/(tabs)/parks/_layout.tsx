import { Stack } from 'expo-router';
import { TabInsets } from '@/components/TabInsets';
import { STATIC, colorStr, useColors } from '@/lib/palette';

export default function ParksStackLayout() {
  const T = useColors();
  return (
    <TabInsets>
      <Stack screenOptions={{ headerShown: false }}>
        {/* A journal entry opened from Explore's stamp lightbox. It hides the
            header itself; its "Visit not found" state shows one, styled like
            the You tab's, with a plain back arrow (no "index" label). */}
        <Stack.Screen
          name="journal/[id]"
          options={{
            headerStyle: { backgroundColor: colorStr(STATIC.bg) },
            headerTitleStyle: { color: colorStr(STATIC.ink) },
            headerTintColor: T.primary,
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
      </Stack>
    </TabInsets>
  );
}
