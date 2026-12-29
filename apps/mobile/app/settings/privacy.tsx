import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import type { BlockedUser, PrivacyPreferences, Report, UserPreferences } from '@parkquest/types';
import { DEFAULT_PRIVACY_PREFERENCES } from '@parkquest/types';
import { Avatar } from '@/components/Avatar';
import { RowButton, SettingsGroup, SettingsSwitch, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { deleteReport, getBlockedUsers, getMyReports, unblockUser } from '@/lib/api';
import { getDefaultVisibility, setDefaultVisibility, type DefaultVisibility } from '@/lib/settings';
import { showToast } from '@/lib/toast';

// Settings › Privacy & moderation (v2.1 redesign): who sees new visits, the
// profile switches (Private profile, Suggest me to others, Show friends my
// activity, saved with PUT /api/preferences), location, blocked people and
// your reports.
//
// Private profile stays (Dan, Dec 4): while it's on, only friends see your
// stamps, journal, badges and posts, Public ones included, so the Public
// option says so.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const REASONS: Record<string, string> = {
  spam: 'Spam', harassment: 'Harassment', inappropriate: 'Inappropriate content', other: 'Other',
};
const STATUSES: Record<string, string> = { open: 'In review', actioned: 'Action taken', dismissed: 'No action needed' };
const TARGETS: Record<string, string> = { post: 'Post', comment: 'Comment', user: 'Profile' };

