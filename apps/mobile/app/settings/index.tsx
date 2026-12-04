import { useCallback, useRef, useState } from 'react';
import { ActionSheetIOS, Linking, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { FeedbackSheet } from '@/components/FeedbackSheet';
import {
  APP_VERSION, DANGER, DeleteAccountModal, mapDefaultLine, SettingsGroup, SettingsRow, SettingsTop, settingsStyles,
  signInLine, useSignOut,
} from '@/components/SettingsKit';
import type { MapShow, UserPreferences } from '@parkquest/types';
import { PALETTES, STATIC as C, usePalette, useThemeMode, type ThemeMode } from '@/lib/palette';
import { activeInterests, cachedInterests, interestList, loadInterests } from '@/lib/interests';
import { getDefaultMapShow, getDefaultParkTypes } from '@/lib/settings';
import { loadOfflineParks } from '@/lib/offlineParks';
import { agoText } from '@/lib/dates';

// Settings hub (v3 redesign): Appearance on top, then Profile, Privacy,
// Preferences and Help, and the version with Sign out and Delete account.

const WEB = process.env.EXPO_PUBLIC_API_URL ?? 'https://www.parkquest.me';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Light' }, { mode: 'dark', label: 'Dark' }, { mode: 'system', label: 'Automatic' },
];

