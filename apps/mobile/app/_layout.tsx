import '../global.css';
import '../lib/a11y';

import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useFonts } from 'expo-font';
import { PaletteProvider, STATIC, colorStr, useColors } from '../lib/palette';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import { ClerkProvider, useAuth, useUser } from '@clerk/clerk-expo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';
import * as SplashScreen from 'expo-splash-screen';
import LoadingScreen, { LAUNCH_FADE_MS } from '../components/LoadingScreen';
import { ToastHost } from '../lib/toast';
import { MomentsHost } from '../components/MomentsHost';
import { OutboxHost } from '../components/OutboxHost';
import { PinchZoomHost } from '../lib/pinchZoom';
import { ImageLightboxHost } from '../lib/imageLightbox';
import { AvatarViewerHost } from '../lib/avatarViewer';
import { useAuthBootstrapReady } from '../lib/network';
import { useLandingReady } from '../lib/landingReady';
import { getLastAccount, syncLastAccountProfile, type AuthStrategy } from '../lib/lastAccount';
import { endDraftsSession, startDraftsSession } from '../lib/drafts';
import { endOutboxSession, startOutboxSession } from '../lib/outbox';
import { clearPassportCaches } from '../lib/passportCache';
import { SHEET } from '../lib/sheets';
import { isOnboardingPending } from '../lib/onboarding';
import { IncomingHost } from '@/components/IncomingHost';
import { enterApp, leftApp } from '../lib/enterApp';
import { whatsNewToShow } from '../lib/whatsNew';
import { useModalsClear } from '../lib/modals';
import { useOfflineAutoUpdate } from '../lib/offlineUpdate';

// The native launch screen stays up until LoadingScreen has drawn the same
// frame underneath it, then fades out quickly. Called here, at module scope,
// so it runs before the launch screen could auto-hide.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: LAUNCH_FADE_MS });

// enableNative captures native crashes (e.g. uncaught worklet exceptions —
// the SIGABRT class of crash that shows up with zero JS context in Apple's
// own crash logs) with a real JS stack attached, not just plain JS errors.
// Disabled in dev, and skipped entirely without a DSN — passing dsn: "" to
// Sentry.init (rather than not calling it at all) crashed launch, since the
// native side doesn't reliably gate on `enabled` before parsing the DSN.
if (!__DEV__ && process.env.EXPO_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
    enableNative: true,
    tracesSampleRate: 0.2,
  });
}

// Without a handler iOS silently drops pushes that arrive while the app is
// foregrounded (e.g. badge-earned right after logging a visit).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const tokenCache = {
  getToken: (key: string) => SecureStore.getItemAsync(key),
  saveToken: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  clearToken: (key: string) => SecureStore.deleteItemAsync(key),
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000 } },
});

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

