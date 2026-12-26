import { StyleSheet, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { INTERESTS, type Interest, type InterestId } from '@parkquest/types';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { STATIC as C, useColors } from '@/lib/palette';

// The interest tiles (v2.1 redesign), two to a row: shared by the Interests
// sheet and onboarding.
export function InterestTiles({ picked, onToggle, style }: {
  picked: Set<InterestId>;
  onToggle: (id: InterestId) => void;
  style?: ViewStyle;
}) {
  // Picked tiles take the theme color (Settings › Appearance).
  const T = useColors();
  const tile = (i: Interest) => {
    const on = picked.has(i.id);
    return (
      <TouchableOpacity
        key={i.id}
        style={[styles.tile, on && [styles.tileOn, { borderColor: T.primary, backgroundColor: `${T.primary}17` }]]}
        onPress={() => onToggle(i.id)}
        activeOpacity={0.8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
      >
        <View style={[styles.tileIcon, on && { backgroundColor: T.primary }]}>
          {isLineIconName(i.icon) && (
            <LineIcon name={i.icon} size={21} color={on ? '#FFFBF1' : C.inkSoft} />
          )}
        </View>
        <View>
          <Text style={styles.tileLabel}>{i.label}</Text>
          <Text style={styles.tileDesc}>{i.description}</Text>
        </View>
        <View style={[styles.check, on && { backgroundColor: T.primary, borderColor: T.primary }]}>
          {on && <LineIcon name="check" size={13} strokeWidth={2.6} color="#FFFBF1" />}
        </View>
      </TouchableOpacity>
    );
  };

  // Two to a row, built as rows so an odd last tile stays half width.
  const rows: Interest[][] = [];
  for (let k = 0; k < INTERESTS.length; k += 2) rows.push(INTERESTS.slice(k, k + 2));

  return (
    <View style={[styles.grid, style]}>
      {rows.map(row => (
        <View key={row[0].id} style={styles.row}>
          {row.map(tile)}
          {row.length === 1 && <View style={[styles.tile, styles.spacer]} />}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  // A blank tile: the same padding and border as a tile, or the odd one out
  // gets a bigger share of the row.
  spacer: { backgroundColor: 'transparent', borderColor: 'transparent' },
  tile: {
    flex: 1,
    borderRadius: 18, padding: 14, gap: 12,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  tileOn: { borderWidth: 1.5 },
  tileIcon: {
    width: 42, height: 42, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surfaceAlt,
  },
  tileLabel: { fontSize: 15, fontWeight: '800', color: C.ink },
  tileDesc: { fontSize: 12, lineHeight: 16, color: C.inkMute, marginTop: 2 },
  check: {
    position: 'absolute', top: 12, right: 12,
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
});
