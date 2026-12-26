import { useCallback, useRef, useState } from 'react';
import { ActionSheetIOS, Linking, ScrollView, Share, StyleSheet, TouchableOpacity, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import { useLargeText } from '@/lib/responsive';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import {
  APP_VERSION, mapDefaultLine, SettingsGroup, SettingsRow, SettingsTop, settingsStyles,
  signInLine, useSignOut,
} from '@/components/SettingsKit';
import { DISTANCE_UNIT_LABEL, TEMP_UNIT_LABEL, type DistanceUnit, type MapShow, type TempUnit, type UserPreferences } from '@parkquest/types';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { PALETTES, STATIC as C, useColors, usePalette, useThemeMode, type ThemeMode } from '@/lib/palette';
import { activeInterests, cachedInterests, interestList, loadInterests } from '@/lib/interests';
import { getDefaultMapShow, getDefaultParkTypes } from '@/lib/settings';
import { loadOfflineParks } from '@/lib/offlineParks';
import { setTemperatureUnit, useTemperatureUnit } from '@/lib/temperature';
import { setDistanceUnit, useDistanceUnit } from '@/lib/distance';
import { agoText } from '@/lib/dates';

// Settings hub (v2.1 redesign): Appearance on top, then Profile, Privacy,
// Preferences and Help, then Sign out as a row, like the one at the bottom
// of the You page (Dan, Dec 11), and the version. Delete account is in
// Account & security only (Dan, Dec 4: not on this page).

const WEB = process.env.EXPO_PUBLIC_API_URL ?? 'https://www.parkquest.me';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// Apple's segmented control, like the other switchers in the app.
const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }, { key: 'system', label: 'Automatic' },
];

export default function SettingsHub() {
  const T = useColors();
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const largeText = useLargeText();
  const scheme = useColorScheme();
  const { paletteId, setPalette } = usePalette();
  const { themeMode, setThemeMode } = useThemeMode();
  const signOut = useSignOut();

  const [interests, setInterests] = useState(() => interestList(activeInterests(cachedInterests()), ', '));
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  const [mapTypes, setMapTypes] = useState<string[] | null>(null);
  const [mapShow, setMapShow] = useState<MapShow | null>(null);
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [offline, setOffline] = useState<string>('');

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
      <ScrollView
        onAccessibilityEscape={() => router.back()}
        style={settingsStyles.screen}
        contentContainerStyle={settingsStyles.content}
        showsVerticalScrollIndicator={false}
      >
        <SettingsTop title="Settings" />
        <View style={settingsStyles.body}>
          <SettingsGroup title="Appearance">
            <View style={styles.appearance}>
              <GlassScrubTabs segments={MODES} active={themeMode} onChange={setThemeMode} />
              {/* Two a row at the accessibility text sizes, so names stay whole. */}
              <View style={[styles.themes, largeText && { flexWrap: 'wrap' }]}>
                {PALETTES.map(p => {
                  const on = p.id === paletteId;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => setPalette(p.id)}
                      style={[styles.theme, largeText && { flexBasis: '45%' }, on && [styles.themeOn, { borderColor: T.primary }]]}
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

          <SettingsGroup title="Account">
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
            {/* °F or °C for forecasts and Great in {month} (tester, Dec 18). Kept on the phone. */}
            <SettingsRow
              icon="thermometer" tint="#E0A050" label="Temperature" sub={TEMP_UNIT_LABEL[tempUnit]} chevron={false}
              onPress={() => {
                const units: TempUnit[] = ['F', 'C'];
                ActionSheetIOS.showActionSheetWithOptions(
                  { title: 'Temperature', options: [...units.map(u => TEMP_UNIT_LABEL[u]), 'Cancel'], cancelButtonIndex: units.length },
                  i => { if (i < units.length) setTemperatureUnit(units[i]); },
                );
              }}
            />
            {/* Miles and feet, or kilometers and meters, for how far a park is and hike stats (Dan, Dec 18). Kept on the phone. */}
            <SettingsRow
              icon="navigate" tint="#5DB582" label="Distance" sub={DISTANCE_UNIT_LABEL[distanceUnit]} chevron={false}
              onPress={() => {
                const units: DistanceUnit[] = ['mi', 'km'];
                ActionSheetIOS.showActionSheetWithOptions(
                  { title: 'Distance', options: [...units.map(u => DISTANCE_UNIT_LABEL[u]), 'Cancel'], cancelButtonIndex: units.length },
                  i => { if (i < units.length) setDistanceUnit(units[i]); },
                );
              }}
            />
          </SettingsGroup>

          <SettingsGroup title="Help">
            <SettingsRow icon="chatbubble-ellipses" tint="#6FA3C7" label="Send feedback" sub="Bug, suggestion, question" onPress={() => router.push('/feedback' as never)} />
            <SettingsRow icon="paper-plane" tint="#5DB582" label="Invite a friend" sub="Share the download link" onPress={invite} />
            <SettingsRow icon="document-text" tint="#A8A29A" label="Terms & Privacy" onPress={legal} />
          </SettingsGroup>

          <SettingsGroup>
            <SettingsRow icon="log-out-outline" tint={T.accent} labelColor={T.accent} label="Sign out" onPress={signOut} />
          </SettingsGroup>

          {APP_VERSION ? <Text style={styles.footer}>ParkQuest {APP_VERSION}</Text> : null}
        </View>
      </ScrollView>
  );
}

const styles = StyleSheet.create({
  appearance: { padding: 12, gap: 10 },
  themes: { flexDirection: 'row', gap: 8 },
  theme: {
    flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 12,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  themeOn: { borderWidth: 2 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  themeLabel: { fontSize: 12, fontWeight: '600', color: C.ink },
  footer: { textAlign: 'center', fontSize: 12.5, lineHeight: 18, color: C.inkMute, marginTop: -4 },
});
