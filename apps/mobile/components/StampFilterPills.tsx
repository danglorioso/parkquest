import { StyleSheet, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { stampFilterOptions, type StampFilter } from '@parkquest/types';
import { Text } from '@/components/Text';
import { STATIC as C, useColors } from '@/lib/palette';

/** All, National Parks, or Other areas over a passport's stamps. Nothing when they're all one kind. */
export function StampFilterPills({ stamps, value, onChange }: {
  stamps: { is_national_park: boolean }[];
  value: StampFilter;
  onChange: (f: StampFilter) => void;
}) {
  const { primary } = useColors();
  const options = stampFilterOptions(stamps);
  if (!options) return null;
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {options.map(o => {
        const on = value === o.key;
        return (
          <TouchableOpacity
            key={o.key}
            onPress={() => { Haptics.selectionAsync(); onChange(o.key); }}
            activeOpacity={0.8}
            style={[styles.pill, on && { backgroundColor: primary, borderColor: primary }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${o.label}, ${o.count}`}
          >
            <Text style={[styles.label, on && { color: C.onPrimary }]}>{o.label} {o.count}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps at large text sizes.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 },
  pill: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100,
    borderWidth: 0.5, borderColor: C.hairline, backgroundColor: C.surface,
  },
  label: { fontSize: 13, fontWeight: '700', color: C.inkSoft },
});
