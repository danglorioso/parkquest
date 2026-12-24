import { Stack } from 'expo-router';
import { TabInsets } from '@/components/TabInsets';

export default function ParksStackLayout() {
  return (
    <TabInsets>
      <Stack screenOptions={{ headerShown: false }} />
    </TabInsets>
  );
}
