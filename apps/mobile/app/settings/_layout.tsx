import { Stack } from 'expo-router';
import { STATIC } from '@/lib/palette';

// Settings (v2.1 redesign): one sheet with its own stack. The hub is first, and
// every page pushes inside the sheet with a "‹ Settings" pill to go back.
export const unstable_settings = { initialRouteName: 'index' };

export default function SettingsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: STATIC.bg } }} />
  );
}
