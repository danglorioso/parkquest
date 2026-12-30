import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Text } from '@/components/Text';
import { useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSignUp } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import { signUpErrors } from '@parkquest/types';
import {
  AuthButton, AuthField, AuthHeader, clerkCode, clerkMsg, CodeBoxes, ErrorBox, GlassBack, OAuthButton, OrDivider,
  PasswordMeter, TermsCheckbox, useUsernameCheck,
} from '@/components/AuthAtoms';
import { dismissPendingSignUp, isUsernameTaken, OneLastThing } from '@/components/OneLastThing';
import { STATIC as C, useColors } from '@/lib/palette';
import { markLastAuthStrategy } from '@/lib/lastAccount';
import { enterApp } from '@/lib/enterApp';
import { markOnboardingPending } from '@/lib/onboarding';
import { trackSignup } from '@/lib/signupSteps';
import { showToast } from '@/lib/toast';

// Create account (v2.1 redesign): Apple or Google side by side, or with email:
// Email → Password → Verify → One last thing → onboarding. Create account asks
// only for the email, a password with a strength meter and the Terms checkbox
// (with "I'm at least 13"). Create account stays gray until those are in, and
// tapping it then points out what's missing. Verify: six code boxes and Resend. Then One last
// thing: optional names and the username with its live check. Apple and Google
// go through the sign-in screen's flow, which ends on the same step.

type Step = 'create' | 'verify' | 'username';

