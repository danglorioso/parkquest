import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mapViewLine, SettingsGroup, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C } from '@/lib/palette';
import { PARK_TYPES } from '@/lib/parkTypes';
import { getDefaultParkTypes, setDefaultParkTypes } from '@/lib/settings';

// Settings › Default map view: which park types the map and the parks list
// start with (moved from the old Settings page). Session 28 adds what to show
// (all, visited, bucket list, to go).

function Check({ on }: { on: boolean }) {
  return (
    <View style={[styles.box, on && styles.boxOn]}>
      {on && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
    </View>
  );
}

export default function MapViewSettings() {
  const [types, setTypes] = useState<Set<string> | null>(null);
  useEffect(() => { getDefaultParkTypes().then(keys => setTypes(new Set(keys))); }, []);

  const save = (next: Set<string>) => {
    setTypes(next);
    setDefaultParkTypes([...next]);
  };
  const all = types != null && types.size === PARK_TYPES.length;

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Default map view" back="Settings" />
      <View style={settingsStyles.body}>
        <Text style={styles.intro}>The map and the parks list open with these. You can still change them anytime from Map options.</Text>
        <SettingsGroup title="Park types" right={<Text style={styles.summary}>{mapViewLine(types ? [...types] : null)}</Text>}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => save(all ? new Set() : new Set(PARK_TYPES.map(t => t.key)))}
            activeOpacity={0.6}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: all }}
          >
            <Check on={all} />
            <Text style={[styles.label, { fontWeight: '700' }]}>All Park Areas</Text>
          </TouchableOpacity>
          {PARK_TYPES.map(t => {
            const on = types?.has(t.key) ?? false;
            return (
              <TouchableOpacity
                key={t.key}
                style={styles.row}
                onPress={() => {
                  const next = new Set(types ?? []);
                  if (on) next.delete(t.key); else next.add(t.key);
                  save(next);
                }}
                activeOpacity={0.6}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <Check on={on} />
                <Text style={styles.label} numberOfLines={1}>{t.label}</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  box: {
    width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.inkMute,
    alignItems: 'center', justifyContent: 'center',
  },
  boxOn: { backgroundColor: C.visited, borderColor: C.visited },
});
