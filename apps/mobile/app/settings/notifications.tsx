import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, ScrollView, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import {
  DEFAULT_NOTIFICATION_PREFERENCES, type NotificationPreferences, type UserPreferences,
} from '@parkquest/types';
import { DANGER, SettingsGroup, SettingsSwitch, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { showToast } from '@/lib/toast';

// Settings › Notifications (v2.1 redesign): the push master switch, with what
// iOS allows, and a switch per kind of push. Only kinds that send something
// today are listed (Dan, Dec 4): friends' visits, trip ideas and the emails
// join when they exist. Push rows dim while push is off.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

type Key = keyof NotificationPreferences;
const GROUPS: { title: string; rows: { key: Key; label: string; sub?: string }[] }[] = [
  { title: 'Friends', rows: [{ key: 'friend_requests', label: 'Friend requests', sub: 'When someone wants to connect' }] },
  { title: 'Your posts', rows: [{ key: 'likes', label: 'Likes' }, { key: 'comments', label: 'Comments' }] },
  { title: 'Achievements', rows: [{ key: 'badges', label: 'Badges', sub: 'New badges as you earn them' }] },
];

export default function NotificationSettings() {
  const T = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [ios, setIos] = useState<Notifications.PermissionStatus | null>(null);

  const checkIos = useCallback(() => {
    Notifications.getPermissionsAsync().then(p => setIos(p.status)).catch(() => {});
  }, []);

  useEffect(() => {
    checkIos();
    // Back from the iOS Settings app.
    const sub = AppState.addEventListener('change', s => { if (s === 'active') checkIos(); });
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) { setPrefs(DEFAULT_NOTIFICATION_PREFERENCES); return; }
      try {
        const res = await fetch(`${BASE}/api/preferences`, { headers: { Authorization: `Bearer ${tok}` } });
        const body = res.ok ? await res.json() as UserPreferences : null;
        setPrefs({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...(body?.notifications ?? {}) });
      } catch {
        setPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
      }
    })();
    return () => sub.remove();
  }, [checkIos]);

  const set = async (key: Key, value: boolean) => {
    const before = prefs;
    setPrefs(p => (p ? { ...p, [key]: value } : p));
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Not signed in');
      const res = await fetch(`${BASE}/api/preferences`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: { [key]: value } }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      setPrefs(before);
      showToast('Could not save that. Try again.', 'error');
    }
  };

  const iosLine = ios === 'granted'
    ? 'Allowed in iOS Settings'
    : ios === 'denied'
      ? 'Off in iOS Settings. Tap to turn them on.'
      : ios === null ? ' ' : 'Not set up in iOS yet';
  const pushOn = prefs?.push ?? true;

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Notifications" back="Settings" />
      {prefs === null ? <ActivityIndicator color={C.inkMute} style={{ marginTop: 40 }} /> : (
        <View style={settingsStyles.body}>
          <SettingsGroup>
            <TouchableOpacity accessibilityRole="button"
              style={styles.pushRow}
              onPress={() => (ios === 'denied' ? Linking.openSettings() : set('push', !pushOn))}
              activeOpacity={0.7}
            >
              <View style={styles.bell}><Ionicons name="notifications" size={17} color="#FFFFFF" /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.pushLabel}>Push notifications</Text>
                <Text style={[styles.pushSub, ios === 'denied' && { color: DANGER }]}>{iosLine}</Text>
              </View>
              <Switch value={pushOn} onValueChange={v => set('push', v)} trackColor={{ true: T.primary }} accessibilityLabel="Push notifications" />
            </TouchableOpacity>
          </SettingsGroup>

          {GROUPS.map(g => (
            <SettingsGroup key={g.title} title={g.title}>
              {g.rows.map(r => (
                <SettingsSwitch
                  key={r.key}
                  label={r.label}
                  sub={r.sub}
                  value={prefs[r.key]}
                  onChange={v => set(r.key, v)}
                  disabled={!pushOn}
                />
              ))}
            </SettingsGroup>
          ))}

          <Text style={styles.note}>
            Turning push off stops every push from ParkQuest, announcements included. Your notifications still show under the bell.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pushRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  bell: { width: 34, height: 34, borderRadius: 10, backgroundColor: DANGER, alignItems: 'center', justifyContent: 'center' },
  pushLabel: { fontSize: 15, fontWeight: '700', color: C.ink },
  pushSub: { fontSize: 12.5, color: C.inkMute, marginTop: 1 },
  note: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute, marginTop: -8 },
});
