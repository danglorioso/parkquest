import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/clerk-expo';
import type { EmailAddressResource } from '@clerk/types';
import { Ionicons } from '@expo/vector-icons';
import { AuthButton, clerkMsg, CodeBoxes, ErrorBox } from '@/components/AuthAtoms';
import { SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C } from '@/lib/palette';
import { showToast } from '@/lib/toast';

// Settings › Email (v3 redesign): the current address, then a new one and the
// 6-digit code sent to it. The old address keeps working until the code is in.
// Session 28 adds Clerk's "confirm it's you" step and the heads-up to the old
// address.

export default function EmailSettings() {
  const router = useRouter();
  const { user } = useUser();
  const [step, setStep] = useState<'enter' | 'code'>('enter');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<EmailAddressResource | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const current = user?.primaryEmailAddress;

  // An unconfirmed address left behind (leaving mid-way) would sit on the
  // account: drop it on the way out. Cleared once it's confirmed.
  const unconfirmed = useRef<EmailAddressResource | null>(null);
  unconfirmed.current = pending;
  useEffect(() => () => { unconfirmed.current?.destroy().catch(() => {}); }, []);

  const send = async () => {
    if (!user) return;
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setError('Enter a valid email address.'); return; }
    setError('');
    setBusy(true);
    try {
      const address = await user.createEmailAddress({ email: trimmed });
      await address.prepareVerification({ strategy: 'email_code' });
      setPending(address);
      setCode('');
      setStep('code');
    } catch (e) {
      setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!pending) return;
    try {
      await pending.prepareVerification({ strategy: 'email_code' });
      showToast('Code sent again');
    } catch (e) {
      setError(clerkMsg(e));
    }
  };

  const verify = async (value = code) => {
    if (!pending || !user || value.length < 6 || busy) return;
    setError('');
    setBusy(true);
    try {
      const verified = await pending.attemptVerification({ code: value });
      await user.update({ primaryEmailAddressId: verified.id });
      // The old address (and any stale unconfirmed ones) go once the new one is primary.
      await Promise.all(user.emailAddresses.filter(e => e.id !== verified.id).map(e => e.destroy().catch(() => {})));
      unconfirmed.current = null;
      setPending(null);
      await user.reload();
      showToast('Email updated');
      router.back();
    } catch (e) {
      setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content} keyboardShouldPersistTaps="handled">
        <SettingsTop title="Email" back="Settings" />
        <View style={settingsStyles.body}>
          <View style={styles.current}>
            <View style={styles.tile}><Ionicons name="mail-outline" size={17} color={C.inkSoft} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.currentLabel}>Current email</Text>
              <Text style={styles.currentEmail} numberOfLines={1}>{current?.emailAddress ?? ''}</Text>
            </View>
            {current?.verification?.status === 'verified' && (
              <View style={styles.verified}>
                <Ionicons name="checkmark" size={13} color={C.visited} />
                <Text style={styles.verifiedText}>Verified</Text>
              </View>
            )}
          </View>

          {step === 'enter' ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>New email</Text>
              <TextInput
                value={email}
                onChangeText={v => { setEmail(v); setError(''); }}
                placeholder="name@example.com"
                placeholderTextColor={C.inkMute}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                autoFocus
                onSubmitEditing={send}
                style={styles.input}
              />
              <Text style={styles.note}>
                We&apos;ll send a 6-digit code to the new address. Your current email keeps working until you confirm it.
              </Text>
              {error ? <ErrorBox msg={error} /> : null}
              <View style={{ marginTop: 6 }}>
                <AuthButton label="Send code" onPress={send} loading={busy} disabled={!email.trim()} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={styles.codeLine}>
                Enter the code we sent to <Text style={{ fontWeight: '700', color: C.ink }}>{email.trim().toLowerCase()}</Text>.
              </Text>
              <CodeBoxes value={code} onChange={v => { setCode(v); setError(''); }} onComplete={verify} />
              <View style={styles.codeLinks}>
                <TouchableOpacity onPress={resend} hitSlop={6}><Text style={styles.link}>Resend code</Text></TouchableOpacity>
                <TouchableOpacity
                  onPress={() => { pending?.destroy().catch(() => {}); setPending(null); setStep('enter'); setError(''); }}
                  hitSlop={6}
                >
                  <Text style={styles.link}>Use a different email</Text>
                </TouchableOpacity>
              </View>
              {error ? <ErrorBox msg={error} /> : null}
              <AuthButton label="Confirm" onPress={() => verify()} loading={busy} disabled={code.length < 6} />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  current: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  tile: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  currentLabel: { fontSize: 12.5, color: C.inkMute },
  currentEmail: { fontSize: 15, fontWeight: '700', color: C.ink },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  verifiedText: { fontSize: 12, fontWeight: '700', color: C.visited },
  label: { fontSize: 13, fontWeight: '700', color: C.inkMute, paddingHorizontal: 6 },
  input: {
    height: 50, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: C.ink,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  note: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute },
  codeLine: { fontSize: 15, lineHeight: 21, color: C.inkSoft },
  codeLinks: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  link: { fontSize: 13.5, fontWeight: '700', color: C.inkSoft },
});
