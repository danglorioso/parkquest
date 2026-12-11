import { Stack } from 'expo-router';
import { TabInsets } from '@/components/TabInsets';

export default function FeedStackLayout() {
  return (
    <TabInsets>
      <Stack screenOptions={{ headerShown: false }} />
    </TabInsets>
  );
}
