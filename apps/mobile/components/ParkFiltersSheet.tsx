import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { GlassButton } from '@/components/GlassButton';
import { YearRangeSlider } from '@/components/YearRangeSlider';
import { OptionRow, STATUS_ICONS, optionSheetStyles as o } from '@/components/MapDetailsSheet';
import { STATIC as C, useColors } from '@/lib/palette';
import { PARK_TYPE_ICONS, PARK_TYPES } from '@/lib/parkTypes';

// Explore's All parks filters (v2.1 redesign; Dan, Dec 5): a page sheet laid
// out like Map options (Apple Mail's Filters), in place of the old inline
// accordion of chips. Show (status, with counts), Park types, Regions,
// Activities and Topics. The long lists show a handful plus what you've
// picked, with "Show all" for the rest. Every change applies at once; the
// check closes it. The You page's journal uses it too, with Park types, Year
// and Regions only (Dan, Dec 24): every entry is a visit, so Show would say
// nothing, and activities and topics describe parks, not visits.

const PREVIEW = 6;

export interface StatusChoice { key: string; label: string; count: number }

interface Props {
  onClose: () => void;
  /** Show (status). Left out, the group is hidden. */
  statuses?: StatusChoice[];
  status?: string;
  onStatus?: (key: string) => void;
  /** Years: a line from the first to the last, with a handle at each end.
      Left out, or all in one year, hidden. */
  yearSpan?: { min: number; max: number; counts: Record<number, number> };
  /** The picked years, both included; null is every year. */
  yearRange?: [number, number] | null;
  onYearRange?: (range: [number, number] | null) => void;
  /** Hidden on a single-designation page, which has its type locked. */
  showParkTypes: boolean;
  enabledParkTypes: Set<string>;
  parkTypeCounts: Record<string, number>;
  onToggleParkType: (key: string) => void;
  onToggleAllParkTypes: () => void;
  regions: string[];
  /** Each region's count, shown beside it. */
  regionCounts?: Record<string, number>;
  pickedRegions: string[];
  onToggleRegion: (r: string) => void;
  onClearRegions: () => void;
  /** Activities and Topics. Left out, both are hidden. */
  activities?: string[];
  pickedActivities?: string[];
  onToggleActivity?: (a: string) => void;
  topics?: string[];
  pickedTopics?: string[];
  onToggleTopic?: (t: string) => void;
  listsLoading?: boolean;
  hasFilter: boolean;
  onReset: () => void;
}

