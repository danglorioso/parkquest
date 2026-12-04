import { StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { INTERESTS, type InterestId } from '@parkquest/types';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { STATIC as C, dyn } from '@/lib/palette';

// The six interest tiles (v3 redesign), two to a row: shared by the Interests
// sheet and onboarding.
export function InterestTiles({ picked, onToggle, style }: {
  picked: Set<InterestId>;
  onToggle: (id: InterestId) => void;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.grid, style]}>
      {INTERESTS.map(i => {
        const on = picked.has(i.id);
        return (
          <TouchableOpacity
            key={i.id}
            style={[styles.tile, on && styles.tileOn]}
            onPress={() => onToggle(i.id)}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
          >
            <View style={[styles.tileIcon, on && { backgroundColor: C.visited }]}>
              {isLineIconName(i.icon) && (
                <LineIcon name={i.icon} size={21} color={on ? '#FFFBF1' : C.inkSoft} />
              )}
            </View>
            <View>
              <Text style={styles.tileLabel}>{i.label}</Text>
              <Text style={styles.tileDesc}>{i.description}</Text>
            </View>
            <View style={[styles.check, on && styles.checkOn]}>
              {on && <LineIcon name="check" size={13} strokeWidth={2.6} color="#FFFBF1" />}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexBasis: '45%', flexGrow: 1,
    borderRadius: 18, padding: 14, gap: 12,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  tileOn: {
    borderWidth: 1.5, borderColor: C.visited,
    backgroundColor: dyn('rgba(47,122,74,0.09)', 'rgba(79,167,108,0.14)'),
  },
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
  checkOn: { backgroundColor: C.visited, borderColor: C.visited },
});
