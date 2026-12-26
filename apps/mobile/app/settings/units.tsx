import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { DISTANCE_UNIT_LABEL, TEMP_UNIT_LABEL, type DistanceUnit, type TempUnit } from '@parkquest/types';
import { SettingsGroup, SettingsTop, settingsStyles } from '@/components/SettingsKit';
import { STATIC as C, useColors } from '@/lib/palette';
import { setTemperatureUnit, useTemperatureUnit } from '@/lib/temperature';
import { setDistanceUnit, useDistanceUnit } from '@/lib/distance';

// Settings › Units: °F or °C for forecasts and Great in {month} (tester,
// Dec 18), and miles and feet or kilometers and meters for how far a park is
// and hike stats (Dan, Dec 18). Both are kept on the phone. They were two rows
// on the hub until Dan grouped them here (Dec 26).

const TEMP_UNITS: TempUnit[] = ['F', 'C'];
const DISTANCE_UNITS: DistanceUnit[] = ['mi', 'km'];

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  // The checkmark takes the theme color (Settings › Appearance).
  const T = useColors();
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      <Text style={styles.label}>{label}</Text>
      {on && <Ionicons name="checkmark" size={20} color={T.primary} />}
    </TouchableOpacity>
  );
}

export default function UnitsSettings() {
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();

  return (
    <ScrollView style={settingsStyles.screen} contentContainerStyle={settingsStyles.content}>
      <SettingsTop title="Units" back="Settings" />
      <View style={settingsStyles.body}>
        <Text style={styles.intro}>How ParkQuest shows temperatures and distances. Kept on this phone.</Text>

        <SettingsGroup title="Temperature">
          {TEMP_UNITS.map(u => (
            <Choice key={u} label={TEMP_UNIT_LABEL[u]} on={tempUnit === u} onPress={() => setTemperatureUnit(u)} />
          ))}
        </SettingsGroup>

        <SettingsGroup title="Distance">
          {DISTANCE_UNITS.map(u => (
            <Choice key={u} label={DISTANCE_UNIT_LABEL[u]} on={distanceUnit === u} onPress={() => setDistanceUnit(u)} />
          ))}
        </SettingsGroup>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 6, fontSize: 12.5, lineHeight: 17, color: C.inkMute },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, minHeight: 50 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
});
