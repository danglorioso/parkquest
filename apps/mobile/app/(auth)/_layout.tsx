import { Stack } from 'expo-router';
import { STATIC } from '@/lib/palette';

// Sign-in, Sign in with email and Create account (v2.1 redesign). No native
// headers: the form steps have their own glass back button.
export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: STATIC.bg } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="login" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}
