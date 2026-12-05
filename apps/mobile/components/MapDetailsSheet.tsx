import { Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C, useColors } from '@/lib/palette';
import { PARK_TYPES } from '@/lib/parkTypes';

// Map options (v3 redesign; was "Map Details"): how the map is displayed, in
// one native page sheet opened from the sliders button at the top of the
// map's right-hand controls. Laid out like Apple Mail's Filters (Dan, Dec 5):
// a centered title with a round check to finish, plain group headings, and
// rounded cards of tall rows with a colored icon and a checkmark.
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

// Each choice's icon and its color.
const STATUS_ICONS: Record<string, { icon: keyof typeof Ionicons.glyphMap; color?: string }> = {
  all:        { icon: 'map-outline' },
  visited:    { icon: 'checkmark-circle', color: C.visited as unknown as string },
  bucketList: { icon: 'bookmark', color: C.bucket as unknown as string },
  notVisited: { icon: 'ellipse-outline', color: '#9A938A' },
};
const TYPE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  national_park: 'star', historical_park: 'business-outline', monument: 'flag-outline',
  historic_site: 'home-outline', preserve: 'leaf-outline', recreation_area: 'boat-outline',
  seashore: 'water-outline',
};

function Row({ icon, iconColor, label, count, checked, onPress, first, role }: {
  icon: keyof typeof Ionicons.glyphMap; iconColor: string; label: string; count?: number;
  checked: boolean; onPress: () => void; first: boolean; role: 'radio' | 'checkbox';
}) {
  const T = useColors();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={styles.row}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected: checked } : { checked }}
    >
      <View style={styles.iconSlot}><Ionicons name={icon} size={21} color={iconColor} /></View>
      <View style={[styles.rowBody, !first && styles.rowSep]}>
        <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
        {count != null && <Text style={styles.count}>{count}</Text>}
        <View style={styles.checkSlot}>
          {checked && <Ionicons name="checkmark" size={21} color={T.primary} />}
        </View>
      </View>
    </TouchableOpacity>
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
          <View style={styles.headerSide} />
          <Text style={styles.title}>Map options</Text>
          <View style={styles.headerSide}>
            <GlassButton
              style={styles.done}
              onPress={onClose}
              tintColor={T.primary}
              fallbackColor={T.primary}
              accessibilityLabel="Done"
            >
              <Ionicons name="checkmark" size={24} color="#FFFBF1" />
            </GlassButton>
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupLabel}>Show</Text>
          <View style={styles.card}>
            {statusOptions.map((s, i) => {
              const ic = STATUS_ICONS[s.key] ?? { icon: 'ellipse-outline' as const };
              return (
                <Row
                  key={s.key}
                  icon={ic.icon}
                  iconColor={ic.color ?? (C.ink as unknown as string)}
                  label={s.label}
                  count={s.count}
                  checked={s.key === activeStatus}
                  onPress={() => onSelectStatus(s.key)}
                  first={i === 0}
                  role="radio"
                />
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupLabel}>Park types</Text>
          <View style={styles.card}>
            <Row
              icon="layers-outline"
              iconColor={T.primary}
              label="All Park Areas"
              count={total}
              checked={allOn}
              onPress={onToggleAllParkTypes}
              first
              role="checkbox"
            />
            {PARK_TYPES.map(t => (
              <Row
                key={t.key}
                icon={TYPE_ICONS[t.key] ?? 'location-outline'}
                iconColor={T.primary}
                label={t.label}
                count={parkTypeCounts[t.key] ?? 0}
                checked={enabledParkTypes.has(t.key)}
                onPress={() => onToggleParkType(t.key)}
                first={false}
                role="checkbox"
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupLabel}>Labels</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.iconSlot}><Ionicons name="text-outline" size={20} color={T.primary} /></View>
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>Show park names</Text>
                <Switch value={labelsEnabled} onValueChange={onLabelsEnabledChange} trackColor={{ true: T.primary }} />
              </View>
            </View>
            <View style={[styles.row, { opacity: labelsEnabled ? 1 : 0.4 }]}>
              <View style={styles.iconSlot}><Text style={styles.aSmall}>A</Text></View>
              <View style={[styles.rowBody, styles.rowSep, styles.sliderBody]}>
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
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 40, gap: 26 },
  header: { flexDirection: 'row', alignItems: 'center' },
  headerSide: { width: 52, alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '700', color: C.ink },
  done: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 10 },
  groupLabel: { paddingHorizontal: 18, fontSize: 17, fontWeight: '600', color: C.inkMute },
  card: { borderRadius: 26, backgroundColor: C.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: 18 },
  iconSlot: { width: 30, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  // The divider starts after the icon, as in Mail.
  rowBody: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 15, paddingRight: 18, minHeight: 54,
  },
  rowSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.hairline },
  rowLabel: { flex: 1, fontSize: 17, color: C.ink },
  count: { fontSize: 15, color: C.inkMute, fontVariant: ['tabular-nums'] },
  checkSlot: { width: 22, alignItems: 'center' },
  sliderBody: { paddingVertical: 10 },
  slider: { flex: 1, height: 32 },
  aSmall: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  aLarge: { fontSize: 20, fontWeight: '600', color: C.inkMute },
});
