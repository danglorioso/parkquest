import {
  Animated, DeviceEventEmitter, Easing, FlatList, Keyboard, Linking, Platform, Pressable,
  ScrollView, StyleSheet, TextInput, TouchableOpacity, View, useColorScheme,
  type ColorValue,
} from 'react-native';
import { Text } from '@/components/Text';
// expo-image, not RN Image: the offline download prefetches park photos into
// expo-image's disk cache — RN's core Image uses a separate URL cache and
// would re-download every cover from the network on each cold open.
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useScrollToTop } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useAuth, useUser } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { PARK_TYPE_ICONS, PARK_TYPES } from '@/lib/parkTypes';
import { DEFAULT_PARK_TYPES, getDefaultParkTypes } from '@/lib/settings';
import * as Location from 'expo-location';
import { fullStateName, statesLabel } from '@/lib/stateNames';
import { consumeParkFilterIntent } from '@/lib/parkFilterIntent';
import { REGIONS } from '@/lib/regions';
import { STATIC as C, useColors } from '@/lib/palette';
import { parkGradient } from '@/lib/parkColors';
import { ColumnWidthContext, useContentWidth, useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { EXPLORE_RAIL_PAD, EXPLORE_RAIL_W, useExploreRail, useLargeText } from '@/lib/responsive';
import { TopFade } from '@/components/TopFade';
import { ExploreTop } from '@/components/ExploreTop';
import { ExploreSections } from '@/components/ExploreSections';
import { ExploreFillPassport, ExploreMore } from '@/components/ExploreMore';
import { ParkFiltersSheet } from '@/components/ParkFiltersSheet';
import { loadOfflineParks, saveOfflineParks } from '@/lib/offlineParks';
import { loadPassportCache, savePassportCache } from '@/lib/passportCache';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useIsOnline } from '@/lib/network';
import { npsImage } from '@/lib/npsImage';
import { distanceMiles } from '@/lib/location';
import { useDistanceUnit } from '@/lib/distance';
import { fmtMilesAway, type DistanceUnit } from '@parkquest/types';
import { ensureLocationPermission } from '@/lib/locationPrimer';
import { GlassButton } from '@/components/GlassButton';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const CARD_GAP = 14;
const H_PAD = 16;

// ── Types ─────────────────────────────────────────────────────────────────────

interface Park {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  image_url: string | null;
  latitude: string | null;
  longitude: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

interface Visit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
}

type ParkStatus = 'visited' | 'bucketList' | 'notVisited';
type StatusFilter = 'all' | 'visited' | 'bucketList' | 'notVisited';
type SortBy = 'closest' | 'az' | 'za';

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_FILTERS: Array<{ key: StatusFilter; label: string; color: ColorValue }> = [
  { key: 'all',        label: 'All',         color: C.ink },
  { key: 'visited',    label: 'Visited',     color: C.visited },
  { key: 'bucketList', label: 'Bucket list', color: C.bucket },
  { key: 'notVisited', label: 'To explore',  color: C.inkMute },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function gradientColors(code: string): [string, string] {
  const g = parkGradient(code);
  return [g[0], g[1]];
}

function parkStatus(code: string, visits: Visit[]): ParkStatus {
  const pv = visits.filter(v => v.park_code === code);
  if (pv.some(v => !v.is_bucket_list && v.visited_date)) return 'visited';
  if (pv.some(v => v.is_bucket_list)) return 'bucketList';
  return 'notVisited';
}

function parkDistance(park: Park, loc: { lat: number; lng: number } | null): number | null {
  if (!loc || !park.latitude || !park.longitude) return null;
  return distanceMiles(loc.lat, loc.lng, parseFloat(park.latitude), parseFloat(park.longitude));
}

function formatDistance(mi: number, unit: DistanceUnit): string {
  return fmtMilesAway(mi, unit);
}

async function apiFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ── Skeleton card ─────────────────────────────────────────────────────────────

function SkeletonCard() {
  const [g1, g2] = ['#1F3D2E', '#2F7A4A'];
  return (
    <View style={[styles.card, { flex: 1 }]}>
      <View style={[styles.cardImg, { backgroundColor: g1 }]} />
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 7 }}>
        <View style={{ width: 40, height: 8, borderRadius: 4, backgroundColor: C.surfaceAlt }} />
        <View style={{ width: '80%', height: 13, borderRadius: 5, backgroundColor: C.surfaceAlt }} />
        <View style={{ width: '100%', height: 10, borderRadius: 4, backgroundColor: C.surfaceAlt }} />
        <View style={{ width: '60%', height: 10, borderRadius: 4, backgroundColor: C.surfaceAlt }} />
      </View>
    </View>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ParkStatus }) {
  if (status === 'notVisited') return null;
  return (
    <View style={[styles.statusBadge, {
      backgroundColor: status === 'visited' ? C.visited : C.bucket,
    }]}>
      <Ionicons
        name={status === 'visited' ? 'checkmark' : 'bookmark'}
        size={13} color="#FFFBF1"
      />
    </View>
  );
}

// ── Park card ─────────────────────────────────────────────────────────────────

// Cards above the fold should win the image-fetch queue over ones the user
// hasn't scrolled to yet — expo-image's underlying downloader (SDWebImage/
// Glide) serves 'high' priority requests before 'low' ones regardless of
// render order, so without this the last row of the initial batch can finish
// before the first.
const PRIORITY_CUTOFF = 10;
function imagePriority(index: number): 'high' | 'low' {
  return index < PRIORITY_CUTOFF ? 'high' : 'low';
}