export default function SignUpScreen() {
  const router = useRouter();
  const T = useColors();
  const insets = useSafeAreaInsets();
  const { signUp, setActive, isLoaded } = useSignUp();

  const [step, setStep] = useState<Step>('create');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const check = useUsernameCheck(username, { first: firstName, last: lastName });

  // For the admin dashboard: which screen people leave on.
  useEffect(() => { trackSignup(step === 'create' ? { step } : { step, method: 'email' }); }, [step]);
  const trackProblem = (e: unknown) => {
    const code = clerkCode(e);
    if (code) trackSignup({ problem: code });
  };

  // What's wrong with the form. The email shows its own once you leave the
  // field; everything shows after a tap on Create account.
  const [tried, setTried] = useState(false);
  const [leftEmail, setLeftEmail] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const wrong = signUpErrors({ email, password, agreed });
  const canCreate = !wrong.email && !wrong.password && !wrong.terms;

  const showWrong = () => {
    setTried(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    AccessibilityInfo.announceForAccessibility([wrong.email, wrong.password, wrong.terms].filter(Boolean).join(' '));
    if (wrong.email) emailRef.current?.focus();
    else if (wrong.password) passwordRef.current?.focus();
    // Only the checkbox is left: put the keyboard away so it can be seen.
    else Keyboard.dismiss();
  };

  const oauth = (provider: 'apple' | 'google') =>
    router.replace({ pathname: '/(auth)/sign-in', params: { oauth: provider } } as never);

  const create = async () => {
    if (!canCreate) { showWrong(); return; }
    if (!isLoaded) return;
    setError('');
    setBusy(true);
    try {
      // The username comes after Verify (One last thing).
      await signUp!.create({ emailAddress: email.trim(), password });
      await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' });
      setStep('verify');
    } catch (e) {
      trackProblem(e);
      const ce = e as { errors?: { code?: string; message?: string; longMessage?: string }[] };
      const first = ce?.errors?.[0];
      setError(first?.code === 'form_identifier_exists'
        ? 'That email already has an account. Sign in instead.'
        : clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (sessionId: string | null | undefined) => {
    markLastAuthStrategy('password', email.trim());
    // Pending before the session goes live, so AuthSync sends it there too.
    markOnboardingPending();
    if (sessionId) await setActive!({ session: sessionId });
    enterApp(router);
  };

  const verify = async (value = code) => {
    if (!isLoaded || value.length < 6 || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await signUp!.attemptEmailAddressVerification({ code: value });
      // Still needs the username: One last thing.
      if (result.status === 'missing_requirements') { setStep('username'); return; }
      if (result.status === 'complete') await finish(result.createdSessionId);
      else setError('Verification incomplete. Please try again.');
    } catch (e) {
      const ce = e as { errors?: { code?: string }[] };
      if (ce?.errors?.[0]?.code === 'verification_already_verified' && signUp?.status === 'complete') {
        await finish(signUp.createdSessionId);
      } else if (ce?.errors?.[0]?.code === 'verification_already_verified' && signUp?.status === 'missing_requirements') {
        setStep('username');
      } else {
        trackProblem(e);
        setError(clerkMsg(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const enter = async () => {
    if (!isLoaded || check.state !== 'available' || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await signUp!.update({
        username: check.name,
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
      });
      if (result.status === 'complete') await finish(result.createdSessionId);
      else setError('Could not finish creating your account. Please try again.');
    } catch (e) {
      trackProblem(e);
      // Taken since the check: show Taken with fresh suggestions.
      if (isUsernameTaken(e)) check.retry();
      else setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' });
      showToast('New code sent');
    } catch (e) {
      setError(clerkMsg(e));
    }
  };

  if (step === 'username') {
    return (
      <OneLastThing
        firstName={firstName} lastName={lastName} onFirstName={setFirstName} onLastName={setLastName}
        username={username} onUsername={setUsername} check={check}
        error={error} busy={busy} onSubmit={enter}
        // Leaving keeps the verified email: the next sign-in comes back here.
        onBack={() => {
          dismissPendingSignUp();
          if (router.canGoBack()) router.back(); else router.replace('/(auth)/sign-in' as never);
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.screen}>
      <ScrollView
        contentContainerStyle={[st.form, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <GlassBack onPress={step === 'verify' ? () => { setStep('create'); setCode(''); setError(''); } : () => router.back()} />

        {step === 'create' ? <>
          <AuthHeader title="Create your account" sub="Free forever. No ads, and we never sell your data." />
          <View style={st.row}>
            <OAuthButton provider="apple" compact onPress={() => oauth('apple')} />
            <OAuthButton provider="google" compact onPress={() => oauth('google')} />
          </View>
          <OrDivider label="or with email" />
          <AuthField label="Email" value={email} onChange={setEmail} keyboard="email-address" textContentType="emailAddress"
            inputRef={emailRef} onBlur={() => setLeftEmail(email.trim() !== '')} error={tried || leftEmail ? wrong.email : null} />
          <AuthField label="Password" value={password} onChange={setPassword} secure textContentType="newPassword"
            inputRef={passwordRef} error={tried ? wrong.password : null} />
          <PasswordMeter password={password} />
          {!tried && password.length > 0 && wrong.password && <Text style={st.hint}>At least 8 characters.</Text>}
          <TermsCheckbox checked={agreed} onToggle={() => setAgreed(v => !v)} error={tried ? wrong.terms : null} />
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Create account" onPress={create} loading={busy} notReady={!canCreate} />
          <Text style={st.switchLine}>
            Already have an account?{' '}
            <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => router.replace('/(auth)/login' as never)}>Sign in</Text>
          </Text>
        </> : <>
          <AuthHeader title="Check your email" sub={`We sent a 6-digit code to ${email.trim()}.`} />
          <CodeBoxes value={code} onChange={setCode} onComplete={v => verify(v)} />
          <Text style={st.hint}>
            Didn&apos;t get it?{' '}
            <Text style={{ color: T.primary, fontWeight: '700' }} onPress={resend}>Resend code</Text>
            {' '}· check your spam folder
          </Text>
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Verify and continue" onPress={() => verify()} loading={busy} disabled={code.length < 6} />
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  form: { paddingHorizontal: 20, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  hint: { fontSize: 13, lineHeight: 18, color: C.inkMute, marginTop: -6 },
  switchLine: { textAlign: 'center', fontSize: 15, color: C.inkSoft },
});
