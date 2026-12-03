import { Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { GlassIconBg } from '@/components/GlassIconBg';
import { LineIcon } from '@/components/LineIcon';
import { STATIC as C, useColors } from '@/lib/palette';
import { PARK_TYPES } from '@/lib/parkTypes';

// Map options (v3 redesign; was "Map Details"): how the map is displayed, in
// one native page sheet opened from the sliders button at the top of the
// map's right-hand controls.
// - Status: one of All / Visited / Bucket list / To go, each with its count
//   (counted within the park types shown) and a checkmark on the current one.
// - Park types: any combination with counts. "All Park Areas" turns every
//   type on; at least one type always stays on (the map handles that).
// - Labels: Show park names, and the label size.

export interface StatusOption { key: string; dot: string; label: string; count: number }

interface Props {
  onClose: () => void;
  statusOptions: StatusOption[];
  activeStatus: string;
  onSelectStatus: (key: string) => void;
  enabledParkTypes: Set<string>;
  parkTypeCounts: Record<string, number>;
  onToggleParkType: (key: string) => void;
  onToggleAllParkTypes: () => void;
  labelsEnabled: boolean;
  onLabelsEnabledChange: (v: boolean) => void;
  labelFontSize: number;
  onLabelFontSizeChange: (v: number) => void;
  labelFontMin: number;
  labelFontMax: number;
}

function Checkbox({ on, color }: { on: boolean; color: string }) {
  return (
    <View style={[styles.box, on && { backgroundColor: color, borderColor: color }]}>
      {on && <LineIcon name="check" size={14} strokeWidth={2.6} color="#FFFBF1" />}
    </View>
  );
}

export function MapDetailsSheet({
  onClose,
  statusOptions, activeStatus, onSelectStatus,
  enabledParkTypes, parkTypeCounts, onToggleParkType, onToggleAllParkTypes,
  labelsEnabled, onLabelsEnabledChange, labelFontSize, onLabelFontSizeChange, labelFontMin, labelFontMax,
}: Props) {
  const T = useColors();
  const allOn = enabledParkTypes.size === PARK_TYPES.length;
  const total = Object.values(parkTypeCounts).reduce((a, b) => a + b, 0);

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Map options</Text>
          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityLabel="Close">
            <GlassIconBg />
            <LineIcon name="x" size={20} color={C.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupLabel}>Status</Text>
          <View style={styles.card}>
            {statusOptions.map((s, i) => {
              const active = s.key === activeStatus;
              return (
                <TouchableOpacity
                  key={s.key}
                  onPress={() => onSelectStatus(s.key)}
                  activeOpacity={0.7}
                  style={[styles.row, i > 0 && styles.rowSep]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <View style={[styles.dot, { backgroundColor: s.dot }]} />
                  <Text style={[styles.rowLabel, active && styles.rowLabelOn]}>{s.label}</Text>
                  <Text style={styles.count}>{s.count}</Text>
                  <View style={styles.checkSlot}>
                    {active && <Ionicons name="checkmark" size={18} color={T.primary} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <View style={styles.groupHead}>
            <Text style={styles.groupLabel}>Park types</Text>
            <Text style={styles.groupHint}>Pick any</Text>
          </View>
          <View style={styles.card}>
            <TouchableOpacity
              onPress={onToggleAllParkTypes}
              activeOpacity={0.7}
              style={styles.row}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allOn }}
            >
              <Checkbox on={allOn} color={T.primary} />
              <Text style={[styles.rowLabel, allOn && styles.rowLabelOn]}>All Park Areas</Text>
              <Text style={styles.count}>{total}</Text>
            </TouchableOpacity>
            {PARK_TYPES.map(t => {
              const on = enabledParkTypes.has(t.key);
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => onToggleParkType(t.key)}
                  activeOpacity={0.7}
                  style={[styles.row, styles.rowSep]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                >
                  <Checkbox on={on} color={T.primary} />
                  <Text style={[styles.rowLabel, on && styles.rowLabelOn]}>{t.label}</Text>
                  <Text style={styles.count}>{parkTypeCounts[t.key] ?? 0}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupLabel}>Labels</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.rowLabel, styles.rowLabelOn]}>Show park names</Text>
              <Switch value={labelsEnabled} onValueChange={onLabelsEnabledChange} trackColor={{ true: T.primary }} />
            </View>
            <View style={[styles.row, styles.rowSep, styles.sliderRow, { opacity: labelsEnabled ? 1 : 0.4 }]}>
              <Text style={styles.aSmall}>A</Text>
              <Slider
                style={styles.slider}
                minimumValue={labelFontMin}
                maximumValue={labelFontMax}
                step={0.5}
                value={labelFontSize}
                onValueChange={onLabelFontSizeChange}
                disabled={!labelsEnabled}
                minimumTrackTintColor={T.primary}
                accessibilityLabel="Label size"
              />
              <Text style={styles.aLarge}>A</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 40, gap: 22 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  close: {
    width: 38, height: 38, borderRadius: 19, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  group: { gap: 8 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  groupLabel: { paddingHorizontal: 6, fontSize: 13, fontWeight: '700', color: C.inkMute },
  groupHint: { paddingHorizontal: 6, fontSize: 12, color: C.inkMute },
  card: {
    borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 13, paddingHorizontal: 16,
  },
  rowSep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '500', color: C.inkSoft },
  rowLabelOn: { fontWeight: '700', color: C.ink },
  count: { fontSize: 14, color: C.inkMute, fontVariant: ['tabular-nums'] },
  checkSlot: { width: 18, alignItems: 'center' },
  box: {
    width: 22, height: 22, borderRadius: 7,
    borderWidth: 1.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  sliderRow: { paddingTop: 12, paddingBottom: 16 },
  slider: { flex: 1, height: 28 },
  aSmall: { fontSize: 12, color: C.inkMute },
  aLarge: { fontSize: 19, color: C.inkMute },
});