/** A long list of choices: what you've picked first, then the most common, a few at a time. */
function LongList({ title, all, picked, onToggle, loading }: {
  title: string; all: string[]; picked: string[]; onToggle: (v: string) => void; loading: boolean;
}) {
  const T = useColors();
  const [expanded, setExpanded] = useState(false);
  const ordered = [...picked.filter(p => all.includes(p)), ...all.filter(a => !picked.includes(a))];
  const shown = expanded ? ordered : ordered.slice(0, Math.max(PREVIEW, picked.length));
  const more = ordered.length - shown.length;
  return (
    <View style={o.group}>
      <Text style={o.groupLabel}>{title}{picked.length ? ` · ${picked.length}` : ''}</Text>
      <View style={o.card}>
        {loading ? (
          <View style={o.row}><View style={o.rowBody}><Text style={[o.rowLabel, { color: C.inkMute }]}>Loading…</Text></View></View>
        ) : (
          <>
            {shown.map((v, i) => (
              <OptionRow key={v} label={v} checked={picked.includes(v)} onPress={() => onToggle(v)} first={i === 0} role="checkbox" />
            ))}
            {(more > 0 || expanded) && ordered.length > PREVIEW && (
              <TouchableOpacity onPress={() => setExpanded(e => !e)} activeOpacity={0.7} style={o.row} accessibilityRole="button">
                <View style={[o.rowBody, o.rowSep]}>
                  <Text style={[o.rowLabel, { color: T.primary, fontWeight: '600' }]}>
                    {expanded ? 'Show fewer' : `Show all ${ordered.length}`}
                  </Text>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={T.primary} />
                </View>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  );
}

export function ParkFiltersSheet(p: Props) {
  const T = useColors();
  const allOn = p.enabledParkTypes.size === PARK_TYPES.length;
  const typeTotal = Object.values(p.parkTypeCounts).reduce((a, b) => a + b, 0);
  const span = p.yearSpan && p.yearSpan.max > p.yearSpan.min ? p.yearSpan : null;
  const range: [number, number] | null = span ? (p.yearRange ?? [span.min, span.max]) : null;
  let rangeCount = 0;
  if (span && range) for (let y = range[0]; y <= range[1]; y++) rangeCount += span.counts[y] ?? 0;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={p.onClose}>
      {/* A modal is its own native root, so the year line's drag needs its
          own gesture root; the gesture handler's ScrollView lets the drag
          win over scrolling. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
      <ScrollView style={o.screen} contentContainerStyle={o.content} showsVerticalScrollIndicator={false}>
        <View style={o.header}>
          <View style={[o.headerSide, { alignItems: 'flex-start' }]}>
            {p.hasFilter && (
              <TouchableOpacity onPress={p.onReset} hitSlop={10} activeOpacity={0.6} accessibilityRole="button">
                <Text style={{ fontSize: 16, fontWeight: '600', color: T.accent }}>Reset</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={o.title}>Filters</Text>
          <View style={o.headerSide}>
            <GlassButton style={o.done} onPress={p.onClose} tintColor={T.primary} fallbackColor={T.primary} accessibilityLabel="Done">
              <Ionicons name="checkmark" size={24} color="#FFFBF1" />
            </GlassButton>
          </View>
        </View>

        {p.statuses && (
        <View style={o.group}>
          <Text style={o.groupLabel}>Show</Text>
          <View style={o.card}>
            {p.statuses.map((s, i) => {
              const ic = STATUS_ICONS[s.key] ?? { icon: 'ellipse-outline' as const };
              return (
                <OptionRow
                  key={s.key}
                  icon={ic.icon}
                  iconColor={ic.color ?? (C.ink as unknown as string)}
                  label={s.label}
                  count={s.count}
                  checked={s.key === p.status}
                  onPress={() => p.onStatus?.(s.key)}
                  first={i === 0}
                  role="radio"
                />
              );
            })}
          </View>
        </View>
        )}

        {p.showParkTypes && (
          <View style={o.group}>
            <Text style={o.groupLabel}>Park types</Text>
            <View style={o.card}>
              <OptionRow
                icon="layers-outline" iconColor={T.primary}
                label="All Park Areas" count={typeTotal}
                checked={allOn} onPress={p.onToggleAllParkTypes} first role="checkbox"
              />
              {PARK_TYPES.map(t => (
                <OptionRow
                  key={t.key}
                  icon={PARK_TYPE_ICONS[t.key] ?? 'location-outline'} iconColor={T.primary}
                  label={t.label} count={p.parkTypeCounts[t.key] ?? 0}
                  checked={p.enabledParkTypes.has(t.key)} onPress={() => p.onToggleParkType(t.key)}
                  first={false} role="checkbox"
                />
              ))}
            </View>
          </View>
        )}

        {span && range && (
          <View style={o.group}>
            <Text style={o.groupLabel}>Years</Text>
            <View style={[o.card, { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 }}>
                <Text style={[o.rowLabel, { fontWeight: '600' }]}>
                  {!p.yearRange ? 'Any year' : range[0] === range[1] ? `${range[0]}` : `${range[0]}–${range[1]}`}
                </Text>
                <Text style={o.count}>{rangeCount === 1 ? '1 visit' : `${rangeCount} visits`}</Text>
              </View>
              <YearRangeSlider
                min={span.min}
                max={span.max}
                value={range}
                onChange={(a, b) => p.onYearRange?.(a === span.min && b === span.max ? null : [a, b])}
              />
            </View>
          </View>
        )}

        <View style={o.group}>
          <Text style={o.groupLabel}>Regions</Text>
          <View style={o.card}>
            <OptionRow
              label="Anywhere" checked={p.pickedRegions.length === 0}
              onPress={p.onClearRegions} first role="radio"
            />
            {p.regions.map(r => (
              <OptionRow
                key={r}
                label={r} count={p.regionCounts?.[r]} checked={p.pickedRegions.includes(r)}
                onPress={() => p.onToggleRegion(r)} first={false} role="checkbox"
              />
            ))}
          </View>
        </View>

        {p.activities && p.onToggleActivity && (
          <LongList title="Activities" all={p.activities} picked={p.pickedActivities ?? []} onToggle={p.onToggleActivity} loading={!!p.listsLoading} />
        )}
        {p.topics && p.onToggleTopic && (
          <LongList title="Topics" all={p.topics} picked={p.pickedTopics ?? []} onToggle={p.onToggleTopic} loading={!!p.listsLoading} />
        )}
      </ScrollView>
      </GestureHandlerRootView>
    </Modal>
  );
}
