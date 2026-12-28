import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fmtMilesAway, parkKind, shortParkName } from '@parkquest/types';
import { Text } from '@/components/Text';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { useDistanceUnit } from '@/lib/distance';
import { distanceMiles } from '@/lib/location';
import { npsImage } from '@/lib/npsImage';
import { STATIC as C, useColors, useResolvedScheme } from '@/lib/palette';
import { parkColor } from '@/lib/parkColors';
import { PARK_TYPES } from '@/lib/parkTypes';
import { useLargeText } from '@/lib/responsive';
import { statesLabel } from '@/lib/stateNames';

// All parks (Dan, Dec 27): one section at the bottom of Explore, in place of
// the Browse by designation list and the grid of every park under it. Tabs
// pick the designation, the card shows a few of its parks, and See all opens
// the full page (ParksScreen with initialType), which uses the same tabs and
// rows with search, filters, and sorting.

const H_PAD = 20;
const PREVIEW = 5;
/** The tab for every designation at once. */
export const ALL_TYPES = 'all';

export interface ListPark {
  park_code: string;
  name: string;
  states: string;
  image_url: string | null;
  latitude: string | null;
  longitude: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}
type Status = 'visited' | 'bucketList' | 'notVisited';
type Loc = { lat: number; lng: number } | null;

/** "National Historic Sites" → "Historic Sites", for the tabs. National Parks keeps its name. */
const tabLabel = (key: string, label: string) => (key === 'national_park' ? label : label.replace(/^National /, ''));

export const typeLabel = (key: string) => PARK_TYPES.find(t => t.key === key)?.label ?? 'All parks';

export function parksOfType<T extends ListPark>(parks: T[], key: string): T[] {
  const type = PARK_TYPES.find(t => t.key === key);
  return parks.filter(p => (type ? type.match(p) : PARK_TYPES.some(t => t.match(p))));
}