function ParkCard({
  park, status, descLines = 2, onTitleLayout, distance, priority = 'high',
}: { park: Park; status: ParkStatus; descLines?: number; onTitleLayout?: (lines: number) => void; distance?: number | null; priority?: 'high' | 'low' }) {
  const router = useRouter();
  const { primary } = useColors();
  const unit = useDistanceUnit();
  const [imgFailed, setImgFailed] = useState(false);
  const [g1] = gradientColors(park.park_code);
  // Every state; codes when the line is tight, tighter still beside a
  // distance (lib/stateNames.ts).
  const stateText = statesLabel(park.states, distance != null ? 12 : 22);

  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={() => router.push({
        pathname: '/park/[id]',
        params: { id: park.park_code, name: park.name, states: park.states, imageUrl: park.image_url ?? '' },
      } as never)}
      style={[styles.card, { flex: 1 }, park.is_national_park && [styles.npCard, { borderColor: primary }]]}
      activeOpacity={0.85}
    >
      <View style={[styles.cardImg, { backgroundColor: g1 }]}>
        {park.image_url && !imgFailed && (
          <Image
            source={{ uri: npsImage(park.image_url) }}
            style={StyleSheet.absoluteFill as any}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
            priority={priority}
            onError={() => setImgFailed(true)}
          />
        )}
        <View style={styles.cardImgOverlay} />
        <StatusBadge status={status} />
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 }}>
        {/* Long state names fall back to the two-letter code when the
            distance shares the line — "New Hampshire" + "2333 mi" can't
            both fit a half-width card. flex keeps them from ever
            overlapping regardless. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
          <Text style={[styles.cardState, { marginBottom: 0, flexShrink: 1 }]} numberOfLines={1}>
            {stateText}
          </Text>
          {distance != null && (
            <Text style={[styles.cardState, { marginBottom: 0, flexShrink: 0 }]} numberOfLines={1}>{formatDistance(distance, unit)}</Text>
          )}
        </View>
        <Text
          style={styles.cardName}
          numberOfLines={2}
          onTextLayout={onTitleLayout ? (e) => onTitleLayout(e.nativeEvent.lines.length) : undefined}
        >
          {park.name}
        </Text>
        {park.description ? (
          <Text style={styles.cardDesc} numberOfLines={descLines}>{park.description}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// Grid row of two cards. Cards stretch to equal height, so a title that wraps
// to 2 lines on one side leaves spare height on the other — give that side's
// description the extra line instead of truncating it needlessly.
function ParkCardRow({
  left, right, visits, userLocation, startIndex,
}: { left: Park; right: Park | null; visits: Visit[]; userLocation: { lat: number; lng: number } | null; startIndex: number }) {
  const [leftTitleLines, setLeftTitleLines] = useState(1);
  const [rightTitleLines, setRightTitleLines] = useState(1);
  const maxTitleLines = Math.max(leftTitleLines, rightTitleLines);

  return (
    <View style={styles.rowWrap}>
      <ParkCard
        park={left}
        status={parkStatus(left.park_code, visits)}
        descLines={2 + (maxTitleLines - leftTitleLines)}
        onTitleLayout={setLeftTitleLines}
        distance={parkDistance(left, userLocation)}
        priority={imagePriority(startIndex)}
      />
      {right
        ? (
          <ParkCard
            park={right}
            status={parkStatus(right.park_code, visits)}
            descLines={2 + (maxTitleLines - rightTitleLines)}
            onTitleLayout={setRightTitleLines}
            distance={parkDistance(right, userLocation)}
            priority={imagePriority(startIndex + 1)}
          />
        )
        : <View style={{ flex: 1 }} />
      }
    </View>
  );
}

function ParkListRow({
  park, status, visitCount, distance, priority = 'high',
}: { park: Park; status: ParkStatus; visitCount: number; distance?: number | null; priority?: 'high' | 'low' }) {
  const router = useRouter();
  const { primary } = useColors();
  const unit = useDistanceUnit();
  const [imgFailed, setImgFailed] = useState(false);
  const [g1] = gradientColors(park.park_code);
  const statusLine =
    status === 'visited'    ? `Visited · ${visitCount} ${visitCount === 1 ? 'trip' : 'trips'}` :
    status === 'bucketList' ? 'On bucket list' :
    distance != null        ? formatDistance(distance, unit) :
    null;
  const statusColor =
    status === 'visited'    ? C.visited :
    status === 'bucketList' ? C.bucket  :
    C.inkMute;

  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={() => router.push({
        pathname: '/park/[id]',
        params: { id: park.park_code, name: park.name, states: park.states, imageUrl: park.image_url ?? '' },
      } as never)}
      style={[styles.listCard, park.is_national_park && [styles.npCard, { borderColor: primary }]]}
      activeOpacity={0.85}
    >
      <View style={[styles.listCardImg, { backgroundColor: g1 }]}>
        {park.image_url && !imgFailed && (
          <Image
            source={{ uri: npsImage(park.image_url) }}
            style={StyleSheet.absoluteFill as any}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
            priority={priority}
            onError={() => setImgFailed(true)}
          />
        )}
        <View style={styles.cardImgOverlay} />
        <StatusBadge status={status} />
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 1 }}>
          <Text style={[styles.cardState, { flexShrink: 1 }]} numberOfLines={1}>{statesLabel(park.states, statusLine ? 26 : 40)}</Text>
          {statusLine && (
            <Text style={[styles.cardState, { color: statusColor, fontWeight: '600' }]} numberOfLines={1}>
              {statusLine}
            </Text>
          )}
        </View>
        <Text style={styles.cardName} numberOfLines={2}>{park.name}</Text>
        {park.description ? (
          <Text style={styles.cardDesc} numberOfLines={4}>{park.description}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// ── Designation carousel ──────────────────────────────────────────────────────

// Top-of-page entry point into a single-designation view of the all-parks
// list — tapping a row pushes /parks/designation/[key], a scoped copy of
// this same screen (see ParksScreen's onlyType prop) rather than just
// toggling the filter in place.
// v2.1 redesign (Dan, Dec 5): the Map options rows: an icon, the name, a quiet
// count and a chevron, with the divider starting after the icon.
function DesignationRow({
  typeKey, label, count, onPress, isFirst,
}: { typeKey: string; label: string; count: number; onPress: () => void; isFirst: boolean }) {
  const { primary } = useColors();
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} activeOpacity={0.7} style={styles.designationRow}>
      <View style={styles.designationIcon}>
        <Ionicons name={PARK_TYPE_ICONS[typeKey] ?? 'location-outline'} size={20} color={primary} />
      </View>
      <View style={[styles.designationBody, !isFirst && styles.designationRowDivider]}>
        <Text style={styles.designationRowLabel} numberOfLines={3}>{label}</Text>
        <Text style={styles.designationRowCount}>{count}</Text>
        <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
      </View>
    </TouchableOpacity>
  );
}

function DesignationCarousel({
  parkTypeCounts, onSelect,
}: { parkTypeCounts: Record<string, number>; onSelect: (key: string) => void }) {
  return (
    <View style={styles.designationList}>
      {PARK_TYPES.map((t, i) => (
        <DesignationRow
          key={t.key}
          typeKey={t.key}
          label={t.label}
          count={parkTypeCounts[t.key] ?? 0}
          onPress={() => onSelect(t.key)}
          isFirst={i === 0}
        />
      ))}
    </View>
  );
}

// ── Filter panel ──────────────────────────────────────────────────────────────


function Chip({
  label, active, dot, onPress,
}: { label: string; active: boolean; dot?: ColorValue; onPress: () => void }) {
  const { primary } = useColors();
  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={onPress} activeOpacity={0.7}
      style={[styles.pill, active && [styles.pillActive, { backgroundColor: primary, borderColor: primary }]]}
    >
      {dot ? <View style={[styles.pillDot, { backgroundColor: dot }]} /> : null}
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { primary } = useColors();
  return (
    <View style={[styles.activeChip, { borderColor: primary }]}>
      <Text style={[styles.activeChipText, { color: primary }]} numberOfLines={1}>{label}</Text>
      <TouchableOpacity onPress={onRemove} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} accessibilityRole="button" accessibilityLabel={`Remove ${label} filter`}>
        <Ionicons name="close" size={11} color={primary} />
      </TouchableOpacity>
    </View>
  );
}

// Accordion body for the filter sections. LayoutAnimation can't animate child
// mounts under Fabric, so `{open && children}` snapped — instead children stay
// permanently mounted inside a clipped view whose height animates between 0
// and the content's measured natural height (the park page Section pattern).
// Layout captures are ignored mid-animation: a shrinking/growing clip ancestor
// propagates transient constraints down and would corrupt the measured height.
function Collapsible({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [contentH, setContentH] = useState(0);
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const animating = useRef(false);
  const prevOpen = useRef(open);

  useEffect(() => {
    if (prevOpen.current === open) return;
    prevOpen.current = open;
    animating.current = true;
    Animated.timing(anim, { toValue: open ? 1 : 0, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: false })
      .start(() => { animating.current = false; });
  }, [open, anim]);

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={{
        overflow: 'hidden',
        opacity: anim,
        height: contentH ? anim.interpolate({ inputRange: [0, 1], outputRange: [0, contentH] }) : open ? undefined : 0,
      }}
    >
      <View
        onLayout={e => {
          const h = e.nativeEvent.layout.height;
          if (!animating.current && h > 0 && h !== contentH) setContentH(h);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

const SORT_OPTIONS: Array<{ key: SortBy; label: string; icon: string }> = [
  { key: 'closest', label: 'Nearest',  icon: 'location.fill' },
  { key: 'az',      label: 'A to Z',   icon: 'arrow.up' },
  { key: 'za',      label: 'Z to A',   icon: 'arrow.down' },
];

function FilterBar({
  statusFilter, onStatusFilter, statusCounts,
  regionFilters, onRegionToggle, onClearRegions,
  activityFilters, onActivityToggle,
  topicFilters, onTopicToggle,
  allActivities, allTopics, filtersLoading,
  hasFilter, onReset,
  sortBy, onSortChange,
  enabledParkTypes, parkTypeCounts, onToggleParkType, onToggleAllParkTypes,
  showParkTypeMenu = true,
}: {
  statusFilter: StatusFilter; onStatusFilter: (s: StatusFilter) => void;
  statusCounts: Record<StatusFilter, number>;
  regionFilters: string[]; onRegionToggle: (r: string) => void; onClearRegions: () => void;
  activityFilters: string[]; onActivityToggle: (a: string) => void;
  topicFilters: string[]; onTopicToggle: (t: string) => void;
  allActivities: string[]; allTopics: string[]; filtersLoading: boolean;
  hasFilter: boolean; onReset: () => void;
  sortBy: SortBy; onSortChange: (s: SortBy) => void;
  enabledParkTypes: Set<string>; parkTypeCounts: Record<string, number>;
  onToggleParkType: (key: string) => void; onToggleAllParkTypes: () => void;
  showParkTypeMenu?: boolean;
}) {
  // Everything but sorting lives in a Map options–style sheet (Dan, Dec 5;
  // it was an inline accordion of chips).
  const [open, setOpen] = useState(false);
  const { primary, accent } = useColors();
  const menuInk = useColorScheme() === 'dark' ? '#FFFBF1' : '#26231C';

  const activeCount =
    (statusFilter !== 'all' ? 1 : 0) +
    regionFilters.length +
    activityFilters.length +
    topicFilters.length;

  // Which park types are showing, on its own pill so it's never hidden away.
  const typeLabel = enabledParkTypes.size === PARK_TYPES.length
    ? 'All Park Areas'
    : enabledParkTypes.size === 1
      ? (PARK_TYPES.find(t => enabledParkTypes.has(t.key))?.label ?? '1 park type')
      : `${enabledParkTypes.size} park types`;

  return (
    <View style={styles.filterWrap}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {/* Liquid Glass pills with 15pt labels (Dan, Dec 11: 13 was hard to
            read). The Filters pill is just its icon, as tall as the others;
            with filters on, it's tinted the primary color. */}
        <GlassButton
          style={[styles.filterToggle, styles.filterIconOnly, activeCount > 0 && { backgroundColor: primary, borderColor: primary }]}
          radius={FILTER_PILL_H / 2}
          tintColor={activeCount > 0 ? primary : undefined}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={activeCount ? `Filters, ${activeCount} on` : 'Filters'}
        >
          <View style={styles.filterIcon}>
            <Ionicons name="options-outline" size={19} color={activeCount > 0 ? C.onPrimary : C.inkSoft} />
          </View>
          {activeCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={[styles.filterBadgeText, { color: primary }]}>{activeCount}</Text>
            </View>
          )}
        </GlassButton>

        {showParkTypeMenu && (
          <GlassButton
            style={[styles.filterToggle, { flexShrink: 1 }]}
            radius={FILTER_PILL_H / 2}
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Park types: ${typeLabel}`}
          >
            <Text style={styles.filterToggleText} numberOfLines={1}>{typeLabel}</Text>
            <Ionicons name="chevron-down" size={15} color={C.inkMute} />
          </GlassButton>
        )}

        <View style={{ flex: 1 }} />

        <MenuView
          onPressAction={({ nativeEvent }) => onSortChange(nativeEvent.event as SortBy)}
          actions={SORT_OPTIONS.map(o => ({
            // imageColor explicit for the same reason as the grid/list menu below —
            // the menu lib's new-arch bridge tints unset icons transparent.
            id: o.key, title: o.label, image: o.icon, imageColor: menuInk, state: sortBy === o.key ? 'on' : 'off',
          }))}
        >
          <GlassButton style={styles.filterToggle} radius={FILTER_PILL_H / 2}>
            <Ionicons name="swap-vertical-outline" size={17} color={C.inkSoft} />
            <Text style={styles.filterToggleText}>
              {SORT_OPTIONS.find(o => o.key === sortBy)?.label}
            </Text>
          </GlassButton>
        </MenuView>
      </View>

      {/* What's on, each removable here without opening the sheet. */}
      {activeCount > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 8 }}
          contentContainerStyle={{ gap: 6, paddingHorizontal: 2, alignItems: 'center' }}
        >
          {statusFilter !== 'all' && (
            <ActiveChip
              label={STATUS_FILTERS.find(f => f.key === statusFilter)?.label ?? statusFilter}
              onRemove={() => onStatusFilter('all')}
            />
          )}
          {regionFilters.map(r => (
            <ActiveChip key={r} label={r} onRemove={() => onRegionToggle(r)} />
          ))}
          {activityFilters.map(a => (
            <ActiveChip key={a} label={a} onRemove={() => onActivityToggle(a)} />
          ))}
          {topicFilters.map(t => (
            <ActiveChip key={t} label={t} onRemove={() => onTopicToggle(t)} />
          ))}
          {hasFilter && (
            <TouchableOpacity accessibilityRole="button" onPress={onReset} activeOpacity={0.7} style={styles.pillReset}>
              <Text style={[styles.pillResetText, { color: accent }]}>Reset</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      {open && (
        <ParkFiltersSheet
          onClose={() => setOpen(false)}
          statuses={STATUS_FILTERS.map(f => ({ key: f.key, label: f.key === 'all' ? 'All parks' : f.label, count: statusCounts[f.key] }))}
          status={statusFilter}
          onStatus={k => onStatusFilter(k as StatusFilter)}
          showParkTypes={showParkTypeMenu}
          enabledParkTypes={enabledParkTypes}
          parkTypeCounts={parkTypeCounts}
          onToggleParkType={onToggleParkType}
          onToggleAllParkTypes={onToggleAllParkTypes}
          regions={REGIONS.map(r => r.label)}
          pickedRegions={regionFilters}
          onToggleRegion={onRegionToggle}
          onClearRegions={onClearRegions}
          activities={allActivities}
          pickedActivities={activityFilters}
          onToggleActivity={onActivityToggle}
          topics={allTopics}
          pickedTopics={topicFilters}
          onToggleTopic={onTopicToggle}
          listsLoading={filtersLoading}
          hasFilter={hasFilter}
          onReset={onReset}
        />
      )}
    </View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

export function ParksScreen({ onlyType }: { onlyType?: string } = {}) {
  const { getToken } = useAuth();
  // Visits are saved for this account too, so a visit stamped with no signal
  // can say which number it is (lib/outbox.ts, Log a visit's queueOffline).
  const { user } = useUser();
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  const router = useRouter();
  const { primary, accent } = useColors();
  const tabBarSpace = useTabBarSpace();
  // useSafeAreaInsets() reads 0 for a frame (or more) before the safe-area
  // context's real measurement lands — worse, and for longer, on a freshly
  // PUSHED screen (e.g. the /parks/designation/[key] route) than on a tab
  // switch, which previously painted the header under the notch/Dynamic
  // Island for up to ~1s before jumping into place. initialWindowMetrics is
  // a per-device constant seeded synchronously at app boot, so it's correct
  // from this component's very first render — fall back to it whenever the
  // live hook hasn't caught up yet, and use that (not a raw SafeAreaView) to
  // pad the screen so there's never a wrong-then-correct frame to see.
  // useTopInset() does that fallback.
  const topInset = useTopInset();
  // Menu icon tint — see the imageColor note on the view-toggle MenuView.
  const menuInk = useColorScheme() === 'dark' ? '#FFFBF1' : '#26231C';

  const [parks,   setParks]   = useState<Park[]>([]);
  const [visits,  setVisits]  = useState<Visit[]>([]);
  // The first load has finished, visits included. The offline cache can paint
  // the parks (and clear loading) before visits arrive, and Explore's top
  // card would say 0 of 64 until they did.
  const [firstLoadDone, setFirstLoadDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(false);
  const [query,   setQuery]   = useState('');
  const [statusFilter,  setStatusFilter]  = useState<StatusFilter>('all');
  // Nearest once location is allowed (checked on focus below); A to Z until
  // then, so the menu never says Nearest over an alphabetical list.
  const [sortBy, setSortBy] = useState<SortBy>('az');
  const pickedSortRef = useRef(false);
  // Starts as the default (National Parks), then swaps to whatever the
  // user's set in Profile → Appearance once that async read resolves (same
  // setting the map tab reads — see lib/settings' getDefaultParkTypes).
  const [enabledParkTypes, setEnabledParkTypes] = useState<Set<string>>(
    () => new Set(onlyType ? [onlyType] : DEFAULT_PARK_TYPES)
  );
  useEffect(() => {
    if (onlyType) return; // locked to one designation — ignore the saved default
    getDefaultParkTypes().then(keys => setEnabledParkTypes(new Set(keys)));
  }, [onlyType]);
  const [regionFilters, setRegionFilters] = useState<string[]>([]);
  const [activityFilters, setActivityFilters] = useState<string[]>([]);
  const [topicFilters,    setTopicFilters]    = useState<string[]>([]);
  const [activitiesMap, setActivitiesMap] = useState<Record<string, string[]>>({});
  const [topicsMap,     setTopicsMap]     = useState<Record<string, string[]>>({});
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  // Two-up cards split park names mid-word at the larger text sizes, so the
  // grid shows one card a row there.
  const largeText = useLargeText();
  const [designationOpen, setDesignationOpen] = useState(true);
  const [showViewMenu, setShowViewMenu] = useState(false);
  const [offlineFetchedAt, setOfflineFetchedAt] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const isOnline = useIsOnline();
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [viewMode]);

  // Coming back to Explore (from a collection, a park…) keeps your place
  // (Dan, Dec 5: it came back at the top). Where you were is kept when you
  // leave, and put back on return if the list came back anywhere else.
  const scrollYRef = useRef(0);
  const leftAtRef = useRef<number | null>(null);
  const focusedAtRef = useRef(0);
  // A second tap on the Explore tab scrolls to the top (iOS's own version is
  // off; see the tab layout). One that arrives as Explore reappears isn't a
  // tap, so it's ignored.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('parksTabPress', () => {
      if (Date.now() - focusedAtRef.current < 800) return;
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);
  useFocusEffect(useCallback(() => {
    focusedAtRef.current = Date.now();
    const y = leftAtRef.current;
    if (y != null && y > 0) {
      const restore = () => {
        if (Math.abs(scrollYRef.current - y) > 4) flatListRef.current?.scrollToOffset({ offset: y, animated: false });
      };
      requestAnimationFrame(restore);
      // Once more after the focus reload settles.
      const t = setTimeout(restore, 350);
      return () => { clearTimeout(t); leftAtRef.current = scrollYRef.current; };
    }
    return () => { leftAtRef.current = scrollYRef.current; };
  }, []));

  const loadData = useCallback(async () => {
    const tok = await getToken();
    setError(false);
    const isFirstLoad = !hasLoadedRef.current;
    if (isFirstLoad) setLoading(true);

    // Paint whatever's already downloaded instantly instead of blocking on the
    // network — the live fetch below still runs and replaces it once it lands.
    let cache = isFirstLoad ? await loadOfflineParks() : null;
    if (cache) {
      setParks(cache.parks);
      setOfflineFetchedAt(isOnline && tok ? null : cache.fetchedAt);
      setLoading(false);
      hasLoadedRef.current = true;
    }

    // No token also covers Clerk still bootstrapping (e.g. offline at
    // startup) — fall back to cache same as being offline rather than hang.
    //
    // NOT gated behind `!hasLoadedRef.current` — see map.tsx's identical
    // fix for why: a screen already loaded once while online got nothing
    // here after connectivity later dropped, so the offline banner would
    // just silently never appear for the rest of that session.
    if (!isOnline || !tok) {
      cache ??= await loadOfflineParks();
      if (cache) {
        setParks(cache.parks);
        setOfflineFetchedAt(cache.fetchedAt);
        hasLoadedRef.current = true;
      } else {
        setError(true);
      }
    } else {
      try {
        const parksRes = await fetch(`${BASE}/api/parks`);
        const parksData = await parksRes.json() as Park[];
        // An error body isn't the park list: drawing it crashed Explore, and
        // saving it would replace the good offline copy.
        if (!parksRes.ok || !Array.isArray(parksData)) throw new Error(`HTTP ${parksRes.status}`);
        setParks(parksData);
        setOfflineFetchedAt(null);
        hasLoadedRef.current = true;
        saveOfflineParks(parksData); // silent background refresh of the offline cache
      } catch (e) {
        console.error('Parks load failed, falling back to offline cache:', e);
        cache ??= await loadOfflineParks();
        if (cache) {
          setParks(cache.parks);
          setOfflineFetchedAt(cache.fetchedAt);
          hasLoadedRef.current = true;
        } else if (!hasLoadedRef.current) {
          setError(true);
        }
      }
    }
    if (tok) {
      try {
        const vs = await apiFetch<Visit[]>('/api/visits', tok);
        setVisits(vs);
        if (userIdRef.current) savePassportCache(userIdRef.current, { visits: vs });
      } catch (e) {
        console.error('Visits load failed:', e);
        // No signal: the visits saved last time, so the Sixty-Four isn't 0.
        const saved = userIdRef.current ? await loadPassportCache(userIdRef.current) : null;
        if (saved?.visits) setVisits(saved.visits as Visit[]);
      }
    }
    setLoading(false);
    setFirstLoadDone(true);
  }, [getToken, isOnline]);

  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;
  const flatListRef = useRef<FlatList>(null);
  // iPad, wide enough: Explore's right rail (lib/responsive.ts).
  const contentW = useContentWidth();
  const exploreRail = useExploreRail();
  const mainColumnW = contentW - EXPLORE_RAIL_W;
  const [railTop, setRailTop] = useState(0);
  const railSide = exploreRail && !onlyType;
  const railRef = useRef<ScrollView>(null);
  useScrollToTop(flatListRef);
  useScrollToTop(railRef);

  const fetchLocation = useCallback(async () => {
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch { /* ignore — sort just falls back to alphabetical */ }
  }, []);

  // Picking Nearest without location: the primer sheet first (v2.1 redesign).
  // If location stays off, the sort goes back to what it was.
  const handleSortChange = useCallback((s: SortBy) => {
    pickedSortRef.current = true;
    const before = sortBy;
    setSortBy(s);
    if (s !== 'closest' || userLocation) return;
    ensureLocationPermission().then(granted => {
      if (granted) fetchLocation();
      else setSortBy(before === 'closest' ? 'az' : before);
    });
  }, [sortBy, userLocation, fetchLocation]);

  useFocusEffect(useCallback(() => {
    loadDataRef.current();
    const intent = consumeParkFilterIntent();
    if (intent) setStatusFilter(intent);

    // Re-checked on every focus so a permission grant from Settings (or the
    // moderation screen's Location row) picks up without an app restart.
    // Never asks: location is only asked for when a feature needs it (the
    // Nearest sort, the map's locate button, Near you).
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') return;
      fetchLocation();
      if (!pickedSortRef.current) setSortBy('closest');
    })();
  }, [fetchLocation]));

  // Activities and topics are slow (NPS API) — load lazily in background, once
  const filtersFetched = useRef(false);
  useFocusEffect(useCallback(() => {
    if (filtersFetched.current) return;
    filtersFetched.current = true;
    Promise.all([
      fetch(`${BASE}/api/parks/activities`).then(r => r.ok ? r.json() : {}),
      fetch(`${BASE}/api/parks/topics`).then(r => r.ok ? r.json() : {}),
    ]).then(([a, t]) => {
      setActivitiesMap(a);
      setTopicsMap(t);
      setFiltersLoading(false);
    }).catch(() => setFiltersLoading(false));
  }, []));

  const filtered = useMemo(() => {
    return parks.filter(p => {
      if (!PARK_TYPES.some(t => enabledParkTypes.has(t.key) && t.match(p))) return false;
      const status = parkStatus(p.park_code, visits);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (regionFilters.length > 0) {
        const parkStates = p.states.split(',').map(s => s.trim());
        const inAnyRegion = regionFilters.some(label => {
          const region = REGIONS.find(r => r.label === label);
          return !!region && parkStates.some(s => region.states.includes(s));
        });
        if (!inAnyRegion) return false;
      }
      if (activityFilters.length > 0) {
        const parkActivities = activitiesMap[p.park_code] ?? [];
        if (!activityFilters.every(a => parkActivities.includes(a))) return false;
      }
      if (topicFilters.length > 0) {
        const parkTopics = topicsMap[p.park_code] ?? [];
        if (!topicFilters.every(t => parkTopics.includes(t))) return false;
      }
      if (query) {
        const q = query.toLowerCase();
        return p.name.toLowerCase().includes(q)
          || p.states.toLowerCase().includes(q)
          // Full names too — "Utah" should match states: "UT", same as the
          // search overlay does.
          || fullStateName(p.states).toLowerCase().includes(q)
          || (p.description ?? '').toLowerCase().includes(q);
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'za') return b.name.localeCompare(a.name);
      if (sortBy === 'closest' && userLocation) {
        const da = a.latitude && a.longitude
          ? distanceMiles(userLocation.lat, userLocation.lng, parseFloat(a.latitude), parseFloat(a.longitude))
          : Infinity;
        const db = b.latitude && b.longitude
          ? distanceMiles(userLocation.lat, userLocation.lng, parseFloat(b.latitude), parseFloat(b.longitude))
          : Infinity;
        if (da !== db) return da - db;
      }
      // 'az', or 'closest' without a location fix yet
      return a.name.localeCompare(b.name);
    });
  }, [parks, visits, query, statusFilter, regionFilters, activityFilters, topicFilters, activitiesMap, topicsMap, userLocation, sortBy, enabledParkTypes]);

  const parkTypeCounts: Record<string, number> = useMemo(
    () => Object.fromEntries(PARK_TYPES.map(t => [t.key, parks.filter(t.match).length])),
    [parks]
  );

  // Each status's count within the park types showing, for the filters sheet.
  const statusCounts = useMemo(() => {
    const shown = parks.filter(p => PARK_TYPES.some(t => enabledParkTypes.has(t.key) && t.match(p)));
    const counts: Record<StatusFilter, number> = { all: shown.length, visited: 0, bucketList: 0, notVisited: 0 };
    shown.forEach(p => { counts[parkStatus(p.park_code, visits)]++; });
    return counts;
  }, [parks, visits, enabledParkTypes]);

  const hasFilter = statusFilter !== 'all' || regionFilters.length > 0
    || activityFilters.length > 0 || topicFilters.length > 0;

  const handleReset = useCallback(() => {
    setStatusFilter('all');
    setRegionFilters([]);
    setActivityFilters([]);
    setTopicFilters([]);
  }, []);

  // Most common activities / topics across all parks (same ranking as web)
  const allActivities = useMemo(() => {
    const freq: Record<string, number> = {};
    parks.forEach(p => {
      (activitiesMap[p.park_code] ?? []).forEach(a => { freq[a] = (freq[a] ?? 0) + 1; });
    });
    const top = Object.entries(freq)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name)
      .slice(0, 24);
    const extras = activityFilters.filter(a => !top.includes(a));
    return [...extras, ...top];
  }, [parks, activitiesMap, activityFilters]);

  const allTopics = useMemo(() => {
    const freq: Record<string, number> = {};
    parks.forEach(p => {
      (topicsMap[p.park_code] ?? []).forEach(t => { freq[t] = (freq[t] ?? 0) + 1; });
    });
    const top = Object.entries(freq)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name)
      .slice(0, 30);
    const extras = topicFilters.filter(t => !top.includes(t));
    return [...extras, ...top];
  }, [parks, topicsMap, topicFilters]);

  type ParkRow =
    | { id: string; type: 'skeleton' }
    | { id: string; type: 'pair'; left: Park; right: Park | null }
    | { id: string; type: 'single'; park: Park };

  const rows = useMemo((): ParkRow[] => {
    if (loading) return Array.from({ length: 12 }, (_, i) => ({ id: `sk-${i}`, type: 'skeleton' as const }));
    if (viewMode === 'list' || largeText) {
      return filtered.map(p => ({ id: p.park_code, type: 'single' as const, park: p }));
    }
    const out: ParkRow[] = [];
    for (let i = 0; i < filtered.length; i += 2) {
      out.push({ id: filtered[i].park_code, type: 'pair', left: filtered[i], right: filtered[i + 1] ?? null });
    }
    return out;
  }, [filtered, loading, viewMode, largeText]);

  const ListHeader = (
    <View>
      {/* Explore (v2.1 redesign): the greeting and the top card, then the
          interests check-in, Picked for you and Collections, above the park
          list. The designation pages reuse this screen without them. */}
      {!onlyType && (
        <>
          <ExploreTop
            parks={parks}
            visits={visits}
            loaded={firstLoadDone}
            userLocation={userLocation}
            onHeaderHeight={exploreRail ? (h => { if (h !== railTop) setRailTop(h); }) : undefined}
          />
          <ExploreSections
            parks={parks}
            visits={visits}
            loaded={firstLoadDone}
            userLocation={userLocation}
            primary={primary}
            onVisitsChanged={() => loadDataRef.current()}
          />
          {/* With the iPad rail, its sections are in the rail beside the
              list (below) and only the passport nudge stays here. */}
          {exploreRail ? <ExploreFillPassport visits={visits} /> : <ExploreMore parks={parks} visits={visits} />}
        </>
      )}

      {/* Page header */}
      <View style={[styles.header, !onlyType && styles.listHeader]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            {onlyType && (
              <TouchableOpacity onPress={() => router.back()} hitSlop={8} style={styles.backBtn} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Back">
                <Ionicons name="chevron-back" size={22} color={C.ink} />
              </TouchableOpacity>
            )}
            <Text style={[styles.title, onlyType ? { fontSize: 22 } : styles.sectionTitle]} numberOfLines={1} accessibilityRole="header">
              {onlyType ? (PARK_TYPES.find(t => t.key === onlyType)?.label ?? 'Parks') : 'All parks'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MenuView
              onOpenMenu={() => setShowViewMenu(true)}
              onCloseMenu={() => setShowViewMenu(false)}
              onPressAction={({ nativeEvent }) => setViewMode(nativeEvent.event as 'grid' | 'list')}
              actions={[
                // Explicit imageColor: the menu lib's new-arch bridge tints
                // unset icons with color 0 (transparent) — see parks/[id].
                { id: 'grid', title: 'Grid', image: 'square.grid.2x2', imageColor: menuInk, state: viewMode === 'grid' ? 'on' : 'off' },
                { id: 'list', title: 'List', image: 'list.bullet', imageColor: menuInk, state: viewMode === 'list' ? 'on' : 'off' },
              ]}
            >
              <GlassButton
                hitSlop={8}
                accessibilityLabel={`View, ${viewMode === 'grid' ? 'grid' : 'list'}`}
                accessibilityHint="Choose grid or list"
                style={[styles.viewToggle, showViewMenu && { backgroundColor: primary + '14', borderColor: primary }]}>
                <Ionicons
                  name={viewMode === 'grid' ? 'grid-outline' : 'list-outline'}
                  size={22}
                  color={showViewMenu ? primary : C.inkSoft}
                />
              </GlassButton>
            </MenuView>
          </View>
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={15} color={C.inkMute} />
        <TextInput
          value={query} onChangeText={setQuery}
          placeholder="Search parks…" placeholderTextColor={C.inkMute}
          accessibilityRole="search" accessibilityLabel="Search parks"
          style={styles.searchInput} autoCorrect={false} autoCapitalize="none" spellCheck={false}
          returnKeyType="search" onSubmitEditing={Keyboard.dismiss}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={16} color={C.inkMute} />
          </TouchableOpacity>
        )}
      </View>

      {/* Browse by designation — pushes a scoped copy of this screen, not
          shown on that scoped screen itself (onlyType already set). */}
      {!onlyType && (
        <>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => setDesignationOpen(o => !o)}
            activeOpacity={0.7}
            style={styles.designationSubheaderRow}
          >
            <Text style={styles.designationSubheader}>Browse by designation</Text>
            <Ionicons name={designationOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.inkMute} />
          </TouchableOpacity>
          <Collapsible open={designationOpen}>
            <DesignationCarousel
              parkTypeCounts={parkTypeCounts}
              onSelect={key => router.push(`/parks/designation/${key}` as never)}
            />
          </Collapsible>
        </>
      )}

      {/* Filters */}
      <FilterBar
        statusFilter={statusFilter} onStatusFilter={setStatusFilter} statusCounts={statusCounts}
        regionFilters={regionFilters}
        onRegionToggle={r => setRegionFilters(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r])}
        onClearRegions={() => setRegionFilters([])}
        activityFilters={activityFilters}
        onActivityToggle={a => setActivityFilters(prev => prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a])}
        topicFilters={topicFilters}
        onTopicToggle={t => setTopicFilters(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t])}
        allActivities={allActivities} allTopics={allTopics}
        filtersLoading={filtersLoading}
        hasFilter={hasFilter} onReset={handleReset}
        sortBy={sortBy} onSortChange={handleSortChange}
        enabledParkTypes={enabledParkTypes}
        parkTypeCounts={parkTypeCounts}
        onToggleParkType={key => setEnabledParkTypes(prev => {
          const next = new Set(prev);
          // At least one type always stays on, as on the map.
          if (next.has(key)) { if (next.size > 1) next.delete(key); } else next.add(key);
          return next;
        })}
        onToggleAllParkTypes={() => setEnabledParkTypes(prev => (prev.size === PARK_TYPES.length
          ? new Set(DEFAULT_PARK_TYPES)
          : new Set(PARK_TYPES.map(t => t.key))))}
        showParkTypeMenu={!onlyType}
      />

      {/* Results count */}
      {(hasFilter || !!query) && !loading && (
        <Text style={styles.resultsCount}>{filtered.length} {filtered.length === 1 ? 'result' : 'results'}</Text>
      )}

      {/* Last thing in the header — sits directly above the park cards,
          below the toggle row/designation menu/filter panel above it. */}
      {offlineFetchedAt && <OfflineBanner fetchedAt={offlineFetchedAt} />}
    </View>
  );

  const ListEmpty = !loading ? (
    <View style={styles.emptyWrap}>
      <Text style={{ fontSize: 36, marginBottom: 12 }}>🏔</Text>
      <Text style={{ fontWeight: '700', fontSize: 16, color: C.ink, marginBottom: 4 }}>No parks found</Text>
      <Text style={{ fontSize: 13, color: C.inkMute, textAlign: 'center' }}>Try adjusting your search or filters.</Text>
    </View>
  ) : null;

  const ListFooter = !loading && filtered.length > 0 ? (
    <View style={{ paddingHorizontal: H_PAD, paddingTop: 24, paddingBottom: 40, borderTopWidth: 0.5, borderTopColor: C.hairline, marginHorizontal: H_PAD, marginTop: 16 }}>
      <Text style={{ fontSize: 13, color: C.inkMute, lineHeight: 17 }}>
        Park information is sourced directly from the{" "}
        <Text style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL('https://www.nps.gov')}>
          National Park Service (NPS)
        </Text>
        . Weather forecasts are provided by the{" "}
        <Text style={{ textDecorationLine: 'underline' }} onPress={() => Linking.openURL('https://www.weather.gov')}>
          National Weather Service (NWS)
        </Text>
        . ParkQuest does not guarantee the accuracy, completeness, or timeliness of any information displayed. Always verify details before your visit.
      </Text>
    </View>
  ) : null;

  if (error) {
    return (
      <View style={[styles.screen, { paddingTop: topInset }]}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} />
          <Text style={{ color: C.inkMute, fontSize: 15, fontWeight: '600' }}>Failed to load parks</Text>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => loadData()}
            style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: primary, borderRadius: 12 }}
          >
            <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: 14 }}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const list = (
      <FlatList
        ref={flatListRef}
        style={railSide ? { width: mainColumnW + EXPLORE_RAIL_PAD.left } : undefined}
        onScroll={e => { scrollYRef.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={32}
        data={rows}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => {
          if (item.type === 'skeleton') {
            return (
              <View style={styles.rowWrap}>
                <SkeletonCard />
                <SkeletonCard />
              </View>
            );
          }
          const distLoc = sortBy === 'closest' ? userLocation : null;
          if (item.type === 'single') {
            const s = parkStatus(item.park.park_code, visits);
            const vc = visits.filter(v => v.park_code === item.park.park_code && !v.is_bucket_list && v.visited_date).length;
            return <ParkListRow park={item.park} status={s} visitCount={vc} distance={parkDistance(item.park, distLoc)} priority={imagePriority(index)} />;
          }
          return <ParkCardRow left={item.left} right={item.right} visits={visits} userLocation={distLoc} startIndex={index * 2} />;
        }}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        // Content scrolls under the status bar and dissolves into the top fade.
        contentContainerStyle={{ paddingTop: topInset, paddingBottom: tabBarSpace + 8 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // NOT removeClippedSubviews (iOS's default is off). With it on, React
        // Native 0.81's iOS view keeps a second list of the rows it has
        // detached, and that list can fall out of step with the real rows.
        // The next row insert then crashes the app: "NSRangeException
        // -[__NSArrayM insertObject:atIndex:]: index 24 beyond bounds
        // [0 .. 18]", Sentry REACT-NATIVE-E, Dec 19, 2026. It came moments
        // after a visit was saved and the visits refetch changed these rows.
        // React Native fixed crashes in this code after 0.81. windowSize
        // still caps how many rows exist at once. See also the feed's note.
        windowSize={7}
        maxToRenderPerBatch={8}
      />
  );

  return (
    <View style={styles.screen}>
      {railSide ? (
        // iPad, wide enough (lib/responsive.ts), as on the web: the list, All
        // parks included, is the main column, and the rail beside it scrolls
        // on its own, so a short column never leaves a gap above All parks.
        <View style={styles.exploreRow}>
          {/* Drawn EXPLORE_RAIL_PAD.left wider than it shows, so its cards end
              20pt before the rail's and its sideways rows stop short of it. */}
          <View style={{ width: mainColumnW, overflow: 'hidden' }}>
            <ColumnWidthContext.Provider value={mainColumnW + EXPLORE_RAIL_PAD.left}>
              {list}
            </ColumnWidthContext.Provider>
          </View>
          {/* Starts level with the Sixty-Four card. */}
          <ScrollView
            ref={railRef}
            style={{ width: EXPLORE_RAIL_W }}
            contentContainerStyle={[styles.exploreRail, { paddingTop: topInset + railTop + 12, paddingBottom: tabBarSpace + 8 }]}
            showsVerticalScrollIndicator={false}
          >
            <ExploreMore parks={parks} visits={visits} rail />
          </ScrollView>
        </View>
      ) : list}
      <TopFade />
    </View>
  );
}

export default ParksScreen;

// ── Styles ────────────────────────────────────────────────────────────────────

const FILTER_LINE = 19;
const FILTER_PILL_V = 9;
const FILTER_PILL_H = FILTER_LINE + FILTER_PILL_V * 2;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  header: {
    paddingHorizontal: H_PAD,
    paddingTop: 20,
    paddingBottom: 14,
  },
  // Under Explore's top card: a section header, not the page title.
  listHeader: { paddingTop: 22, paddingBottom: 10 },
  exploreRow: { flex: 1, flexDirection: 'row' },
  exploreRail: { paddingLeft: EXPLORE_RAIL_PAD.left, paddingRight: EXPLORE_RAIL_PAD.right },
  sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: C.ink,
    letterSpacing: -0.8,
    flexShrink: 1,
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
  },
  // Search
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: H_PAD,
    marginBottom: 12,
    backgroundColor: C.surface,
    // Overshoots on purpose — clamps to a full pill (iOS 26 search bar
    // look, matches the map page's search bar) regardless of exact height.
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: C.ink,
    padding: 0,
  },

  // Filter pills
  filterWrap: {
    paddingHorizontal: H_PAD,
    paddingBottom: 12,
  },
  filterToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: FILTER_PILL_V,
    borderRadius: FILTER_PILL_H / 2,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  filterIconOnly: { paddingHorizontal: 9 },
  // The text pills' line height, so the icon-only pill is just as tall.
  filterIcon: { height: FILTER_LINE, width: 19, alignItems: 'center', justifyContent: 'center' },
  filterToggleText: {
    fontSize: 15,
    lineHeight: FILTER_LINE,
    fontWeight: '600',
    color: C.inkSoft,
  },
  filterBadge: {
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  designationSubheaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: H_PAD,
    marginBottom: 10,
  },
  designationSubheader: {
    fontSize: 17,
    fontWeight: '800',
    color: C.ink,
    letterSpacing: -0.2,
  },
  designationList: {
    marginHorizontal: H_PAD,
    marginBottom: 16,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
  },
  designationRow: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: 16 },
  designationIcon: { width: 28, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  designationBody: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 14, paddingRight: 14, minHeight: 50,
  },
  designationRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.hairline,
  },
  designationRowLabel: {
    flex: 1,
    fontSize: 16,
    color: C.ink,
  },
  designationRowCount: {
    fontSize: 14,
    color: C.inkMute,
    fontVariant: ['tabular-nums'],
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 100,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  pillActive: {},
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '500',
    color: C.ink,
  },
  pillTextActive: {
    color: C.onPrimary,
    fontWeight: '600',
  },
  pillReset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pillResetText: {
    fontSize: 13,
    fontWeight: '600',
  },

  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 0.5,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeChipText: {
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 160,
  },

  resultsCount: {
    paddingHorizontal: H_PAD,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMute,
  },

  // View toggle button — 44pt, the app-wide round icon button size (matches
  // the park page header buttons).
  viewToggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Grid rows
  rowWrap: {
    flexDirection: 'row',
    gap: CARD_GAP,
    paddingHorizontal: H_PAD,
    marginBottom: CARD_GAP,
  },

  // List row
  listCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
    marginHorizontal: H_PAD,
    marginBottom: CARD_GAP,
  },
  listCardImg: {
    height: 120,
    position: 'relative',
  },

  // Card
  card: {
    backgroundColor: C.surface,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
  },
  // National Parks get a border in the theme's color, as on the web's cards.
  npCard: { borderWidth: 1.5 },
  cardImg: {
    height: 120,
    position: 'relative',
  },
  cardImgOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.14)',
  },
  // Sentence case, as everywhere in the v2.1 redesign.
  cardState: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMute,
    marginBottom: 4,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '800',
    color: C.ink,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  cardDesc: {
    fontSize: 13,
    color: C.inkMute,
    lineHeight: 17,
    marginTop: 6,
  },

  // Status badge
  statusBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },

  // Empty state
  emptyWrap: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: H_PAD,
  },
});