function AuthSync() {
  const { isSignedIn, isLoaded, getToken } = useAuth();
  const { user } = useUser();
  const segments = useSegments();
  const router = useRouter();
  const wasSignedIn = useRef(false);
  const pushRequested = useRef(false);
  // Settings › Offline data › Update automatically: weekly, on Wi-Fi.
  useOfflineAutoUpdate(!!isSignedIn, getToken);
  // Never in a dependency array (see CLAUDE.md).
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // Log drafts and the You tab's saved passport are the signed-in account's
  // own (lib/drafts.ts, lib/passportCache.ts). Signing out forgets them on
  // this device. Visits waiting in the outbox stay on the phone (lib/outbox.ts)
  // and send when that account signs back in.
  useEffect(() => {
    if (isLoaded && !isSignedIn) { leftApp(); endDraftsSession(); endOutboxSession(); clearPassportCaches(); }
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    if (!isLoaded || (segments as string[]).length === 0) return;
    if (isSignedIn) wasSignedIn.current = true;
    const inAuth = segments[0] === '(auth)';
    // A new account goes to onboarding first (lib/onboarding.ts).
    if (isSignedIn && inAuth) enterApp(router);
    if (!isSignedIn && !inAuth && !wasSignedIn.current) router.replace('/(auth)/sign-in');
  }, [isLoaded, isSignedIn, segments]);

  // Keeps the device's "quick sign back in" snapshot (landing screen) fresh
  // whenever a live session is confirmed — self-heals if a sign-in call site
  // didn't get to tag its strategy (e.g. app killed mid-flow).
  useEffect(() => {
    if (!isSignedIn || !user) return;
    const fallbackStrategy: AuthStrategy = user.passwordEnabled
      ? 'password'
      : user.verifiedExternalAccounts?.some(a => a.provider === 'apple')
      ? 'apple'
      : user.verifiedExternalAccounts?.some(a => a.provider === 'google')
      ? 'google'
      : 'password';
    // Drafts first: they need the account this device remembered before this
    // sign-in, to decide who gets drafts saved before the v2.1 redesign.
    const userId = user.id;
    (async () => {
      const last = await getLastAccount();
      await startDraftsSession(userId, () => getTokenRef.current(), last?.userId ?? null);
      startOutboxSession(userId, () => getTokenRef.current());
      syncLastAccountProfile({
        userId: user.id,
        name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || null,
        username: user.username ?? null,
        email: user.primaryEmailAddress?.emailAddress ?? null,
        avatarUrl: user.imageUrl ?? null,
        fallbackStrategy,
      });
    })();
  }, [isSignedIn, user?.id]);

  useEffect(() => {
    if (!isSignedIn || pushRequested.current) return;
    pushRequested.current = true;

    const registerPush = async () => {
      const { status } = await Notifications.getPermissionsAsync();
      const finalStatus = status === 'undetermined'
        ? (await Notifications.requestPermissionsAsync()).status
        : status;
      if (finalStatus !== 'granted') return;

      // iPhone and iPad. (iPads used to be skipped here, after already being
      // asked for permission, so they never got pushes.) Simulators have no
      // APNs token and fail in the catch below.
      if (Platform.OS === 'ios') {
        try {
          const projectId = process.env.EXPO_PUBLIC_PROJECT_ID;
          const tokenData = await Notifications.getExpoPushTokenAsync(
            projectId ? { projectId } : undefined
          );
          const apiBase = process.env.EXPO_PUBLIC_API_URL ?? '';
          const tok = await getToken();
          if (tok) {
            const res = await fetch(`${apiBase}/api/push-tokens`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
              body: JSON.stringify({ token: tokenData.data }),
            });
            if (!res.ok) console.warn('[push] token registration rejected by server', res.status);
          }
        } catch (err) {
          // Also fires on the simulator (no APNs token available) — expected there.
          console.warn('[push] failed to register push token', err);
        }
      }
    };

    registerPush();
  }, [isSignedIn]);

  return null;
}

