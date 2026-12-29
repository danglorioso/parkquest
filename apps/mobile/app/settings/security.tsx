import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { useAuth, useUser } from '@clerk/clerk-expo';
import type { SessionWithActivitiesResource } from '@clerk/types';
import { Ionicons } from '@expo/vector-icons';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { AppleIcon, clerkMsg, GoogleG } from '@/components/AuthAtoms';
import {
  DANGER, DeleteAccountModal, RowButton, SettingsGroup, SettingsTop, settingsStyles, useSignOut,
} from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { agoText } from '@/lib/dates';
import { showToast } from '@/lib/toast';
import { useLargeText } from '@/lib/responsive';

// Settings › Sign-in & security (v2.1 redesign): ways to sign in (Apple, Google,
// password), where you're signed in, and the account actions. Disconnecting
// your only way in first asks you to set a password, so nobody is locked out.

type Provider = 'apple' | 'google';
const NAME: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

function deviceName(s: SessionWithActivitiesResource) {
  const a = s.latestActivity;
  if (a?.isMobile && a.deviceType) return a.deviceType;
  if (a?.browserName) return `${a.browserName}${a.deviceType ? ` on ${a.deviceType}` : ''}`;
  return a?.deviceType || 'Unknown device';
}

export default function SecuritySettings() {
  const { user } = useUser();
  const { sessionId } = useAuth();
  const T = useColors();
  const signOut = useSignOut();
  // At the accessibility text sizes, details get more lines beside the buttons.
  const lines = useLargeText() ? 3 : 1;

  const [busy, setBusy] = useState<Provider | null>(null);
  const [sessions, setSessions] = useState<SessionWithActivitiesResource[] | null>(null);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Password dialog. `thenDisconnect`: set because that provider was the only
  // way in, so it's disconnected once the password is set.
  const [pwOpen, setPwOpen] = useState(false);
  const [thenDisconnect, setThenDisconnect] = useState<Provider | null>(null);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const hasPassword = user?.passwordEnabled === true;
  const account = (p: Provider) => user?.verifiedExternalAccounts.find(a => a.provider === p) ?? null;
  const ways = [account('apple'), account('google'), hasPassword].filter(Boolean).length;

  const loadSessions = useCallback(() => {
    user?.getSessions()
      .then(list => setSessions(
        [...list].filter(s => s.status === 'active')
          .sort((a, b) => (a.id === sessionId ? -1 : b.id === sessionId ? 1 : +b.lastActiveAt - +a.lastActiveAt)),
      ))
      .catch(() => setSessions([]));
  }, [user, sessionId]);
  useEffect(() => { loadSessions(); }, [loadSessions]);

  const disconnect = async (p: Provider) => {
    const acct = account(p);
    if (!acct) return;
    setBusy(p);
    try {
      await acct.destroy();
      await user?.reload();
      showToast(`${NAME[p]} disconnected`);
    } catch (e) {
      showToast(clerkMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const onDisconnect = (p: Provider) => {
    // The only way in: set a password first.
    if (ways <= 1) {
      setThenDisconnect(p);
      setPwOpen(true);
      return;
    }
    Alert.alert(`Disconnect ${NAME[p]}?`, `Sign in with ${NAME[p]} will stop working for this account.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Disconnect', style: 'destructive', onPress: () => disconnect(p) },
    ]);
  };

  const connect = async (p: Provider) => {
    if (!user) return;
    setBusy(p);
    try {
      const redirectUrl = AuthSession.makeRedirectUri({ path: 'sso-callback' });
      const acct = await user.createExternalAccount({
        strategy: p === 'google' ? 'oauth_google' : 'oauth_apple', redirectUrl,
      });
      const url = acct.verification?.externalVerificationRedirectURL;
      if (!url) {
        await acct.destroy().catch(() => {});
        throw new Error('Could not start sign-in');
      }
      const result = await WebBrowser.openAuthSessionAsync(url.toString(), redirectUrl);
      if (result.type === 'success') {
        await user.reload();
        showToast(`${NAME[p]} connected`);
      } else {
        await acct.destroy().catch(() => {});
      }
    } catch (e) {
      showToast(clerkMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const closePw = () => {
    if (pwBusy) return;
    setPwOpen(false);
    setThenDisconnect(null);
    setCurrentPw(''); setNewPw(''); setConfirmPw(''); setPwError('');
  };

  const savePw = async () => {
    if (!user) return;
    if (hasPassword && !currentPw) { setPwError('Enter your current password.'); return; }
    if (newPw.length < 8) { setPwError('Use at least 8 characters.'); return; }
    if (newPw !== confirmPw) { setPwError('The passwords don\'t match.'); return; }
    setPwError('');
    setPwBusy(true);
    try {
      await user.updatePassword({ newPassword: newPw, ...(hasPassword ? { currentPassword: currentPw } : {}) });
      const p = thenDisconnect;
      setPwBusy(false);
      setPwOpen(false);
      setThenDisconnect(null);
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
      showToast(hasPassword ? 'Password changed' : 'Password set');
      if (p) await disconnect(p);
    } catch (e) {
      setPwError(clerkMsg(e));
      setPwBusy(false);
    }
  };

  const signOutOthers = () => {
    const others = (sessions ?? []).filter(s => s.id !== sessionId);
    Alert.alert('Sign out of other devices?', `You'll stay signed in here. ${others.length === 1 ? 'One other device' : `${others.length} other devices`} will need to sign in again.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out', style: 'destructive',
        onPress: async () => {
          setSigningOutOthers(true);
          try {
            await Promise.all(others.map(s => s.revoke()));
            showToast(others.length === 1 ? 'Signed out of 1 other device' : `Signed out of ${others.length} other devices`);
          } catch (e) {
            showToast(clerkMsg(e), 'error');
          } finally {
            setSigningOutOthers(false);
            loadSessions();
          }
        },
      },
    ]);
  };

  const others = (sessions ?? []).filter(s => s.id !== sessionId).length;

  return (
    <>
      <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
        <SettingsTop title="Sign-in & security" back="Settings" />
        <View style={settingsStyles.body}>
          <SettingsGroup title="Ways to sign in" note="Keep at least one way to sign in.">
            {(['apple', 'google'] as const).map(p => {
              const acct = account(p);
              const last = !!acct && ways <= 1;
              return (
                <View key={p} style={styles.row}>
                  <View style={styles.tile}>
                    {p === 'apple' ? <AppleIcon size={18} /> : <GoogleG size={18} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.nameLine}>
                      <Text style={styles.name}>{NAME[p]}</Text>
                      {acct && <Ionicons name="checkmark-circle" size={15} color={C.visited} />}
                    </View>
                    <Text style={styles.detail} numberOfLines={lines}>
                      {acct ? (acct.emailAddress || 'Connected') : 'Not connected'}
                    </Text>
                  </View>
                  <RowButton
                    label={acct ? 'Disconnect' : 'Connect'}
                    tone={acct ? (last ? 'muted' : 'danger') : 'plain'}
                    busy={busy === p}
                    onPress={() => (acct ? onDisconnect(p) : connect(p))}
                  />
                </View>
              );
            })}
            <View style={styles.row}>
              <View style={styles.tile}><Ionicons name="lock-closed-outline" size={17} color={C.inkSoft} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name}>Password</Text>
                <Text style={styles.detail}>{hasPassword ? 'Set. Use it with your email or username.' : 'Not set. Add one to sign in with email.'}</Text>
              </View>
              <RowButton label={hasPassword ? 'Change' : 'Set password'} onPress={() => { setThenDisconnect(null); setPwOpen(true); }} />
            </View>
          </SettingsGroup>

          <SettingsGroup title="Where you're signed in">
            {sessions === null ? (
              <View style={styles.row}><ActivityIndicator color={C.inkMute} /></View>
            ) : sessions.map(s => {
              const current = s.id === sessionId;
              const place = [s.latestActivity?.city, s.latestActivity?.country].filter(Boolean).join(', ');
              return (
                <View key={s.id} style={styles.row}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.nameLine}>
                      <Text style={styles.name} numberOfLines={lines}>{deviceName(s)}</Text>
                      {current && <Text style={[styles.here, { color: T.primary }]}>This device</Text>}
                    </View>
                    <Text style={styles.detail} numberOfLines={lines}>{place || 'Location unknown'}</Text>
                  </View>
                  <Text style={styles.when}>{current ? 'Now' : agoText(s.lastActiveAt.toISOString())}</Text>
                </View>
              );
            })}
            {others > 0 && (
              <TouchableOpacity accessibilityRole="button" onPress={signOutOthers} disabled={signingOutOthers} style={styles.row} activeOpacity={0.6}>
                {signingOutOthers
                  ? <ActivityIndicator color={DANGER} />
                  : <Text style={styles.dangerText}>Sign out of other devices</Text>}
              </TouchableOpacity>
            )}
          </SettingsGroup>

          <SettingsGroup
            title="Account"
            note="Deleting removes your passport, visits, photos and posts. You'll confirm by typing DELETE."
          >
            <TouchableOpacity accessibilityRole="button" onPress={signOut} style={styles.row} activeOpacity={0.6}>
              <Text style={styles.name}>Sign out</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => setDeleting(true)} style={styles.row} activeOpacity={0.6}>
              <Text style={styles.dangerText}>Delete account…</Text>
            </TouchableOpacity>
          </SettingsGroup>
        </View>
      </ScrollView>

      <DeleteAccountModal visible={deleting} onClose={() => setDeleting(false)} />

      <Modal visible={pwOpen} transparent animationType="fade" onRequestClose={closePw}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Pressable style={styles.scrim} onPress={closePw} accessible={false} onAccessibilityEscape={closePw}>
            {/* Capped to the room above the keyboard: the words scroll, the
                boxes and buttons stay in view (a small iPhone or a landscape
                iPad had cut off the top and the Change button). */}
            <Pressable onPress={() => {}} style={[styles.dialog, { maxHeight: '100%' }]} accessible={false}>
              <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} bounces={false}>
                <Text style={styles.dialogTitle} accessibilityRole="header">{hasPassword ? 'Change your password' : 'Set a password'}</Text>
                <Text style={styles.dialogBody}>
                  {thenDisconnect
                    ? `${NAME[thenDisconnect]} is your only way to sign in right now. Set a password first, so disconnecting it doesn't lock you out.`
                    : hasPassword
                      ? 'Enter your current password, then a new one.'
                      : 'Add a password to sign in with your email or username.'}
                </Text>
              </ScrollView>
              {hasPassword && (
                <TextInput
                  value={currentPw} onChangeText={v => { setCurrentPw(v); setPwError(''); }} secureTextEntry
                  placeholder="Current password" placeholderTextColor={C.inkMute} style={styles.input}
                  textContentType="password"
                />
              )}
              <TextInput
                value={newPw} onChangeText={v => { setNewPw(v); setPwError(''); }} secureTextEntry
                placeholder="New password (8+ characters)" placeholderTextColor={C.inkMute} style={styles.input}
                textContentType="newPassword"
              />
              <TextInput
                value={confirmPw} onChangeText={v => { setConfirmPw(v); setPwError(''); }} secureTextEntry
                placeholder="New password again" placeholderTextColor={C.inkMute} style={styles.input}
                textContentType="newPassword"
              />
              {pwError ? <Text style={styles.error}>{pwError}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <TouchableOpacity accessibilityRole="button" onPress={closePw} disabled={pwBusy} style={styles.cancel}>
                  <Text style={styles.cancelText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  onPress={savePw}
                  disabled={pwBusy || !newPw || !confirmPw || (hasPassword && !currentPw)}
                  style={[styles.ok, { backgroundColor: T.primary }, (pwBusy || !newPw || !confirmPw || (hasPassword && !currentPw)) && { opacity: 0.5 }]}
                >
                  {pwBusy ? <ActivityIndicator color="#FFFBF1" size="small" /> : <Text style={styles.okText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{hasPassword ? 'Change' : 'Set password'}</Text>}
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 54 },
  tile: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink, flexShrink: 1 },
  detail: { fontSize: 12.5, color: C.inkMute, marginTop: 1 },
  here: { fontSize: 12, fontWeight: '700' },
  when: { fontSize: 13, color: C.inkMute },
  dangerText: { fontSize: 15, fontWeight: '700', color: DANGER },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: C.surface, borderRadius: 20, padding: 22, gap: 12 },
  dialogTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  dialogBody: { fontSize: 14, lineHeight: 20, color: C.inkSoft },
  input: {
    height: 48, borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline, paddingHorizontal: 14,
    fontSize: 16, color: C.ink, backgroundColor: C.bg,
  },
  error: { fontSize: 13, color: DANGER },
  cancel: { flex: 1, minHeight: 46, paddingVertical: 6, borderRadius: 23, borderWidth: 1, borderColor: C.hairline, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 15, fontWeight: '700', color: C.inkSoft },
  ok: { flex: 1, minHeight: 46, paddingVertical: 6, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  okText: { fontSize: 15, fontWeight: '800', color: '#FFFBF1' },
});
