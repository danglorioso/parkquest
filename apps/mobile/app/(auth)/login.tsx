import {
  KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, TextInput, TouchableOpacity, View,
} from 'react-native';
import { Text } from '@/components/Text';
import { useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSignIn } from '@clerk/clerk-expo';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AuthButton, AuthField, AuthHeader, clerkMsg, CodeBoxes, ErrorBox, GlassBack, PasswordMeter,
} from '@/components/AuthAtoms';
import { STATIC as C, useColors } from '@/lib/palette';
import { markLastAuthStrategy } from '@/lib/lastAccount';

type Step = 'form' | 'mfa' | 'forgot_email' | 'forgot_verify';

// ── Screen ────────────────────────────────────────────────────────────────────

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const T = useColors();
  const { signIn, setActive, isLoaded } = useSignIn();
  const { email: prefillEmail } = useLocalSearchParams<{ email?: string }>();

  const [step,      setStep]      = useState<Step>('form');
  const [email,     setEmail]     = useState(prefillEmail ?? '');
  const [password,  setPassword]  = useState('');
  const [mfaCode,   setMfaCode]   = useState('');
  const [fgEmail,   setFgEmail]   = useState('');
  const [fgCode,    setFgCode]    = useState('');
  const [fgPw,      setFgPw]      = useState('');
  const [busy,      setBusy]      = useState(false);
  const [error,     setError]     = useState('');

  const mounted = useRef(true);
  const fgPwRef = useRef<TextInput>(null);
  useEffect(() => () => { mounted.current = false; }, []);

  // Steps back within this screen (mfa/forgot_verify/forgot_email all lead
  // back toward 'form') rather than popping the whole screen — the header's
  // own back button is replaced below to actually do this, instead of the
  // previous approach of hiding it (headerLeft: () => null, which wasn't
  // reliably suppressing the native arrow) and placing a second, redundant
  // back button inline under the primary action button on every step.
  const stepBack = () => {
    setError('');
    if (step === 'mfa') { setStep('form'); setMfaCode(''); }
    else if (step === 'forgot_email') { setStep('form'); }
    else if (step === 'forgot_verify') { setStep('forgot_email'); setFgCode(''); }
  };


  const handleSignIn = async () => {
    if (!isLoaded) return;
    setError('');
    setBusy(true);
    try {
      const result = await signIn!.create({ identifier: email, password });
      if (!mounted.current) return;
      if (result.status === 'complete') {
        markLastAuthStrategy('password', email);
        await setActive!({ session: result.createdSessionId });
        router.replace('/(tabs)/parks' as never);
      } else if (result.status === 'needs_second_factor') {
        const supported = result.supportedSecondFactors ?? [];
        const emailF = supported.find((f: any) => f.strategy === 'email_code') as any;
        const phoneF = supported.find((f: any) => f.strategy === 'phone_code') as any;
        if (emailF) {
          await signIn!.prepareSecondFactor({ strategy: 'email_code', emailAddressId: emailF.emailAddressId });
        } else if (phoneF) {
          await signIn!.prepareSecondFactor({ strategy: 'phone_code', phoneNumberId: phoneF.phoneNumberId });
        }
        if (!mounted.current) return;
        setStep('mfa');
      }
    } catch (e) { if (mounted.current) setError(clerkMsg(e)); }
    finally { if (mounted.current) setBusy(false); }
  };

  // Also runs on the sixth digit (typed, pasted or filled from Mail).
  const handleMfa = async (code = mfaCode) => {
    if (!isLoaded || code.length < 6 || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await signIn!.attemptSecondFactor({ strategy: 'email_code', code });
      if (!mounted.current) return;
      if (result.status === 'complete') {
        markLastAuthStrategy('password', email);
        await setActive!({ session: result.createdSessionId });
        router.replace('/(tabs)/parks' as never);
      }
    } catch (e) { if (mounted.current) setError(clerkMsg(e)); }
    finally { if (mounted.current) setBusy(false); }
  };

  const handleForgotSend = async () => {
    if (!isLoaded) return;
    setError('');
    setBusy(true);
    try {
      await signIn!.create({ strategy: 'reset_password_email_code', identifier: fgEmail });
      setStep('forgot_verify');
    } catch (e) { setError(clerkMsg(e)); }
    finally { setBusy(false); }
  };

  const handleForgotReset = async () => {
    if (!isLoaded) return;
    setError('');
    setBusy(true);
    try {
      const result = await signIn!.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code: fgCode, password: fgPw,
      });
      if (result.status === 'complete') {
        markLastAuthStrategy('password', fgEmail);
        await setActive!({ session: result.createdSessionId });
        router.replace('/(tabs)/parks' as never);
      }
    } catch (e) { setError(clerkMsg(e)); }
    finally { setBusy(false); }
  };

  // v2.1 redesign copy.
  const title =
    step === 'mfa'           ? 'Check your email' :
    step === 'forgot_email'  ? 'Reset your password' :
    step === 'forgot_verify' ? 'Check your email' :
                               'Sign in';
  const sub =
    step === 'mfa'           ? 'Enter the code we sent to your email.' :
    step === 'forgot_email'  ? "We'll email you a code to reset it." :
    step === 'forgot_verify' ? `Enter the code we sent to ${fgEmail}, then choose a new password.` :
                               'Use your email or username.';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.screen}>
      <ScrollView
        contentContainerStyle={[st.form, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Steps back within this screen first (code, reset), then leaves it. */}
        <GlassBack onPress={step === 'form' ? () => router.back() : stepBack} />
        <AuthHeader title={title} sub={sub} />

        {step === 'form' && <>
          <AuthField
            label="Email or username" value={email} onChange={setEmail}
            keyboard="email-address" autoFocus={!prefillEmail} textContentType="username"
          />
          <AuthField
            label="Password" value={password} onChange={setPassword} secure
            autoFocus={!!prefillEmail} textContentType="password" onSubmit={handleSignIn}
          />
          <TouchableOpacity accessibilityRole="button"
            onPress={() => { setFgEmail(email); setStep('forgot_email'); setError(''); }}
            style={{ alignSelf: 'flex-start' }}
            hitSlop={6}
          >
            <Text style={[st.link, { color: T.primary }]}>Forgot password?</Text>
          </TouchableOpacity>
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Sign in" onPress={handleSignIn} loading={busy} disabled={!email || !password} />
          <Text style={st.switchLine}>
            Don&apos;t have an account?{' '}
            <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => router.replace('/(auth)/sign-up' as never)}>Create one</Text>
          </Text>
        </>}

        {step === 'mfa' && <>
          <CodeBoxes value={mfaCode} onChange={setMfaCode} onComplete={v => handleMfa(v)} />
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Verify" onPress={() => handleMfa()} loading={busy} disabled={mfaCode.length < 6} />
        </>}

        {step === 'forgot_email' && <>
          <AuthField label="Email" value={fgEmail} onChange={setFgEmail} keyboard="email-address" autoFocus textContentType="username" />
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Send reset code" onPress={handleForgotSend} loading={busy} disabled={!fgEmail} />
        </>}

        {step === 'forgot_verify' && <>
          {/* The new password is on the same screen, so the sixth digit moves there instead of submitting. */}
          <CodeBoxes value={fgCode} onChange={setFgCode} onComplete={() => fgPwRef.current?.focus()} />
          <AuthField label="New password" value={fgPw} onChange={setFgPw} secure textContentType="newPassword" inputRef={fgPwRef} />
          <PasswordMeter password={fgPw} />
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Reset password" onPress={handleForgotReset} loading={busy} disabled={fgCode.length < 6 || !fgPw} />
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  form: { paddingHorizontal: 20, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' },
  link: { fontSize: 14, fontWeight: '700' },
  switchLine: { textAlign: 'center', fontSize: 15, color: C.inkSoft },
});
