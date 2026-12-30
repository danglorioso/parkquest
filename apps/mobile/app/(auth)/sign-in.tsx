import {
  LayoutAnimation, Linking, StyleSheet, TouchableOpacity, View, useColorScheme,
} from 'react-native';
import { Text } from '@/components/Text';
import { useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useOAuth, useSignUp, useUser } from '@clerk/clerk-expo';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  AuthButton, clerkCode, clerkMsg, ErrorBox, OAuthButton, OrDivider, useUsernameCheck,
} from '@/components/AuthAtoms';
import {
  dismissPendingSignUp, isUsernameTaken, OneLastThing, pendingSignUpDismissed,
} from '@/components/OneLastThing';
import { Avatar } from '@/components/Avatar';
import { DuskScene } from '@/components/DuskScene';
import { STATIC as C, useColors } from '@/lib/palette';
import { clearLastAccount, getLastAccount, hasSignedInHere, markLastAuthStrategy, type LastAccount } from '@/lib/lastAccount';
import { enterApp } from '@/lib/enterApp';
import { markOnboardingPending } from '@/lib/onboarding';
import { trackSignup } from '@/lib/signupSteps';

const WEB = process.env.EXPO_PUBLIC_API_URL ?? 'https://www.parkquest.me';

// Sign-in (v2.1 redesign; modeled on the web sign-in): the dusk scene with the
// logo and "Every park. One journal.", fading into the sign-in column.
// - First install (no account has signed in on this phone): "Start your
//   quest.", Continue with Apple (white) or Google, or Sign up with email,
//   and Already have an account? Sign in, which switches to Welcome below.
// - Welcome: "Back on the trail.", Continue with Apple (white) or Google, or
//   Sign in with email, and Create an account.
// - Returning (an account was used on this phone before): "Welcome back", the
//   last account with one-tap Continue, and Not you? Sign in. Never "Use
//   another account": one account each (Dan, Dec 23).
// - A new Apple or Google account still needs a username: "One last thing."
//   So does a sign-up left there earlier (Apple, Google or a verified email):
//   it comes back to the step here at the next sign-in.

function TermsLine() {
  const T = useColors();
  return (
    <Text style={styles.terms}>
      By continuing you agree to the{' '}
      <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => Linking.openURL(`${WEB}/terms`)}>Terms</Text>
      {' '}and{' '}
      <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => Linking.openURL(`${WEB}/privacy`)}>Privacy Policy</Text>.
    </Text>
  );
}

