import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { useReverification, useUser } from '@clerk/clerk-expo';
import type { EmailAddressResource } from '@clerk/types';
import { Ionicons } from '@expo/vector-icons';
import { AuthButton, clerkMsg, CodeBoxes, ErrorBox } from '@/components/AuthAtoms';
import { useConfirmIdentity } from '@/components/ConfirmIdentity';
import { SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C } from '@/lib/palette';
import { showToast } from '@/lib/toast';

// Settings › Email (v2.1 redesign), three steps:
// 1. The current address and a new one. Send code waits for a valid address.
// 2. The 6-digit code sent to the new address, Resend after a minute, or Use
//    a different email. The old address keeps working until it's confirmed.
// 3. Email updated. Clerk emails the old address that it changed (Dan
//    checked, Dec 4), so the heads-up needs nothing from us.
// Clerk may first ask you to confirm it's you (password or a code to your
// current email): useConfirmIdentity shows that step in place.

const RESEND_SECONDS = 60;
const VALID = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Clerk errors for a cancelled "confirm it's you" need no message. */
const cancelled = (e: unknown) => (e as { code?: string })?.code === 'reverification_cancelled';

export default function EmailSettings() {
  const router = useRouter();
  const { user } = useUser();
  const [step, setStep] = useState<'enter' | 'code' | 'done'>('enter');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<EmailAddressResource | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const { onNeedsReverification, prompt } = useConfirmIdentity();

  const current = user?.primaryEmailAddress;
  const newEmail = email.trim().toLowerCase();

  // The two changes Clerk may guard with "confirm it's you".
  const addAddress = useReverification((address: string) => user!.createEmailAddress({ email: address }), { onNeedsReverification });
  const makePrimary = useReverification((id: string) => user!.update({ primaryEmailAddressId: id }), { onNeedsReverification });

  // An unconfirmed address left behind (leaving mid-way) would sit on the
  // account: drop it on the way out. Cleared once it's confirmed.
  const unconfirmed = useRef<EmailAddressResource | null>(null);
  unconfirmed.current = pending;
  useEffect(() => () => { unconfirmed.current?.destroy().catch(() => {}); }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const send = async () => {
    if (!user || !VALID.test(newEmail) || busy) return;
    if (newEmail === current?.emailAddress.toLowerCase()) { setError('That\'s already your email.'); return; }
    setError('');
    setBusy(true);
    try {
      const address = await addAddress(newEmail);
      await address.prepareVerification({ strategy: 'email_code' });
      setPending(address);
      setCode('');
      setResendIn(RESEND_SECONDS);
      setStep('code');
    } catch (e) {
      if (!cancelled(e)) setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!pending || resendIn > 0) return;
    try {
      await pending.prepareVerification({ strategy: 'email_code' });
      setResendIn(RESEND_SECONDS);
      showToast('Code sent again');
    } catch (e) {
      setError(clerkMsg(e));
    }
  };

  const differentEmail = () => {
    pending?.destroy().catch(() => {});
    setPending(null);
    setStep('enter');
    setError('');
  };

  const confirm = async (value = code) => {
    if (!pending || !user || value.length < 6 || busy) return;
    setError('');
    setBusy(true);
    try {
      const verified = await pending.attemptVerification({ code: value });
      await makePrimary(verified.id);
      unconfirmed.current = null;
      setPending(null);
      // The old address (and any stale unconfirmed ones) go once the new one is primary.
      await Promise.all(user.emailAddresses.filter(e => e.id !== verified.id).map(e => e.destroy().catch(() => {})));
      await user.reload();
      setStep('done');
    } catch (e) {
      if (!cancelled(e)) setError(clerkMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const mmss = `${Math.floor(resendIn / 60)}:${String(resendIn % 60).padStart(2, '0')}`;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content} keyboardShouldPersistTaps="handled">
        <SettingsTop title="Email" back="Settings" />
        <View style={settingsStyles.body}>
          {prompt ?? (step === 'done' ? (
            <View style={styles.done}>
              <View style={styles.doneIcon}><Ionicons name="checkmark" size={30} color="#FFFFFF" /></View>
              <Text style={styles.doneTitle}>Email updated</Text>
              <Text style={styles.doneBody}>
                Sign-in codes and notices now go to <Text style={{ fontWeight: '700', color: C.ink }}>{newEmail}</Text>.
                {' '}We sent a heads-up to your old address in case this wasn&apos;t you.
              </Text>
              <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
                <AuthButton label="Done" onPress={() => router.back()} />
              </View>
            </View>
          ) : (
            <>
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
                    <AuthButton label="Send code" onPress={send} loading={busy} disabled={!VALID.test(newEmail)} />
                  </View>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  <Text style={styles.codeLine}>
                    Enter the code we sent to <Text style={{ fontWeight: '700', color: C.ink }}>{newEmail}</Text>.
                  </Text>
                  <CodeBoxes value={code} onChange={v => { setCode(v); setError(''); }} onComplete={confirm} />
                  <View style={styles.codeLinks}>
                    <TouchableOpacity accessibilityRole="button" onPress={differentEmail} hitSlop={6}>
                      <Text style={styles.link}>Use a different email</Text>
                    </TouchableOpacity>
                    {resendIn > 0
                      ? <Text style={styles.wait}>Resend in {mmss}</Text>
                      : (
                        <TouchableOpacity accessibilityRole="button" onPress={resend} hitSlop={6}>
                          <Text style={styles.link}>Resend code</Text>
                        </TouchableOpacity>
                      )}
                  </View>
                  {error ? <ErrorBox msg={error} /> : null}
                  <AuthButton label="Confirm new email" onPress={() => confirm()} loading={busy} disabled={code.length < 6} />
                </View>
              )}
            </>
          ))}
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
  wait: { fontSize: 13.5, color: C.inkMute },
  done: { alignItems: 'center', gap: 10, paddingTop: 30 },
  doneIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.visited, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: C.ink },
  doneBody: { fontSize: 15, lineHeight: 21, color: C.inkSoft, textAlign: 'center', paddingHorizontal: 12 },
});