export default function SettingsHub() {
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const scheme = useColorScheme();
  const { paletteId, setPalette } = usePalette();
  const { themeMode, setThemeMode } = useThemeMode();
  const signOut = useSignOut();

  const [interests, setInterests] = useState(() => interestList(activeInterests(cachedInterests()), ', '));
  const [mapTypes, setMapTypes] = useState<string[] | null>(null);
  const [mapShow, setMapShow] = useState<MapShow | null>(null);
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [offline, setOffline] = useState<string>('');
  const [feedback, setFeedback] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Coming back from a page (or the Interests sheet) refreshes its line here.
  useFocusEffect(useCallback(() => {
    getDefaultParkTypes().then(setMapTypes);
    getDefaultMapShow().then(setMapShow);
    loadOfflineParks().then(cache => setOffline(cache
      ? `${cache.parks.length} parks · updated ${agoText(cache.fetchedAt)}`
      : 'Not saved yet'));
    getTokenRef.current().then(tok => {
      if (!tok) return;
      loadInterests(tok).then(s => setInterests(interestList(activeInterests(s), ', ')));
      fetch(`${API}/api/preferences`, { headers: { Authorization: `Bearer ${tok}` } })
        .then(r => (r.ok ? r.json() as Promise<UserPreferences> : null))
        .then(p => { if (p) setPushOn(p.notifications.push); })
        .catch(() => {});
    });
  }, []));

  const invite = async () => {
    try {
      await Share.share({
        message: 'I\'ve been using ParkQuest to log and share my national park trips. You should check it out! https://parkquest.me/download',
      });
    } catch { /* dismissed */ }
  };

  const legal = () => ActionSheetIOS.showActionSheetWithOptions(
    { options: ['Terms of Service', 'Privacy Policy', 'Cancel'], cancelButtonIndex: 2 },
    i => {
      if (i === 0) Linking.openURL(`${WEB}/terms`);
      if (i === 1) Linking.openURL(`${WEB}/privacy`);
    },
  );

  const email = user?.primaryEmailAddress?.emailAddress ?? '';
  const go = (path: string) => () => router.push(path as never);

  return (
    <>
      <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content} showsVerticalScrollIndicator={false}>
        <SettingsTop title="Settings" />
        <View style={settingsStyles.body}>
          <SettingsGroup title="Appearance">
            <View style={styles.appearance}>
              <View style={styles.segTrack}>
                {MODES.map(m => {
                  const on = themeMode === m.mode;
                  return (
                    <TouchableOpacity
                      key={m.mode}
                      onPress={() => setThemeMode(m.mode)}
                      style={[styles.seg, on && styles.segOn]}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.segText, on && { color: C.ink }]}>{m.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.themes}>
                {PALETTES.map(p => {
                  const on = p.id === paletteId;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => setPalette(p.id)}
                      style={[styles.theme, on && styles.themeOn]}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${p.label} theme`}
                    >
                      <View style={[styles.swatch, { backgroundColor: (scheme === 'dark' ? p.dark : p.colors).primary }]} />
                      <Text style={styles.themeLabel}>{p.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </SettingsGroup>

          <SettingsGroup title="Profile">
            <SettingsRow
              icon="person" tint="#6FA3C7" label="Profile"
              sub={`Photo, name, ${user?.username ? `@${user.username}, ` : ''}bio`}
              onPress={go('/settings/profile')}
            />
            <SettingsRow icon="mail" tint="#6FA3C7" label="Email" sub={email} onPress={go('/settings/email')} />
            <SettingsRow icon="key" tint="#A8A29A" label="Sign-in & security" sub={signInLine(user)} onPress={go('/settings/security')} />
          </SettingsGroup>

          <SettingsGroup title="Privacy">
            <SettingsRow
              icon="shield-checkmark" tint="#5DB582" label="Privacy & moderation"
              sub="Visibility, location, blocked people, reports"
              onPress={go('/settings/privacy')}
            />
            <SettingsRow
              icon="notifications" tint="#E5484D" label="Notifications"
              sub={pushOn === false ? 'Push off' : 'Push on · friends, posts, badges'}
              onPress={go('/settings/notifications')}
            />
          </SettingsGroup>

          <SettingsGroup title="Preferences">
            <SettingsRow
              icon="sparkles" tint="#A595D6" label="Interests"
              sub={interests || 'Pick a few for Picked for you'}
              onPress={() => router.push({ pathname: '/interests', params: { from: 'settings' } } as never)}
            />
            <SettingsRow icon="map" tint="#6FA3C7" label="Default map view" sub={mapDefaultLine(mapShow, mapTypes)} onPress={go('/settings/map')} />
            <SettingsRow icon="download" tint="#A8A29A" label="Offline data" sub={offline} onPress={go('/settings/offline')} />
          </SettingsGroup>

          <SettingsGroup title="Help">
            <SettingsRow icon="chatbubble-ellipses" tint="#6FA3C7" label="Send feedback" sub="Bug, suggestion, question" onPress={() => setFeedback(true)} />
            <SettingsRow icon="paper-plane" tint="#5DB582" label="Invite a friend" sub="Share the download link" onPress={invite} />
            <SettingsRow icon="document-text" tint="#A8A29A" label="Terms & Privacy" onPress={legal} />
          </SettingsGroup>

          <Text style={styles.footer}>
            {APP_VERSION ? `ParkQuest ${APP_VERSION} · ` : ''}
            <Text style={styles.footerLink} onPress={signOut}>Sign out</Text>
            {' · '}
            <Text style={[styles.footerLink, { color: DANGER }]} onPress={() => setDeleting(true)}>Delete account</Text>
          </Text>
        </View>
      </ScrollView>
      {feedback && <FeedbackSheet onClose={() => setFeedback(false)} />}
      <DeleteAccountModal visible={deleting} onClose={() => setDeleting(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  appearance: { padding: 12, gap: 10 },
  segTrack: { flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: C.surfaceAlt },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9 },
  segOn: { backgroundColor: C.surface, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' },
  segText: { fontSize: 13, fontWeight: '700', color: C.inkSoft },
  themes: { flexDirection: 'row', gap: 8 },
  theme: {
    flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  themeOn: { borderWidth: 2, borderColor: C.visited },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  themeLabel: { fontSize: 12, fontWeight: '600', color: C.ink },
  footer: { textAlign: 'center', fontSize: 12.5, lineHeight: 18, color: C.inkMute, marginTop: -4 },
  footerLink: { fontWeight: '700', color: C.inkSoft },
});