function Hero() {
  const insets = useSafeAreaInsets();
  const bg = useColorScheme() === 'dark' ? '#171511' : '#F2EBDB';
  return (
    <DuskScene style={{ flex: 1 }}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(8,17,12,0)', 'rgba(8,17,12,0.55)', bg]}
        locations={[0.55, 0.82, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.logo, { top: insets.top + 14 }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Path d="M3 20L9 9l3 5 3-7 6 13H3z" stroke="#FFFBF1" strokeWidth={2.2} />
          <Circle cx={20} cy={4} r={3.5} fill="#F6C27A" />
        </Svg>
        <Text style={styles.logoText}>ParkQuest</Text>
      </View>
      <View style={styles.heroText}>
        <Text style={styles.heroHeadline}>Every park.{'\n'}One journal.</Text>
        <Text style={styles.heroSub}>Log every national park you&apos;ve visited, plan the next one, and bring your friends along.</Text>
      </View>
    </DuskScene>
  );
}

export default function LandingScreen() {
  const router = useRouter();
  const T = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const { signUp, setActive, isLoaded: signUpLoaded } = useSignUp();
  const { startOAuthFlow: googleFlow } = useOAuth({ strategy: 'oauth_google' });
  const { startOAuthFlow: appleFlow  } = useOAuth({ strategy: 'oauth_apple' });

  // Set when Create account's Apple or Google button was tapped.
  const { oauth } = useLocalSearchParams<{ oauth?: 'apple' | 'google' }>();

  const [mode,      setMode]      = useState<'landing' | 'username'>('landing');
  const [username,  setUsername]  = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName,  setLastName]  = useState('');
  const [oauthBusy, setOauthBusy] = useState<'google' | 'apple' | null>(null);
  const [busy,      setBusy]      = useState(false);
  const [error,     setError]     = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [lastAccount, setLastAccount] = useState<LastAccount | null>(null);
  // Which welcome to show, once the Keychain has been read: 'create' on a
  // first install, 'signIn' once any account has signed in on this phone.
  const [welcome, setWelcome] = useState<'create' | 'signIn' | null>(null);
  // Stores the OAuth sign-up object that needs a username to complete.
  const pendingOAuthSignUpRef = useRef<any>(null);
  const pendingSetActiveRef   = useRef<((params: any) => Promise<void>) | null>(null);
  const pendingOAuthProviderRef = useRef<'google' | 'apple' | null>(null);
  // A sign-up resumed from email (its Terms were ticked on Create account).
  const pendingEmailRef = useRef<string | null>(null);

  useEffect(() => {
    Promise.all([getLastAccount(), hasSignedInHere()]).then(([last, before]) => {
      setLastAccount(last);
      setWelcome(before ? 'signIn' : 'create');
    });
  }, []);

  // For the admin dashboard: which screen people leave on. Start your quest is
  // a first install; the other welcomes are mostly people with an account.
  useEffect(() => {
    if (mode === 'username') trackSignup({ step: 'username' });
    else if (welcome === 'create' && !lastAccount && !oauth) trackSignup({ step: 'start' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, welcome]);

  const switchWelcome = (to: 'create' | 'signIn') => {
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setError('');
    setWelcome(to);
  };

  // "Not you? Sign in": the sign-in side of the Welcome step.
  const handleNotYou = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setLastAccount(null);
    setWelcome('signIn');
    clearLastAccount();
  };

  const lastAccountLabel = lastAccount
    ? lastAccount.name || (lastAccount.username ? `@${lastAccount.username}` : lastAccount.email) || 'Your account'
    : '';
  const lastAccountBtnLabel = lastAccount?.strategy === 'apple'  ? 'Continue with Apple'
    : lastAccount?.strategy === 'google' ? 'Continue with Google'
    : 'Continue';
  const lastAccountSub = lastAccount?.strategy === 'apple'  ? 'Last signed in with Apple'
    : lastAccount?.strategy === 'google' ? 'Last signed in with Google'
    : 'Last signed in with a password';

  const handleContinueLastAccount = () => {
    if (!lastAccount) return;
    if (lastAccount.strategy === 'password') {
      router.push({ pathname: '/(auth)/login', params: { email: lastAccount.email ?? '' } } as never);
    } else {
      handleOAuth(lastAccount.strategy);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setError('');
    setOauthBusy(provider);
    // With a last account it's Welcome back: they have one already.
    if (!lastAccount) trackSignup({ step: 'provider', method: provider });
    try {
      const flow = provider === 'google' ? googleFlow : appleFlow;
      const { createdSessionId, setActive: sa, signUp: oauthSU } = await flow();
      if (createdSessionId) {
        markLastAuthStrategy(provider);
        // Use flow's setActive, fall back to the hook's setActive (Apple can omit it).
        await (sa ?? setActive)!({ session: createdSessionId });
        enterApp(router);
      } else if ((oauthSU as any)?.status === 'missing_requirements') {
        // Store the OAuth sign-up object — useSignUp()'s signUp may not reflect it.
        pendingOAuthSignUpRef.current = oauthSU;
        pendingSetActiveRef.current = (sa ?? setActive) as any;
        pendingOAuthProviderRef.current = provider;
        pendingEmailRef.current = null;
        // Apple/Google already supplied name via the identity token: filled
        // in, so nobody types it again (App Review 4.8 / HIG).
        const su = oauthSU as any;
        setFirstName(su?.firstName ?? '');
        setLastName(su?.lastName ?? '');
        setMode('username');
      }
      // else: user cancelled the OAuth sheet — do nothing, no error
    } catch (e) {
      const ce = e as { errors?: { code?: string }[]; code?: string };
      const code = ce?.errors?.[0]?.code ?? ce?.code ?? '';
      // Swallow Apple-specific cancellation signals silently.
      if (code === 'user_cancelled' || code === 'cancelled' || code === 'ERR_REQUEST_CANCELLED') return;
      if (ce?.errors?.[0]?.code) trackSignup({ problem: ce.errors[0].code });
      setError(clerkMsg(e));
    } finally {
      setOauthBusy(null);
    }
  };

  const check = useUsernameCheck(username, { first: firstName, last: lastName });
  const askTerms = pendingEmailRef.current === null;

  const markStrategy = () => {
    if (pendingEmailRef.current !== null) markLastAuthStrategy('password', pendingEmailRef.current);
    else markLastAuthStrategy(pendingOAuthProviderRef.current ?? 'google');
  };

  const handleUsername = async () => {
    if (check.state !== 'available' || (askTerms && !agreedToTerms) || busy) return;
    const uname = check.name;
    setError('');
    setBusy(true);
    // Apple/Google-supplied names are pre-filled and submitted as they are.
    const nameFields = { firstName: firstName.trim() || undefined, lastName: lastName.trim() || undefined };
    try {
      // Prefer the stored OAuth sign-up object; fall back to useSignUp()'s signUp.
      const pendingSU = pendingOAuthSignUpRef.current ?? signUp;
      const sa = pendingSetActiveRef.current ?? setActive;
      if (pendingSU && pendingSU.status === 'missing_requirements') {
        // OAuth sign-up paused on required fields — no session exists yet,
        // so user.update() is unavailable; finish the sign-up instead.
        const result = await pendingSU.update({ username: uname, ...nameFields });
        if (result.status !== 'complete') {
          setError('Could not finish sign-up. Please try again.');
          return;
        }
        markStrategy();
        // A new account: onboarding next (lib/onboarding.ts).
        markOnboardingPending();
        await sa!({ session: result.createdSessionId });
      } else if (user) {
        markStrategy();
        await user.update({ username: uname, ...nameFields });
      } else {
        setError('Account not ready yet. Please try again.');
        return;
      }
      enterApp(router);
    } catch (e) {
      const code = clerkCode(e);
      if (code) trackSignup({ problem: code });
      // Taken since the check: show Taken with fresh suggestions.
      if (isUsernameTaken(e)) check.retry();
      else setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  // A sign-up left on One last thing (here or on Create account) comes back
  // to it: Clerk keeps it on this device until it expires.
  const resumeChecked = useRef(false);
  useEffect(() => {
    if (!signUpLoaded || !signUp || resumeChecked.current) return;
    resumeChecked.current = true;
    if (pendingSignUpDismissed() || signUp.status !== 'missing_requirements') return;
    if (!signUp.missingFields.includes('username')) return;
    const viaEmail = signUp.verifications.emailAddress.status === 'verified' && !!signUp.emailAddress;
    const external = signUp.verifications.externalAccount;
    const viaOAuth = external.status === 'verified';
    if (!viaEmail && !viaOAuth) return;
    pendingOAuthSignUpRef.current = signUp;
    pendingSetActiveRef.current = setActive as any;
    if (viaOAuth) {
      pendingEmailRef.current = null;
      pendingOAuthProviderRef.current = external.strategy === 'oauth_apple' ? 'apple' : 'google';
    } else {
      pendingEmailRef.current = signUp.emailAddress;
    }
    setFirstName(signUp.firstName ?? '');
    setLastName(signUp.lastName ?? '');
    setMode('username');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signUpLoaded, signUp?.id]);

  // Create account's Apple and Google buttons come here to run the same flow.
  const oauthStarted = useRef(false);
  useEffect(() => {
    if ((oauth === 'apple' || oauth === 'google') && !oauthStarted.current) {
      oauthStarted.current = true;
      handleOAuth(oauth);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oauth]);

  if (mode === 'username') {
    return (
      <OneLastThing
        firstName={firstName} lastName={lastName} onFirstName={setFirstName} onLastName={setLastName}
        username={username} onUsername={setUsername} check={check}
        terms={askTerms ? { checked: agreedToTerms, onToggle: () => setAgreedToTerms(v => !v) } : undefined}
        error={error} busy={busy} onSubmit={handleUsername}
        // Leaving keeps the sign-up: the next sign-in comes back here.
        onBack={() => { dismissPendingSignUp(); setMode('landing'); setError(''); }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Hero />
      <View style={styles.column}>
        {welcome === null ? null : lastAccount ? (
          <>
            <Text accessibilityRole="header" style={styles.title}>Welcome back</Text>
            {/* The account does what the button under it does (Dan, Dec 26). */}
            <TouchableOpacity
              style={styles.accountCard}
              onPress={handleContinueLastAccount}
              disabled={oauthBusy !== null}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${lastAccountLabel}, ${lastAccountSub}`}
              accessibilityHint={lastAccountBtnLabel}
            >
              <Avatar url={lastAccount.avatarUrl} name={lastAccount.name} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.accountName} numberOfLines={1}>{lastAccountLabel}</Text>
                <Text style={styles.accountSub}>{lastAccountSub}</Text>
              </View>
            </TouchableOpacity>
            {lastAccount.strategy === 'password' ? (
              <AuthButton label="Continue" onPress={handleContinueLastAccount} />
            ) : (
              <OAuthButton
                provider={lastAccount.strategy}
                onPress={handleContinueLastAccount}
                busy={oauthBusy === lastAccount.strategy}
                disabled={oauthBusy !== null}
              />
            )}
            {error ? <ErrorBox msg={error} /> : null}
            <TouchableOpacity
              onPress={handleNotYou}
              style={styles.createRow}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel="Not you? Sign in"
            >
              <Text style={styles.createLine}>
                Not you?{' '}
                <Text style={{ color: T.primary, fontWeight: '700' }}>Sign in</Text>
              </Text>
            </TouchableOpacity>
          </>
        ) : welcome === 'create' ? (
          <>
            <Text accessibilityRole="header" style={styles.title}>Start your quest.</Text>
            <OAuthButton provider="apple" onPress={() => handleOAuth('apple')} busy={oauthBusy === 'apple'} disabled={oauthBusy !== null} />
            <OAuthButton provider="google" onPress={() => handleOAuth('google')} busy={oauthBusy === 'google'} disabled={oauthBusy !== null} />
            {error ? <ErrorBox msg={error} /> : null}
            <OrDivider />
            <AuthButton label="Sign up with email" onPress={() => router.push('/(auth)/sign-up' as never)} />
            <TouchableOpacity
              onPress={() => switchWelcome('signIn')}
              style={styles.createRow}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel="Already have an account? Sign in"
            >
              <Text style={styles.createLine}>
                Already have an account?{' '}
                <Text style={{ color: T.primary, fontWeight: '700' }}>Sign in</Text>
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.title}>Back on the trail.</Text>
            <OAuthButton provider="apple" onPress={() => handleOAuth('apple')} busy={oauthBusy === 'apple'} disabled={oauthBusy !== null} />
            <OAuthButton provider="google" onPress={() => handleOAuth('google')} busy={oauthBusy === 'google'} disabled={oauthBusy !== null} />
            {error ? <ErrorBox msg={error} /> : null}
            <OrDivider />
            <AuthButton label="Sign in with email" onPress={() => router.push('/(auth)/login' as never)} />
            {/* The whole row is the target, not just the bold words (Dan,
                Dec 22). "Create an account", not "Sign up with email": that
                screen offers Apple and Google too. */}
            <TouchableOpacity
              onPress={() => router.push('/(auth)/sign-up' as never)}
              style={styles.createRow}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel="Create an account"
            >
              <Text style={styles.createLine}>
                New to ParkQuest?{' '}
                <Text style={{ color: T.primary, fontWeight: '700' }}>Create an account</Text>
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      {/* Well clear of the buttons, so a tap meant for the row above can't
          open the Terms (Dan, Dec 22); low, just over the home indicator. */}
      <View style={[styles.termsFoot, { paddingBottom: Math.max(insets.bottom - 6, 12) }]}>
        <TermsLine />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  logo: { position: 'absolute', left: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoText: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: '#FFFBF1' },
  heroText: { position: 'absolute', left: 22, right: 22, bottom: 26 },
  heroHeadline: { fontSize: 40, fontWeight: '800', letterSpacing: -1.4, lineHeight: 42, color: '#FFFBF1' },
  heroSub: { fontSize: 16, lineHeight: 22, color: '#FFFBF1', opacity: 0.88, marginTop: 8 },
  column: { paddingTop: 10, paddingHorizontal: 20, gap: 11, width: '100%', maxWidth: 440, alignSelf: 'center' },
  // A little room under the title before the buttons (Dan, Dec 23), on
  // top of the column's own 11pt gap.
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.7, color: C.ink, marginBottom: 7 },
  accountCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 12, borderRadius: 18,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  accountName: { fontSize: 16, fontWeight: '700', color: C.ink },
  accountSub: { fontSize: 13, color: C.inkMute, marginTop: 1 },
  createRow: { alignItems: 'center', paddingVertical: 8 },
  createLine: { textAlign: 'center', fontSize: 15, color: C.inkSoft },
  termsFoot: { marginTop: 40, paddingHorizontal: 20, width: '100%', maxWidth: 440, alignSelf: 'center' },
  terms: { textAlign: 'center', fontSize: 12.5, lineHeight: 18, color: C.inkMute },
});
