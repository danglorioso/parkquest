import { Children, isValidElement, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { useLargeText } from '@/lib/responsive';
import { useNavigation, useRouter } from 'expo-router';
import { useAuth, useClerk, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { GlassButton } from '@/components/GlassButton';
import { LineIcon } from '@/components/LineIcon';
import { STATIC as C, useColors } from '@/lib/palette';
import { clearLastAccount } from '@/lib/lastAccount';
import { flushDrafts, pauseDraftSync } from '@/lib/drafts';
import { clearOutbox, getOutbox, pauseOutbox } from '@/lib/outbox';
import { PARK_TYPES } from '@/lib/parkTypes';
import type { MapShow } from '@parkquest/types';

// Shared pieces for the Settings sheet (v2.1 redesign): the top of each page,
// grouped lists with a title above and a note below, rows with a tinted icon
// tile, switches, and the account actions (Sign out, Delete account).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
export const DANGER = '#E5484D';

/** The installed app's version and build, which Xcode Cloud sets. */
export const APP_VERSION = (() => {
  const version = Application.nativeApplicationVersion;
  const build = Application.nativeBuildVersion;
  if (!version) return null;
  return build ? `${version} (${build})` : version;
})();

/** "Apple and password" / "Apple, Google and password" connected. */
export function signInLine(user: ReturnType<typeof useUser>['user']) {
  if (!user) return '';
  const ways = [
    user.verifiedExternalAccounts.some(a => a.provider === 'apple') && 'Apple',
    user.verifiedExternalAccounts.some(a => a.provider === 'google') && 'Google',
    user.passwordEnabled && 'password',
  ].filter(Boolean) as string[];
  if (ways.length === 0) return 'Email codes';
  const list = ways.length === 1 ? ways[0] : `${ways.slice(0, -1).join(', ')} and ${ways[ways.length - 1]}`;
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} connected`;
}

export const SHOW_OPTIONS: { key: MapShow; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'visited', label: 'Visited' },
  { key: 'bucket_list', label: 'Bucket list' },
  { key: 'to_go', label: 'To go' },
];

/** "Visited · National Parks"; the show part only when it isn't All. */
export function mapDefaultLine(show: MapShow | null, keys: string[] | null) {
  const types = mapViewLine(keys);
  if (!show || show === 'all') return types;
  return `${SHOW_OPTIONS.find(o => o.key === show)?.label} · ${types}`;
}

export function mapViewLine(keys: string[] | null) {
  if (!keys) return '';
  if (keys.length === PARK_TYPES.length) return 'All Park Areas';
  if (keys.length === 1) return PARK_TYPES.find(t => t.key === keys[0])?.label ?? '1 park type';
  if (keys.length === 0) return 'No park types';
  return `${keys.length} park types`;
}

/** Closes the whole Settings sheet from any page in it. */
export function useCloseSettings() {
  const navigation = useNavigation();
  return () => navigation.getParent()?.goBack();
}

export function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <GlassButton onPress={onPress} style={st.close} hitSlop={6} accessibilityLabel="Close">
      <LineIcon name="x" size={20} color={C.ink} />
    </GlassButton>
  );
}

/**
 * The top of a Settings page. The hub: "Settings" and ✕. Other pages: a glass
 * "‹ Settings" pill and ✕ (or `right`, such as Save), with the title below.
 */
export function SettingsTop({ title, back, right, onBack }: {
  title: string; back?: string; right?: React.ReactNode; onBack?: () => void;
}) {
  const router = useRouter();
  const close = useCloseSettings();
  if (!back) {
    return (
      <View style={st.hubTop}>
        <Text style={st.hubTitle} accessibilityRole="header">{title}</Text>
        {right ?? <CloseButton onPress={close} />}
      </View>
    );
  }
  return (
    <View>
      <View style={st.pageTop}>
        <GlassButton onPress={onBack ?? (() => router.back())} style={st.backPill} hitSlop={6} accessibilityLabel={`Back to ${back}`} radius={22}>
          <LineIcon name="chevLeft" size={18} color={C.ink} />
          <Text style={st.backText} numberOfLines={1} maxFontSizeMultiplier={1.35}>{back}</Text>
        </GlassButton>
        <View style={{ flex: 1 }} />
        {right ?? <CloseButton onPress={close} />}
      </View>
      <Text style={st.pageTitle} accessibilityRole="header">{title}</Text>
    </View>
  );
}

/** A titled group of rows on one card, with an optional note below. */
export function SettingsGroup({ title, note, children, right }: {
  title?: string; note?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode;
}) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={st.group}>
      {(title || right) && (
        <View style={st.groupHead}>
          {title ? <Text style={st.groupTitle} accessibilityRole="header">{title}</Text> : <View />}
          {right}
        </View>
      )}
      {rows.length > 0 && (
        <View style={st.card}>
          {rows.map((row, i) => (
            <View key={row.key ?? i} style={i ? st.sep : undefined}>{row}</View>
          ))}
        </View>
      )}
      {note ? <Text style={st.note}>{note}</Text> : null}
    </View>
  );
}

/** A row that opens something: tinted icon tile, label, one-line subtitle, chevron. */
export function SettingsRow({ icon, tint, label, sub, onPress, danger, labelColor, chevron = true }: {
  icon?: React.ComponentProps<typeof Ionicons>['name']; tint?: string; label: string; sub?: string;
  onPress: () => void; danger?: boolean;
  /** Colors the label, as the tint colors the icon (Sign out, in the accent). */
  labelColor?: string;
  chevron?: boolean;
}) {
  // More of the subtitle at the accessibility text sizes.
  const subLines = useLargeText() ? 3 : 1;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.6} style={st.row} accessibilityRole="button">
      {icon && (
        <View style={[st.tile, { backgroundColor: `${tint ?? '#A8A29A'}26` }]}>
          <Ionicons name={icon} size={17} color={tint ?? '#A8A29A'} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.rowLabel, danger && { color: DANGER }, labelColor != null && { color: labelColor }]}>{label}</Text>
        {sub ? <Text style={st.rowSub} numberOfLines={subLines}>{sub}</Text> : null}
      </View>
      {chevron && <Ionicons name="chevron-forward" size={16} color={C.inkMute} />}
    </TouchableOpacity>
  );
}

/** A label, an explanation, and an iOS switch. */
export function SettingsSwitch({ label, sub, value, onChange, disabled }: {
  label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  const T = useColors();
  // One VoiceOver element for the whole row, as in iOS Settings: "Label,
  // switch button, on", with the explanation as its hint.
  return (
    <View
      style={[st.row, disabled && { opacity: 0.5 }]}
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={sub}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      onAccessibilityTap={disabled ? undefined : () => onChange(!value)}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.rowLabelBold}>{label}</Text>
        {sub ? <Text style={st.rowSubWrap}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: T.primary }} />
    </View>
  );
}

/** A small outlined button at the end of a row (Connect, Change, Unblock). */
export function RowButton({ label, onPress, tone = 'plain', busy, disabled }: {
  label: string; onPress: () => void; tone?: 'plain' | 'danger' | 'muted'; busy?: boolean; disabled?: boolean;
}) {
  const fg = tone === 'danger' ? DANGER : tone === 'muted' ? C.inkMute : C.ink;
  const bd = tone === 'danger' ? 'rgba(229,72,77,0.45)' : C.hairline;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      style={[st.rowBtn, { borderColor: bd }, (disabled || busy) && { opacity: 0.6 }]}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : <Text style={[st.rowBtnText, { color: fg }]} numberOfLines={1} maxFontSizeMultiplier={2}>{label}</Text>}
    </TouchableOpacity>
  );
}

/**
 * Sign out, after a confirm. With visits still waiting for signal
 * (lib/outbox.ts), it asks whether to keep them on this phone, to post when
 * this account signs back in, or delete them.
 */
export function useSignOut() {
  const { signOut } = useClerk();
  const router = useRouter();
  const finish = async (dropWaiting: boolean) => {
    if (dropWaiting) await clearOutbox();
    // Unsent drafts reach the server first: signing out deletes this device's copy.
    await flushDrafts();
    await signOut();
    router.replace('/(auth)/sign-in' as never);
  };
  return async () => {
    const waiting = (await getOutbox()).length;
    if (!waiting) {
      Alert.alert('Sign out', 'Are you sure you want to sign out?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => finish(false) },
      ]);
      return;
    }
    const one = waiting === 1;
    Alert.alert(
      'Sign out',
      `${one ? "A visit hasn't" : `${waiting} visits haven't`} posted yet. Keep ${one ? 'it' : 'them'} on this phone to post when you sign back in, or delete ${one ? 'it' : 'them'}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Keep and sign out', onPress: () => finish(false) },
        { text: `Delete ${one ? 'it' : 'them'} and sign out`, style: 'destructive', onPress: () => finish(true) },
      ],
    );
  };
}

