import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C } from '@/lib/palette';
import { getParks, getParksNpsAll } from '@/lib/api';
import {
  loadOfflineParks, onOfflineParksChanged, prefetchParkImages, saveOfflineParks, saveOfflineParksNps,
} from '@/lib/offlineParks';
import { agoText } from '@/lib/dates';
import { useIsOnline } from '@/lib/network';
import { showToast } from '@/lib/toast';

// Settings › Offline data: every park's details saved on the phone, and
// Update now (moved from the old Settings page). Session 28 adds updating
// automatically and the photos switch.

export default function OfflineSettings() {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const isOnline = useIsOnline();
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  // Follows background refreshes from Explore and the map too.
  useEffect(() => {
    const refresh = () => loadOfflineParks().then(cache => {
      setFetchedAt(cache?.fetchedAt ?? null);
      setCount(cache?.parks.length ?? 0);
    });
    refresh();
    return onOfflineParksChanged(refresh);
  }, []);

  const update = async () => {
    if (!isOnline) { showToast('Connect to the internet to update', 'error'); return; }
    setBusy(true);
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Not signed in');
      // The park list and each park's full NPS details in one go.
      const [parks, nps] = await Promise.all([getParks(tok), getParksNpsAll(tok)]);
      // An empty NPS answer would overwrite a good cache with nothing.
      if (Object.keys(nps).length === 0 && parks.length > 0) throw new Error('Park details unavailable');
      await Promise.all([saveOfflineParks(parks), saveOfflineParksNps(nps)]);
      // The photos download in the background so they show offline too.
      prefetchParkImages(parks, nps);
      showToast(`Saved ${parks.length} parks for offline`);
    } catch {
      showToast('Could not update park data', 'error');
    } finally {
      setBusy(false);
    }
  };

  const line = fetchedAt ? `${count} parks · updated ${agoText(fetchedAt)}` : 'Not saved yet';

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Offline data" back="Settings" />
      <View style={settingsStyles.body}>
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={styles.tile}><Ionicons name="download-outline" size={20} color={C.visited} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Saved for offline</Text>
              <Text style={styles.line}>{line}</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={update}
            disabled={busy || !isOnline}
            style={[styles.button, (busy || !isOnline) && { opacity: 0.5 }]}
            activeOpacity={0.7}
          >
            {busy ? <ActivityIndicator color={C.ink} /> : <Text style={styles.buttonText}>{fetchedAt ? 'Update now' : 'Save now'}</Text>}
          </TouchableOpacity>
        </View>
        <Text style={styles.note}>
          {isOnline
            ? 'Park pages, maps and hours work without a signal. Photos you\'ve seen are kept too.'
            : 'You\'re offline. Connect to the internet to update.'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16, gap: 12, borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  tile: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  line: { fontSize: 13, color: C.inkMute, marginTop: 1 },
  button: {
    height: 44, borderRadius: 22, backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700', color: C.ink },
  note: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute },
});
