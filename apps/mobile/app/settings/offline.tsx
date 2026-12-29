import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { SettingsGroup, SettingsSwitch, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { loadOfflineParks, offlineDataBytes, onOfflineParksChanged } from '@/lib/offlineParks';
import { saveParkPhotos, updateOfflineData, type OfflineProgress } from '@/lib/offlineUpdate';
import { offlineStampBytes, removeOfflineStamps, saveOfflineStamps, useStampProgress } from '@/lib/offlineStamps';
import {
  getOfflineAutoUpdate, getOfflinePhotos, getOfflineStamps, setOfflineAutoUpdate, setOfflinePhotos, setOfflineStamps,
} from '@/lib/settings';
import { agoText } from '@/lib/dates';
import { useIsOnline } from '@/lib/network';
import { showToast } from '@/lib/toast';

// Settings › Offline data (v2.1 redesign): what's saved and when, Update now
// (a progress bar while it runs), Update automatically (weekly, on Wi-Fi),
// Include park photos (one per park, off unless turned on; Dan, Dec 4), and
// Include all stamps (off unless turned on; Dan, Dec 29).

// A resized park photo is about this big.
const MB_PER_PHOTO = 0.6;
// Every stamp together (lib/offlineStamps.ts).
const STAMPS_MB = 10;

const mb = (bytes: number) => {
  const n = bytes / 1e6;
  return n < 10 ? n.toFixed(1) : String(Math.round(n));
};

export default function OfflineSettings() {
  const T = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const isOnline = useIsOnline();

  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [photos, setPhotos] = useState<boolean | null>(null);
  const [stamps, setStamps] = useState<boolean | null>(null);
  // null = idle; 'details' = downloading the park data; otherwise photo progress.
  const [working, setBusy] = useState<null | 'details' | OfflineProgress>(null);
  // Stamps keep saving after this screen closes, so their progress comes from there.
  const saving = useStampProgress();
  const busy = saving ? { what: 'stamps', ...saving } : working;

  const refresh = useCallback(() => {
    loadOfflineParks().then(cache => {
      setFetchedAt(cache?.fetchedAt ?? null);
      setCount(cache?.parks.length ?? 0);
    });
    offlineDataBytes().then(b => setBytes(b + offlineStampBytes()));
  }, []);

  // Follows background refreshes from Explore, the map and the weekly update too.
  useEffect(() => {
    refresh();
    getOfflineAutoUpdate().then(setAuto);
    getOfflinePhotos().then(setPhotos);
    getOfflineStamps().then(setStamps);
    return onOfflineParksChanged(refresh);
  }, [refresh]);

  // The size once the stamps finish, whichever visit to this screen started them.
  const savingStamps = saving !== null;
  useEffect(() => { if (!savingStamps) refresh(); }, [savingStamps, refresh]);

  const update = async () => {
    if (!isOnline) { showToast('Connect to the internet to update', 'error'); return; }
    setBusy('details');
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Not signed in');
      const n = await updateOfflineData(tok, p => setBusy(p));
      refresh();
      showToast(`Saved ${n} parks for offline`);
    } catch {
      showToast('Could not update park data', 'error');
    } finally {
      setBusy(null);
    }
  };

  const togglePhotos = async (on: boolean) => {
    setPhotos(on);
    await setOfflinePhotos(on);
    // Turned on: save them now rather than at the next update.
    if (!on || !isOnline || working) return;
    const cache = await loadOfflineParks();
    if (!cache) return;
    setBusy({ what: 'photos', done: 0, total: cache.parks.length });
    try {
      await saveParkPhotos(cache.parks, p => setBusy(p));
      showToast('Park photos saved');
    } finally {
      setBusy(null);
    }
  };

  const toggleStamps = async (on: boolean) => {
    setStamps(on);
    await setOfflineStamps(on);
    if (!on) { removeOfflineStamps(); refresh(); return; }
    // Turned on with no signal: the next update saves them.
    if (!isOnline) return;
    try {
      if (await saveOfflineStamps()) showToast('Stamps saved');
    } catch {
      showToast('Some stamps couldn’t be saved. Tap Update now to try again.', 'error');
    } finally {
      refresh();
    }
  };

  const toggleAuto = (on: boolean) => {
    setAuto(on);
    setOfflineAutoUpdate(on);
  };

  const fraction = busy === null ? 0 : busy === 'details' ? 0.08 : 0.08 + 0.92 * (busy.total ? busy.done / busy.total : 0);
  const line = busy === 'details'
    ? 'Downloading park details…'
    : busy
      ? busy.total ? `Saving ${busy.what} · ${busy.done} of ${busy.total}` : `Saving ${busy.what}…`
      : fetchedAt
        ? `${count} parks · ${mb(bytes)} MB · updated ${agoText(fetchedAt)}`
        : 'Not saved yet';
  const photoMb = Math.max(10, Math.round(((count || 323) * MB_PER_PHOTO) / 10) * 10);

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Offline data" back="Settings" />
      <View style={settingsStyles.body}>
        <View style={styles.card}>
          <View style={styles.head}>
            <View style={styles.tile}><Ionicons name="download-outline" size={20} color={T.primary} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole="header" style={styles.title}>Saved for offline</Text>
              <Text style={styles.line}>{line}</Text>
            </View>
          </View>
          {busy ? (
            <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}>
              <View style={[styles.bar, { width: `${Math.round(fraction * 100)}%`, backgroundColor: T.primary }]} />
            </View>
          ) : (
            <TouchableOpacity accessibilityRole="button"
              onPress={update}
              disabled={!isOnline}
              style={[styles.button, !isOnline && { opacity: 0.5 }]}
              activeOpacity={0.7}
            >
              <Text style={styles.buttonText}>{fetchedAt ? 'Update now' : 'Save now'}</Text>
            </TouchableOpacity>
          )}
        </View>

        <SettingsGroup
          note={'Saved offline: park details, hours, fees, things to do and map pins. Weather, the feed and friends need a connection. When you\'re offline the app shows a small "Offline" notice.'}
        >
          <SettingsSwitch
            label="Update automatically"
            sub="Weekly, on Wi-Fi only"
            value={auto ?? true}
            onChange={toggleAuto}
            disabled={auto === null}
          />
          <SettingsSwitch
            label="Include park photos"
            sub={`One photo per park · about ${photoMb} MB`}
            value={photos ?? false}
            onChange={togglePhotos}
            disabled={photos === null}
          />
          <SettingsSwitch
            label="Include all stamps"
            sub={`Every park's stamp · about ${STAMPS_MB} MB`}
            value={stamps ?? false}
            onChange={toggleStamps}
            disabled={stamps === null}
          />
        </SettingsGroup>
        {!isOnline && <Text style={styles.offline}>You&apos;re offline. Connect to the internet to update.</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16, gap: 12, borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  line: { fontSize: 13, color: C.inkMute, marginTop: 1 },
  button: {
    minHeight: 44, paddingVertical: 6, borderRadius: 22, backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700', color: C.ink },
  track: { height: 6, borderRadius: 3, backgroundColor: C.surfaceAlt, overflow: 'hidden', marginVertical: 4 },
  bar: { height: '100%', borderRadius: 3 },
  offline: { paddingHorizontal: 6, fontSize: 12.5, color: C.inkMute },
});