export function milesTo(park: ListPark, loc: Loc): number | null {
  if (!loc || !park.latitude || !park.longitude) return null;
  return distanceMiles(loc.lat, loc.lng, parseFloat(park.latitude), parseFloat(park.longitude));
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

/** All, National Parks, Monuments… in a row that slides sideways. */
export function ParkTypeTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const { primary } = useColors();
  const scroller = useRef<ScrollView>(null);
  const spots = useRef<Record<string, number>>({});
  // The picked tab may start off the right edge (See all opens on it).
  const placed = useRef(false);
  const tabs = [{ key: ALL_TYPES, label: 'All' }, ...PARK_TYPES.map(t => ({ key: t.key, label: tabLabel(t.key, t.label) }))];
  const show = (key: string, animated: boolean) => {
    const x = spots.current[key];
    if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - 72), animated });
  };
  return (
    <View style={styles.tabsWrap}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        accessibilityRole="tablist"
      >
        {tabs.map(t => {
          const on = t.key === value;
          return (
            <TouchableOpacity
              key={t.key}
              onLayout={e => {
                spots.current[t.key] = e.nativeEvent.layout.x;
                if (on && !placed.current) {
                  placed.current = true;
                  // Once the row knows its full width, or there's nowhere to scroll.
                  requestAnimationFrame(() => show(t.key, false));
                }
              }}
              onPress={() => {
                if (on) return;
                Haptics.selectionAsync();
                onChange(t.key);
                show(t.key, true);
              }}
              activeOpacity={0.6}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
              <View style={[styles.tabLine, on && { backgroundColor: primary }]} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Row ───────────────────────────────────────────────────────────────────────

/** A park: its photo, name, how far it is, and its stamp once you've been. */
export function ParkRow({ park, status, visitCount = 0, miles, showKind, divider, priority = 'normal' }: {
  park: ListPark;
  status: Status;
  visitCount?: number;
  miles: number | null;
  /** Say which kind of park it is, when the list mixes them. */
  showKind: boolean;
  divider: boolean;
  priority?: 'high' | 'normal' | 'low';
}) {
  const router = useRouter();
  const unit = useDistanceUnit();
  const large = useLargeText();
  const dark = useResolvedScheme() === 'dark';
  const [failed, setFailed] = useState(false);
  const kind = park.is_national_park ? 'National Park' : park.designation ?? parkKind(park.name);
  const sub = [
    miles != null ? fmtMilesAway(miles, unit) : null,
    showKind ? kind : null,
    statesLabel(park.states, showKind ? 14 : 26),
  ].filter(Boolean).join(' · ');
  const state = status === 'visited'
    ? (visitCount > 1 ? `visited ${visitCount} times` : 'visited')
    : status === 'bucketList' ? 'on your bucket list' : null;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={[park.name, sub, state].filter(Boolean).join(', ')}
      onPress={() => router.push({
        pathname: '/park/[id]',
        params: { id: park.park_code, name: park.name, states: park.states, imageUrl: park.image_url ?? '' },
      } as never)}
      activeOpacity={0.7}
      style={styles.row}
    >
      <View style={[styles.thumb, { backgroundColor: parkColor(park.park_code) }]}>
        {park.image_url && !failed && (
          <Image
            source={{ uri: npsImage(park.image_url) }}
            style={StyleSheet.absoluteFill as any}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={park.park_code}
            transition={0}
            priority={priority}
            onError={() => setFailed(true)}
          />
        )}
      </View>
      <View style={[styles.rowBody, divider && styles.rowDivider]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowName} numberOfLines={large ? 3 : 1}>{shortParkName(park.name)}</Text>
          <Text style={styles.rowSub} numberOfLines={large ? 3 : 1}>{sub}</Text>
        </View>
        {status === 'visited' ? (
          <ParkStamp
            parkCode={park.park_code} name={park.name} states={park.states}
            colorIdx={stampSeed(park.park_code)} size={46} idSuffix="-row" drawnFallback dark={dark}
          />
        ) : status === 'bucketList' ? (
          <Ionicons name="bookmark" size={18} color={C.bucket} style={styles.rowMark} />
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// ── Explore's section ─────────────────────────────────────────────────────────

export function ExploreAllParks({ parks, statusOf, visitCountOf, loading, userLocation, startType }: {
  parks: ListPark[];
  statusOf: (code: string) => Status;
  visitCountOf: (code: string) => number;
  loading: boolean;
  userLocation: Loc;
  /** The tab to open on, once the saved setting has loaded. */
  startType: string;
}) {
  const router = useRouter();
  const { primary } = useColors();
  const [type, setType] = useState(startType);
  const picked = useRef(false);
  useEffect(() => { if (!picked.current) setType(startType); }, [startType]);

  const ofType = useMemo(() => parksOfType(parks, type), [parks, type]);
  const shown = useMemo(() => ofType
    .map(park => ({ park, miles: milesTo(park, userLocation) }))
    .sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity) || a.park.name.localeCompare(b.park.name))
    .slice(0, PREVIEW), [ofType, userLocation]);
  const visited = ofType.filter(p => statusOf(p.park_code) === 'visited').length;
  const openAll = () => router.push(`/parks/designation/${type}` as never);

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>All parks</Text>
        <TouchableOpacity
          onPress={openAll} hitSlop={10} activeOpacity={0.6}
          accessibilityRole="button" accessibilityLabel="Search and filter all parks"
        >
          <Ionicons name="search" size={20} color={primary} />
        </TouchableOpacity>
      </View>
      <ParkTypeTabs value={type} onChange={k => { picked.current = true; setType(k); }} />
      <View style={styles.card}>
        {loading ? Array.from({ length: PREVIEW }, (_, i) => (
          <View key={i} style={styles.row}>
            <View style={[styles.thumb, { backgroundColor: C.surfaceAlt }]} />
            <View style={[styles.rowBody, i > 0 && styles.rowDivider]}>
              <View style={{ gap: 8 }}>
                <View style={[styles.bone, { width: 150, height: 14 }]} />
                <View style={[styles.bone, { width: 90, height: 11 }]} />
              </View>
            </View>
          </View>
        )) : shown.map(({ park, miles }, i) => (
          <ParkRow
            key={park.park_code} park={park} miles={miles} divider={i > 0} showKind={type === ALL_TYPES}
            status={statusOf(park.park_code)} visitCount={visitCountOf(park.park_code)}
          />
        ))}
        {!loading && (
          <TouchableOpacity onPress={openAll} activeOpacity={0.7} style={styles.seeAll} accessibilityRole="button">
            <Text style={[styles.seeAllText, { color: primary }]}>
              See all {ofType.length}{type === ALL_TYPES ? ' parks' : ` ${typeLabel(type)}`}
            </Text>
            {visited > 0 && <Text style={styles.seeAllNote}>{visited} visited</Text>}
            <Ionicons name="chevron-forward" size={16} color={C.inkMute} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const THUMB = 56;

const styles = StyleSheet.create({
  section: { paddingTop: 26, paddingBottom: 8 },
  head: { paddingHorizontal: H_PAD, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: C.ink },

  tabsWrap: { marginBottom: 12 },
  tabs: { paddingHorizontal: H_PAD, gap: 20 },
  tab: { minHeight: 44, justifyContent: 'center' },
  tabText: { fontSize: 16, fontWeight: '600', color: C.inkMute },
  tabTextOn: { fontWeight: '800', color: C.ink },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: 4, height: 2.5, borderRadius: 2 },

  card: {
    marginHorizontal: H_PAD, borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 14 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 78, paddingVertical: 10, paddingRight: 14 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.hairline },
  rowName: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: C.ink },
  rowSub: { fontSize: 14, color: C.inkMute, marginTop: 2 },
  rowMark: { marginRight: 14 },
  bone: { borderRadius: 5, backgroundColor: C.surfaceAlt },

  seeAll: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingHorizontal: 16, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.hairline,
  },
  seeAllText: { flex: 1, fontSize: 16, fontWeight: '700' },
  seeAllNote: { fontSize: 14, color: C.inkMute },
});