// What's new (lib/whatsNew.ts): once the splash is gone and a signed-in
// person is on the tabs, the first launch after an update shows that
// version's sheet. At most once a launch. If Search or another modal is open or
// still closing by then, it waits until that's gone (lib/modals.ts).
function WhatsNewGate({ appReady }: { appReady: boolean }) {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const segments = useSegments();
  const router = useRouter();
  const onTabs = segments[0] === '(tabs)';
  const modalsClear = useModalsClear();
  useEffect(() => {
    if (!appReady || !isSignedIn || !user || !onTabs || !modalsClear) return;
    let cancelled = false;
    // A beat after the splash fades, so the sheet doesn't land on it.
    const t = setTimeout(async () => {
      const versions = await whatsNewToShow({ accountCreatedAt: user.createdAt, onboarding: isOnboardingPending() });
      if (versions && !cancelled) router.push({ pathname: '/whats-new', params: { versions: versions.join(',') } } as never);
    }, 1200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [appReady, isSignedIn, user?.id, onTabs, modalsClear]);
  return null;
}

function SplashController({ onReady }: { onReady: () => void }) {
  const { isLoaded: clerkLoaded, isSignedIn } = useAuth();
  const [fontsLoaded] = useFonts({
    JetBrainsMono_400Regular,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
  });
  // Clerk's initial bootstrap hits the network with no timeout of its own —
  // offline (or a hung request), clerkLoaded never flips true and the splash
  // would sit forever. useAuthBootstrapReady proceeds without it once its
  // (online-aware) timeout elapses; the app falls back to cached offline
  // data and AuthSync re-evaluates once/if Clerk does finish loading.
  const authReady = useAuthBootstrapReady(clerkLoaded);
  // Explore mounts immediately behind the splash and starts loading right
  // away; the splash waits for that (or its own bootstrap timeout) instead of
  // handing off into an empty skeleton the instant fonts/auth resolve. Skip
  // the wait once we know the user is signed out (or Clerk never resolved):
  // that lands on sign-in, and Explore's load never fires to satisfy it.
  const landsInApp = !clerkLoaded || isSignedIn;
  const landingReady = useLandingReady();

  useEffect(() => {
    if (authReady && fontsLoaded && (landingReady || !landsInApp)) {
      onReady();
    }
  }, [authReady, fontsLoaded, landingReady, landsInApp]);

  return null;
}

function RootStack() {
  const T = useColors();
  const HEADER = {
    headerShown: true,
    headerStyle: { backgroundColor: colorStr(STATIC.bg) },
    headerTitleStyle: { color: colorStr(STATIC.ink) },
    headerTintColor: T.primary,
    headerShadowVisible: false,
  };
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: STATIC.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, headerBackTitle: '' }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
      <Stack.Screen
        name="(modals)/log-visit"
        options={{ ...SHEET.large, headerShown: false }}
      />
      {/* No park-sheet/[id] route — the map-dot park sheet is rendered
          inline inside (tabs)/map.tsx (see ParkProfileScreen there) rather
          than presented as its own screen. It used to be one, through
          three abandoned designs (two native-formSheet attempts, then a
          transparentModal wrapping the same custom Animated+PanResponder
          sheet built for this) — see the long comment above ParkDetailRoute
          in park/[id].tsx for the full history and why even the
          transparentModal design didn't hold up (react-native-screens
          demotes a backgrounded screen's activityState, making it
          genuinely non-interactive at the native level with no override —
          that's what made the map underneath un-pannable no matter how the
          sheet's own pointerEvents were configured). */}
      {/* Pre-share/export screen — modal over the passport (or straight over
          the profile via its share button). Passport itself has no route
          at all: it's PassportBackdrop, mounted permanently behind the
          profile tab's own screen (app/(tabs)/profile/index.tsx), not a
          navigable destination. */}
      {/* From Explore, Interests opens at half height and drags up to full,
          like Notifications (Dan, Dec 11). From Settings it stays full: a
          half sheet over the full Settings sheet would look cut off. */}
      <Stack.Screen
        name="interests"
        // Full height on iPad: there a half-height sheet is a small card in
        // the middle of the screen that cuts the tiles off (Dan, Dec 23).
        options={({ route }) =>
          (Platform.OS === 'ios' && Platform.isPad) || (route.params as { from?: string } | undefined)?.from === 'settings' ? SHEET.large : SHEET.mediumLarge}
      />
      <Stack.Screen name="feedback" options={SHEET.large} />
      <Stack.Screen name="location" options={SHEET.fit} />
      <Stack.Screen name="whats-new" options={SHEET.fit} />
      <Stack.Screen name="notifications" options={SHEET.mediumLargeGlass} />
      <Stack.Screen
        name="passport-share"
        options={{ presentation: 'modal', headerShown: false }}
      />
      {/* Settings (v2.1 redesign): one sheet with its own stack (app/settings). */}
      <Stack.Screen name="settings" options={SHEET.large} />
      <Stack.Screen
        name="user/[id]"
        options={{ ...HEADER, headerBackTitle: 'Back' }}
      />
      <Stack.Screen name="favorites" options={{ ...HEADER, title: 'Favorite parks', headerBackTitle: 'Back' }} />
      <Stack.Screen
        name="admin/index"
        options={{ ...HEADER, title: 'Admin', headerBackTitle: 'Back' }}
      />
      <Stack.Screen name="admin/person" options={{ ...HEADER, title: '', headerBackTitle: 'Back' }} />
    </Stack>
  );
}

function RootLayout() {
  const [appReady, setAppReady] = useState(false);

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <PaletteProvider>
          {/* initialWindowMetrics seeds the provider synchronously (measured
              natively before JS starts) instead of starting at insets=0 and
              correcting a frame later — without it, any screen positioned
              off insets.top on cold launch (e.g. the parks list title)
              could render under the notch/Dynamic Island for a frame, then
              visibly jump down once the real value arrives. */}
          <SafeAreaProvider initialMetrics={initialWindowMetrics}>
            <StatusBar style="auto" />
            <SplashController onReady={() => setAppReady(true)} />
            {/* Not wrapped in <ClerkLoaded> — that would block RootStack behind
                a still-unresolved Clerk bootstrap (e.g. offline), turning the
                splash timeout above into a blank screen instead of the app.
                AuthSync and every screen under RootStack already guard on
                isLoaded/getToken, so rendering before Clerk resolves is safe. */}
            <AuthSync />
            <RootStack />
            <WhatsNewGate appReady={appReady} />
            <IncomingHost appReady={appReady} />
            <LoadingScreen visible={!appReady} />
            <MomentsHost />
            <OutboxHost />
            <ToastHost />
            <PinchZoomHost />
            <ImageLightboxHost />
            <AvatarViewerHost />
          </SafeAreaProvider>
          </PaletteProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default Sentry.wrap(RootLayout);
