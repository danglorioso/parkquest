import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSignUp } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import {
  AuthButton, AuthField, AuthHeader, clerkMsg, CodeBoxes, ErrorBox, GlassBack, OAuthButton, OrDivider,
  PasswordMeter, TermsCheckbox, UsernameStatus, useUsernameCheck,
} from '@/components/AuthAtoms';
import { STATIC as C, useColors } from '@/lib/palette';
import { markLastAuthStrategy } from '@/lib/lastAccount';
import { markOnboardingPending } from '@/lib/onboarding';
import { showToast } from '@/lib/toast';

// Create account (v3 redesign): Apple or Google side by side, or with email:
// first and last name (optional), a username with a live "Available" check,
// email, and a password with a strength meter. The Terms checkbox (with "I'm
// at least 13") must be ticked. Then Verify: six code boxes and Resend.
// Apple and Google go through the sign-in screen's flow, which also asks for
// a username when the account is new.

type Step = 'create' | 'verify';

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
  const unameState = useUsernameCheck(username);

  const canCreate = agreed && unameState !== 'taken' && unameState !== 'invalid'
    && username.length >= 3 && /\S+@\S+\.\S+/.test(email.trim()) && password.length >= 8;

  const oauth = (provider: 'apple' | 'google') =>
    router.replace({ pathname: '/(auth)/sign-in', params: { oauth: provider } } as never);

  const create = async () => {
    if (!isLoaded || !canCreate) return;
    setError('');
    setBusy(true);
    try {
      await signUp!.create({
        emailAddress: email.trim(),
        password,
        username: username.toLowerCase(),
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
      });
      await signUp!.prepareEmailAddressVerification({ strategy: 'email_code' });
      setStep('verify');
    } catch (e) {
      const ce = e as { errors?: { code?: string; message?: string; longMessage?: string }[] };
      const first = ce?.errors?.[0];
      setError(first?.code === 'form_identifier_exists'
        ? 'That email or username already has an account. Sign in instead.'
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
    router.replace('/onboarding' as never);
  };

  const verify = async (value = code) => {
    if (!isLoaded || value.length < 6 || busy) return;
    setError('');
    setBusy(true);
    try {
      let result = await signUp!.attemptEmailAddressVerification({ code: value });
      if (result.status === 'missing_requirements') {
        result = await signUp!.update({ username: username.toLowerCase() });
      }
      if (result.status === 'complete') await finish(result.createdSessionId);
      else setError('Verification incomplete. Please try again.');
    } catch (e) {
      const ce = e as { errors?: { code?: string }[] };
      if (ce?.errors?.[0]?.code === 'verification_already_verified' && signUp?.status === 'complete') {
        await finish(signUp.createdSessionId);
      } else {
        setError(clerkMsg(e));
      }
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
          <View style={st.row}>
            <View style={{ flex: 1 }}>
              <AuthField label="First name" value={firstName} onChange={setFirstName} autoCapitalize="words" textContentType="givenName" />
            </View>
            <View style={{ flex: 1 }}>
              <AuthField label="Last name" value={lastName} onChange={setLastName} autoCapitalize="words" textContentType="familyName" />
            </View>
          </View>
          <AuthField
            label="Username" prefix="@" value={username}
            onChange={v => setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            trailing={<UsernameStatus state={unameState} />}
            textContentType="username"
          />
          {unameState === 'invalid' && <Text style={st.hint}>At least 3 characters: lowercase letters, numbers and underscores.</Text>}
          <AuthField label="Email" value={email} onChange={setEmail} keyboard="email-address" textContentType="emailAddress" />
          <AuthField label="Password" value={password} onChange={setPassword} secure textContentType="newPassword" />
          <PasswordMeter password={password} />
          {password.length > 0 && password.length < 8 && <Text style={st.hint}>At least 8 characters.</Text>}
          <TermsCheckbox checked={agreed} onToggle={() => setAgreed(v => !v)} />
          {error ? <ErrorBox msg={error} /> : null}
          <AuthButton label="Create account" onPress={create} loading={busy} disabled={!canCreate} />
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