/** Delete account: typing DELETE confirms it (same flow as before the v2.1 redesign). */
export function DeleteAccountModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const router = useRouter();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { if (!busy) { setInput(''); onClose(); } };

  const confirm = async () => {
    if (input !== 'DELETE') return;
    setBusy(true);
    // No draft or waiting visit may reach the server once the account is gone.
    const resumeDrafts = pauseDraftSync();
    const resumeOutbox = await pauseOutbox();
    try {
      const tok = await getToken();
      if (!tok) throw new Error('Not authenticated');
      const res = await fetch(`${BASE}/api/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } });
      if (!res.ok) throw new Error('Failed to delete account');
      onClose();
      await clearOutbox();
      await clearLastAccount();
      await signOut();
      router.replace('/(auth)/sign-in' as never);
    } catch {
      resumeDrafts();
      resumeOutbox();
      Alert.alert('Could not delete your account', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      {/* Above the keyboard, and capped to the room left: the words scroll,
          the box and the buttons stay in view (the keyboard had covered the
          buttons on most iPhones). */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Pressable style={st.scrim} onPress={close} accessible={false} onAccessibilityEscape={close}>
        <Pressable onPress={() => {}} style={[st.dialog, { maxHeight: '100%' }]} accessible={false}>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} bounces={false}>
            <Text style={st.dialogTitle} accessibilityRole="header">Delete account</Text>
            <Text style={st.dialogBody}>
              This permanently deletes your passport, visits, photos, posts and badges.{' '}
              <Text style={{ fontWeight: '700', color: C.ink }}>It can&apos;t be undone.</Text>
            </Text>
          </ScrollView>
          <Text style={st.dialogLabel}>Type DELETE to confirm</Text>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="DELETE"
            placeholderTextColor={C.inkMute}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[st.dialogInput, input === 'DELETE' && { borderColor: DANGER }]}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity accessibilityRole="button" onPress={close} disabled={busy} style={st.dialogCancel}>
              <Text style={st.dialogCancelText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button"
              onPress={confirm}
              disabled={input !== 'DELETE' || busy}
              style={[st.dialogDelete, (input !== 'DELETE' || busy) && { opacity: 0.4 }]}
            >
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.dialogDeleteText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>Delete account</Text>}
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const settingsStyles = StyleSheet.create({
  screen: { backgroundColor: C.bg },
  content: { paddingBottom: 40 },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 22 },
});

const st = StyleSheet.create({
  hubTop: {
    paddingTop: 22, paddingHorizontal: 18,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  hubTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  pageTop: { paddingTop: 22, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center' },
  pageTitle: { paddingTop: 12, paddingHorizontal: 18, fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: C.ink },
  close: {
    width: 38, height: 38, borderRadius: 19, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  backPill: {
    height: 44, borderRadius: 22, overflow: 'hidden', paddingLeft: 10, paddingRight: 15,
    flexDirection: 'row', alignItems: 'center', gap: 2,
  },
  backText: { fontSize: 15, fontWeight: '600', color: C.ink },
  group: { gap: 7 },
  groupHead: { paddingHorizontal: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  groupTitle: { fontSize: 13, fontWeight: '700', color: C.inkMute },
  card: {
    borderRadius: 18, backgroundColor: C.surface, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
  },
  sep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  note: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 54 },
  tile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 15, fontWeight: '600', color: C.ink },
  rowLabelBold: { fontSize: 15, fontWeight: '700', color: C.ink },
  rowSub: { fontSize: 12.5, color: C.inkMute, marginTop: 1 },
  rowSubWrap: { fontSize: 12.5, lineHeight: 17, color: C.inkMute, marginTop: 2 },
  rowBtn: {
    minHeight: 32, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', minWidth: 64,
  },
  rowBtnText: { fontSize: 13.5, fontWeight: '700' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: C.surface, borderRadius: 20, padding: 22, gap: 12 },
  dialogTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  dialogBody: { fontSize: 14, lineHeight: 20, color: C.inkSoft },
  dialogLabel: { fontSize: 13, fontWeight: '700', color: C.inkMute, marginTop: 4 },
  dialogInput: {
    height: 48, borderRadius: 14, borderWidth: 1, borderColor: C.hairline, paddingHorizontal: 14,
    fontSize: 16, fontWeight: '700', color: DANGER, backgroundColor: C.bg,
  },
  dialogCancel: {
    flex: 1, minHeight: 46, paddingVertical: 6, borderRadius: 23, borderWidth: 1, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  dialogCancelText: { fontSize: 15, fontWeight: '700', color: C.inkSoft },
  dialogDelete: { flex: 1, minHeight: 46, paddingVertical: 6, borderRadius: 23, backgroundColor: DANGER, alignItems: 'center', justifyContent: 'center' },
  dialogDeleteText: { fontSize: 15, fontWeight: '800', color: '#fff' },
});
