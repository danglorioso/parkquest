import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSession } from '@clerk/clerk-expo';
import type { SessionVerificationLevel, SessionVerificationResource } from '@clerk/types';
import { AuthButton, clerkMsg, CodeBoxes, ErrorBox } from '@/components/AuthAtoms';
import { STATIC as C } from '@/lib/palette';

// "Confirm it's you" (v2.1 redesign): Clerk can ask for a fresh password or
// email code before a sensitive change, such as a new email. Pass
// `onNeedsReverification` to Clerk's useReverification(), and render `prompt`
// where the page's content goes while it's showing.

type Pending = { complete: () => void; cancel: () => void; level: SessionVerificationLevel | undefined };

export function useConfirmIdentity() {
  const [pending, setPending] = useState<Pending | null>(null);
  const onNeedsReverification = (p: Pending) => setPending(p);
  const prompt = pending ? (
    <ConfirmIdentity
      level={pending.level}
      onDone={() => { pending.complete(); setPending(null); }}
      onCancel={() => { pending.cancel(); setPending(null); }}
    />
  ) : null;
  return { onNeedsReverification, prompt };
}

function ConfirmIdentity({ level, onDone, onCancel }: {
  level: SessionVerificationLevel | undefined; onDone: () => void; onCancel: () => void;
}) {
  const { session } = useSession();
  const [verification, setVerification] = useState<SessionVerificationResource | null>(null);
  const [mode, setMode] = useState<'password' | 'code' | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);

  const emailFactor = verification?.supportedFirstFactors?.find(f => f.strategy === 'email_code');
  const hasPassword = !!verification?.supportedFirstFactors?.some(f => f.strategy === 'password');

  const sendCode = async (v = verification) => {
    const f = v?.supportedFirstFactors?.find(x => x.strategy === 'email_code');
    if (!session || !f || f.strategy !== 'email_code') return;
    setError('');
    try {
      await session.prepareFirstFactorVerification({ strategy: 'email_code', emailAddressId: f.emailAddressId });
      setMode('code');
    } catch (e) {
      setError(clerkMsg(e));
    }
  };

  // Starts once: password if the account has one, otherwise a code by email.
  useEffect(() => {
    if (started.current || !session) return;
    started.current = true;
    session.startVerification({ level: level ?? 'first_factor' })
      .then(v => {
        setVerification(v);
        if (v.supportedFirstFactors?.some(f => f.strategy === 'password')) setMode('password');
        else sendCode(v);
      })
      .catch(e => setError(clerkMsg(e)));
  // Once per prompt.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const finish = (v: SessionVerificationResource) => {
    if (v.status === 'complete') { onDone(); return; }
    // The app has no second-factor sign-in, so this shouldn't come up.
    setError('This account needs another step to confirm it\'s you. Try again on parkquest.me.');
  };

  const submit = async (value?: string) => {
    if (!session || busy) return;
    setBusy(true);
    setError('');
    try {
      const v = mode === 'password'
        ? await session.attemptFirstFactorVerification({ strategy: 'password', password })
        : await session.attemptFirstFactorVerification({ strategy: 'email_code', code: value ?? code });
      finish(v);
    } catch (e) {
      setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={st.title}>Confirm it&apos;s you</Text>
      {mode === 'password' && (
        <>
          <Text style={st.body}>Enter your password to continue.</Text>
          <TextInput
            value={password}
            onChangeText={v => { setPassword(v); setError(''); }}
            secureTextEntry
            autoFocus
            placeholder="Password"
            placeholderTextColor={C.inkMute}
            textContentType="password"
            onSubmitEditing={() => submit()}
            style={st.input}
          />
          {emailFactor && (
            <TouchableOpacity accessibilityRole="button" onPress={() => sendCode()} hitSlop={6}>
              <Text style={st.link}>Email me a code instead</Text>
            </TouchableOpacity>
          )}
        </>
      )}
      {mode === 'code' && (
        <>
          <Text style={st.body}>
            We sent a code to{' '}
            <Text style={{ fontWeight: '700', color: C.ink }}>
              {emailFactor && 'safeIdentifier' in emailFactor ? emailFactor.safeIdentifier : 'your email'}
            </Text>.
          </Text>
          <CodeBoxes value={code} onChange={v => { setCode(v); setError(''); }} onComplete={v => submit(v)} />
          {hasPassword && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setMode('password')} hitSlop={6}>
              <Text style={st.link}>Use your password instead</Text>
            </TouchableOpacity>
          )}
        </>
      )}
      {error ? <ErrorBox msg={error} /> : null}
      <AuthButton
        label="Continue"
        onPress={() => submit()}
        loading={busy || mode === null}
        disabled={mode === 'password' ? !password : code.length < 6}
      />
      <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={{ alignItems: 'center', paddingVertical: 6 }} hitSlop={6}>
        <Text style={st.cancel}>Cancel</Text>
      </TouchableOpacity>
    </View>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: C.ink },
  body: { fontSize: 15, lineHeight: 21, color: C.inkSoft },
  input: {
    height: 50, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: C.ink,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  link: { fontSize: 13.5, fontWeight: '700', color: C.inkSoft },
  cancel: { fontSize: 15, fontWeight: '600', color: C.inkMute },
});
