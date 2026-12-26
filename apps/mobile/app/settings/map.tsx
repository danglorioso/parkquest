import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { MapShow } from '@parkquest/types';
import { mapViewLine, SettingsGroup, SettingsTop, settingsStyles, SHOW_OPTIONS } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { PARK_TYPES } from '@/lib/parkTypes';
import { loadOfflineParks } from '@/lib/offlineParks';
import {
  DEFAULT_PARK_TYPES, getDefaultMapShow, getDefaultParkTypes, saveDefaultMapView, syncDefaultMapView,
} from '@/lib/settings';

// Settings › Default map view (v2.1 redesign): what the map opens on (All,
// Visited, Bucket list or To go) and which park types the map and the parks
// list start with. Saved on the phone and to your account. At least one
// park type stays on (the account's copy needs one).

function Check({ on }: { on: boolean }) {
  const T = useColors();
  return (
    <View style={[styles.box, on && { backgroundColor: T.primary, borderColor: T.primary }]}>
      {on && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
    </View>
  );
}

export default function MapViewSettings() {
  // Checkmarks and boxes take the theme color (Settings › Appearance).
  const T = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [show, setShow] = useState<MapShow | null>(null);
  const [types, setTypes] = useState<string[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([getDefaultMapShow(), getDefaultParkTypes()]).then(([s, t]) => { setShow(s); setTypes(t); });
    // Another phone may have saved a newer one.
    getTokenRef.current().then(tok => (tok ? syncDefaultMapView(tok) : null)).then(view => {
      if (view) { setShow(view.show); setTypes(view.park_types); }
    });
    loadOfflineParks().then(cache => {
      if (!cache) return;
      const c: Record<string, number> = {};
      for (const t of PARK_TYPES) c[t.key] = cache.parks.filter(p => t.match(p)).length;
      setCounts(c);
      setTotal(cache.parks.length);
    });
  }, []);

  const save = async (nextShow: MapShow, nextTypes: string[]) => {
    setShow(nextShow);
    setTypes(nextTypes);
    saveDefaultMapView({ show: nextShow, park_types: nextTypes }, await getTokenRef.current());
  };

  const all = types != null && types.length === PARK_TYPES.length;

  const toggleType = (key: string) => {
    if (!types || !show) return;
    const on = types.includes(key);
    // The last one stays on.
    if (on && types.length === 1) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); return; }
    save(show, on ? types.filter(k => k !== key) : PARK_TYPES.map(t => t.key).filter(k => k === key || types.includes(k)));
  };

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Default map view" back="Settings" />
      <View style={settingsStyles.body}>
        <Text style={styles.intro}>The map opens like this. You can still change it on the map anytime with Map options.</Text>

        <SettingsGroup title="Show">
          {SHOW_OPTIONS.map(o => {
            const on = show === o.key;
            return (
              <TouchableOpacity
                key={o.key}
                style={styles.row}
                onPress={() => types && save(o.key, types)}
                activeOpacity={0.6}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <Text style={styles.label}>{o.label}</Text>
                {on && <Ionicons name="checkmark" size={20} color={T.primary} />}
              </TouchableOpacity>
            );
          })}
        </SettingsGroup>

        <SettingsGroup title="Park types" right={<Text style={styles.summary}>{mapViewLine(types)}</Text>}>
          <TouchableOpacity
            style={styles.row}
            // All on: back to just National Parks.
            onPress={() => show && save(show, all ? DEFAULT_PARK_TYPES : PARK_TYPES.map(t => t.key))}
            activeOpacity={0.6}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: all }}
          >
            <Text style={[styles.label, { fontWeight: '700' }]}>All Park Areas</Text>
            {total != null && <Text style={styles.count}>{total}</Text>}
            {all && <Ionicons name="checkmark" size={20} color={T.primary} />}
          </TouchableOpacity>
          {PARK_TYPES.map(t => {
            const on = types?.includes(t.key) ?? false;
            return (
              <TouchableOpacity
                key={t.key}
                style={styles.row}
                onPress={() => toggleType(t.key)}
                activeOpacity={0.6}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <Check on={on} />
                <Text style={styles.label} numberOfLines={1}>{t.label}</Text>
                {counts[t.key] != null && <Text style={styles.count}>{counts[t.key]}</Text>}
              </TouchableOpacity>
            );
          })}
        </SettingsGroup>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute },
  summary: { fontSize: 13, color: C.inkMute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, minHeight: 50 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  count: { fontSize: 13, color: C.inkMute },
  box: {
    width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.inkMute,
    alignItems: 'center', justifyContent: 'center',
  },
});