export default function PrivacySettings() {
  // The chosen option takes the theme color (Settings › Appearance).
  const T = useColors();
  const router = useRouter();
  const { getToken } = useAuth();
  // getToken changes every render: keep it out of dependency arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [vis, setVis] = useState<DefaultVisibility | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyPreferences | null>(null);
  const [location, setLocation] = useState<Location.PermissionStatus | null>(null);
  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  const [blockedFailed, setBlockedFailed] = useState(false);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<number | null>(null);

  useEffect(() => { getDefaultVisibility().then(setVis); }, []);

  const load = useCallback(async () => {
    const tok = await getTokenRef.current();
    if (!tok) return;
    fetch(`${BASE}/api/preferences`, { headers: { Authorization: `Bearer ${tok}` } })
      .then(r => (r.ok ? r.json() as Promise<UserPreferences> : null))
      .then(p => setPrivacy({ ...DEFAULT_PRIVACY_PREFERENCES, ...(p?.privacy ?? {}) }))
      .catch(() => setPrivacy(prev => prev ?? DEFAULT_PRIVACY_PREFERENCES));
    getBlockedUsers(tok).then(b => { setBlocked(b); setBlockedFailed(false); })
      .catch(() => { setBlocked(prev => prev ?? []); setBlockedFailed(true); });
    getMyReports(tok).then(setReports).catch(() => setReports([]));
  }, []);

  const checkLocation = useCallback(() => {
    Location.getForegroundPermissionsAsync().then(({ status }) => setLocation(status)).catch(() => {});
  }, []);

  useFocusEffect(useCallback(() => { load(); checkLocation(); }, [load, checkLocation]));
  // Back from the iOS Settings app: show the new location setting.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') checkLocation(); });
    return () => sub.remove();
  }, [checkLocation]);

  const setSwitch = async (key: keyof PrivacyPreferences, value: boolean) => {
    const before = privacy;
    setPrivacy(p => (p ? { ...p, [key]: value } : p));
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Not signed in');
      const res = await fetch(`${BASE}/api/preferences`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ privacy: { [key]: value } }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      setPrivacy(before);
      showToast('Could not save that. Try again.', 'error');
    }
  };

  const setPrivateProfile = (value: boolean) => {
    if (!value) { setSwitch('private_profile', false); return; }
    Alert.alert(
      'Make your profile private?',
      'Only friends will see your stamps, journal, badges and posts, including ones set to Public. Everyone else sees your passport card.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Make private', onPress: () => setSwitch('private_profile', true) },
      ],
    );
  };

  const chooseVis = (v: DefaultVisibility) => {
    setVis(v);
    setDefaultVisibility(v);
  };

  const onLocation = async () => {
    if (location === 'undetermined') {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocation(status);
    } else {
      Linking.openSettings();
    }
  };

  const unblock = async (u: BlockedUser) => {
    setUnblocking(u.clerk_user_id);
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      await unblockUser(tok, u.clerk_user_id);
      setBlocked(prev => prev?.filter(b => b.clerk_user_id !== u.clerk_user_id) ?? prev);
      showToast(`Unblocked ${u.display_name ?? `@${u.username}`}`);
    } catch {
      showToast('Could not unblock. Try again.', 'error');
    } finally {
      setUnblocking(null);
    }
  };

  const undoReport = (r: Report) => Alert.alert(
    'Withdraw this report?',
    r.target_type === 'post' ? 'The post can show in your feed again.' : undefined,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Withdraw', style: 'destructive',
        onPress: async () => {
          setUndoing(r.id);
          try {
            const tok = await getTokenRef.current();
            if (!tok) return;
            await deleteReport(tok, r.id);
            setReports(prev => prev?.filter(x => x.id !== r.id) ?? prev);
          } catch {
            showToast('Could not withdraw it. Try again.', 'error');
          } finally {
            setUndoing(null);
          }
        },
      },
    ],
  );

  const isPrivate = privacy?.private_profile === true;
  const visOptions: { v: DefaultVisibility; label: string; sub: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    {
      v: 'public', label: 'Public', icon: 'globe-outline',
      sub: isPrivate ? 'Only your friends while your profile is private' : 'Anyone on ParkQuest, and public park pages',
    },
    { v: 'friends', label: 'Friends', icon: 'people-outline', sub: 'Your friends\' feeds' },
    { v: 'private', label: 'Private', icon: 'lock-closed-outline', sub: 'Only you. Never posted to the feed' },
  ];

  const loc = location === 'granted'
    ? { title: 'While using the app', sub: 'Sorts parks by distance and spots when you\'re in one' }
    : location === 'denied'
      ? { title: 'Off', sub: 'Turn it on in iOS Settings to sort parks by distance' }
      : { title: 'Not set yet', sub: 'Tap to allow, to sort parks by distance' };

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Privacy & moderation" back="Settings" />
      <View style={settingsStyles.body}>
        <SettingsGroup title="Who sees new visits" note="The default for new visits. You can change it on any visit.">
          {visOptions.map(o => {
            const on = vis === o.v;
            return (
              <TouchableOpacity
                key={o.v}
                onPress={() => chooseVis(o.v)}
                style={styles.row}
                activeOpacity={0.6}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.tile, on && { backgroundColor: T.primary }]}>
                  <Ionicons name={o.icon} size={17} color={on ? '#FFFFFF' : C.inkSoft} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name}>{o.label}</Text>
                  <Text style={styles.sub}>{o.sub}</Text>
                </View>
                {on && <Ionicons name="checkmark" size={20} color={T.primary} />}
              </TouchableOpacity>
            );
          })}
        </SettingsGroup>

        <SettingsGroup title="Profile">
          {privacy === null ? (
            <View style={styles.row}><ActivityIndicator color={C.inkMute} /></View>
          ) : [
            <SettingsSwitch
              key="private"
              label="Private profile"
              sub="Only friends see your stamps, journal, badges and posts, Public ones included. Everyone else sees your passport card."
              value={privacy.private_profile}
              onChange={setPrivateProfile}
            />,
            <SettingsSwitch
              key="suggest"
              label="Suggest me to others"
              sub="Show up in People you may know."
              value={privacy.suggest_me}
              onChange={v => setSwitch('suggest_me', v)}
            />,
            <SettingsSwitch
              key="activity"
              label="Show friends my activity"
              sub={'"In Zion now" and your latest visit on your friends\' lists.'}
              value={privacy.show_activity}
              onChange={v => setSwitch('show_activity', v)}
            />,
          ]}
        </SettingsGroup>

        <SettingsGroup title="Location" note="Your location is never shown to anyone else.">
          <TouchableOpacity accessibilityRole="button" onPress={onLocation} style={styles.row} activeOpacity={0.6}>
            <View style={styles.tile}><Ionicons name="location-outline" size={17} color={C.inkSoft} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name}>{location === null ? ' ' : loc.title}</Text>
              <Text style={styles.sub}>{location === null ? ' ' : loc.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
          </TouchableOpacity>
        </SettingsGroup>

        <SettingsGroup
          title="Blocked"
          note={blocked && blocked.length === 0 ? blockedFailed ? 'Couldn’t load the people you’ve blocked. Check your connection.' : 'No one. Block someone from their profile or a post\'s ··· menu.' : undefined}
        >
          {blocked === null
            ? <View style={styles.row}><ActivityIndicator color={C.inkMute} /></View>
            : blocked.map(u => {
              const name = u.display_name ?? u.username ?? 'Explorer';
              return (
                <View key={u.clerk_user_id} style={styles.row}>
                  <TouchableOpacity accessibilityRole="button"
                    style={styles.person}
                    onPress={() => router.push(`/user/${u.clerk_user_id}` as never)}
                    activeOpacity={0.6}
                  >
                    <Avatar url={u.avatar_url} name={name} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={1}>{name}</Text>
                      {u.username ? <Text style={styles.sub} numberOfLines={1}>@{u.username}</Text> : null}
                    </View>
                  </TouchableOpacity>
                  <RowButton label="Unblock" busy={unblocking === u.clerk_user_id} onPress={() => unblock(u)} />
                </View>
              );
            })}
        </SettingsGroup>

        <SettingsGroup
          title="Your reports"
          note={reports && reports.length === 0 ? 'You haven\'t reported anything. When you do, you\'ll see its status here.' : undefined}
        >
          {reports === null
            ? <View style={styles.row}><ActivityIndicator color={C.inkMute} /></View>
            : reports.map(r => (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name}>{TARGETS[r.target_type] ?? 'Report'} · {REASONS[r.reason] ?? r.reason}</Text>
                  <Text style={styles.sub}>
                    {STATUSES[r.status] ?? r.status}
                    {r.created_at ? ` · ${new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                  </Text>
                </View>
                <RowButton label="Withdraw" tone="muted" busy={undoing === r.id} onPress={() => undoReport(r)} />
              </View>
            ))}
        </SettingsGroup>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 54 },
  tile: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12.5, lineHeight: 17, color: C.inkMute, marginTop: 1 },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
