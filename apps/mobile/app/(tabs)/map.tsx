import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, DeviceEventEmitter, Dimensions, Keyboard, Linking, Platform,
  Pressable, StyleSheet,
  TextInput, TouchableOpacity, View, useColorScheme, useWindowDimensions,
  type ColorValue,
} from 'react-native';
import { Text } from '@/components/Text';
import MapView, { Marker, Polygon as MapPolygon, PROVIDER_DEFAULT } from 'react-native-maps';
import Svg, { Polygon } from 'react-native-svg';
import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@clerk/clerk-expo';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { fullStateName } from '@/lib/stateNames';
import { STATIC as C, dyn, useColors } from '@/lib/palette';
import { LineIcon } from '@/components/LineIcon';
import { LOG_BUTTON_SIZE, PARK_SHEET_EVENT, sidebarSpace, useContentWidth, useLogButtonBottom, useMapSidePanel, usePadSidebar, useTopInset } from '@/lib/tabBar';
import { TabInsets } from '@/components/TabInsets';
import { MAP_PANEL_INSET, MAP_PANEL_W } from '@/lib/responsive';
import { CompassSpinner } from '@/components/LoadingScreen';
import { loadOfflineParks, saveOfflineParks } from '@/lib/offlineParks';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useIsOnline } from '@/lib/network';
import { PARK_TYPES } from '@/lib/parkTypes';
import { ParkTypeMenu } from '@/components/ParkTypeMenu';
import { DEFAULT_PARK_TYPES, getDefaultMapShow, getDefaultParkTypes, syncDefaultMapView } from '@/lib/settings';
import { inOutline, outlineView, placeLine, shortParkName, type MapShow, type ParkPlace } from '@parkquest/types';
import { MapDetailsSheet, type StatusOption } from '@/components/MapDetailsSheet';
import { GlassIconBg } from '@/components/GlassIconBg';
import { GlassButton } from '@/components/GlassButton';
import { GlassView, liquidGlassAvailable } from '@/lib/glass';
import { ensureLocationPermission } from '@/lib/locationPrimer';
import { outlineShapes, PlaceMarker, useParkOutline } from '@/components/ParkPlaces';
import { useParkPlaces } from '@/lib/parkLive';
import { ParkProfileScreen } from '../park/[id]';

// Not-yet-visited marker gray — map-only, not part of the shared palette.
// Dark enough for the National Park dots' cream star to read on it.
const UNVISITED = '#9A938A';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// Height of the status pills and the "Showing" pill under the search bar.
const PILL_H = 36;
let { height: SCREEN_H, width: SCREEN_W } = Dimensions.get('window');
const CONTROL_INK = dyn('#4A4535', '#F0EAD9');
const glassControls = liquidGlassAvailable && GlassView != null;
// The map's search bar height.
const SEARCH_H = 42;
// Where the park's half sheet tops out (SHEET_PEEK in park/[id].tsx): the
// controls lift to 12pt above it while a park is open.
let HALF_SHEET_TOP_FROM_BOTTOM = SCREEN_H * 0.5;
let HALF_SHEET_Y = SCREEN_H - HALF_SHEET_TOP_FROM_BOTTOM;

// ── Park label declutter ────────────────────────────────────────────────────────
// Below LABEL_ZOOM_GATE, labels aren't gated by zoom at all — parks are unevenly
// spread (a tight Utah/California cluster vs. a lone Hawai'i or American Samoa
// pin), so a flat cutoff either clutters the clusters or hides isolated parks
// that had room to show all along. Instead, on every region change we project
// each park to approximate screen pixels and greedily keep a park's label only
// if its reserved rectangle doesn't overlap another park's dot or an
// already-placed label.

// The default whole-US view (both coasts on screen) shows no labels — that
// resting state reads as dots-only; the slightest zoom past home hands off to
// the declutter pass above. The home region is REQUESTED as lat/lon deltas
// 35/55, but Apple Maps normalizes to the screen's aspect ratio and reports
// latitudeDelta ≈ 55 · (screenH/screenW) (~119 on a tall iPhone) — so the
// gate is derived from that normalized value, not the requested 35, or one
// whole zoom notch (halving to ~60) would still read as "at home".
const labelZoomGate = () => Math.max(35, 55 * (SCREEN_H / SCREEN_W)) * 0.98;
let LABEL_ZOOM_GATE = labelZoomGate();
// iPad windows change size (rotation, Split View, Stage Manager). Kept current
// here, as in park/[id].tsx; the screen re-renders on the same change through
// useWindowDimensions.
Dimensions.addEventListener('change', ({ window }) => {
  SCREEN_H = window.height;
  SCREEN_W = window.width;
  HALF_SHEET_TOP_FROM_BOTTOM = SCREEN_H * 0.5;
  HALF_SHEET_Y = SCREEN_H - HALF_SHEET_TOP_FROM_BOTTOM;
  LABEL_ZOOM_GATE = labelZoomGate();
});
// Horizontal gap (px) between a dot's coordinate and where its label pill starts.
// Clears the unselected halo (max radius 13); a selected dot's larger halo (17)
// tucks slightly under the pill's rounded corner, which reads fine since only
// one marker is ever selected at a time.
const LABEL_GAP = 12;
// Reserved space to the left of the dot's coordinate, covering the halo so a
// neighboring label can't be placed on top of this dot.
const DOT_RESERVE = 18;
// Reserved vertical space per label — generous enough to clear a selected dot's
// halo (34px tall) above/below.
const LABEL_RECT_H = 34;
// Pill's own horizontal padding (7 left + 7 right, see mapLabelPill style).
const LABEL_PILL_PAD = 14;
const LABEL_PILL_MAX_TEXT_W = 150 - LABEL_PILL_PAD;
// Rough average glyph width for the 11.5pt bold label font — doesn't need to be
// pixel-exact, only good enough for a collision heuristic and a width the pill can
// be pre-sized to (see ParkLabelMarker — a *known* width, not just a shrink-to-fit
// one, is what lets iOS's centerOffset placement land correctly without an
// onLayout measure-then-reposition round trip).
const LABEL_CHAR_W = 7;

// User-adjustable label size (labels menu next to the filter chip). The
// declutter estimate scales its glyph width by fontSize/11.5 so bigger text
// reserves proportionally more room. Snapped to 0.5pt steps so a drag doesn't
// re-measure every marker on every frame.
const LABEL_FONT_MIN = 9;
const LABEL_FONT_MAX = 15;
const LABEL_FONT_DEFAULT = 11.5;

// Pill's own rendered width (excludes the gap to the dot) — shared by the
// collision estimate below and by ParkLabelMarker's actual layout, so the two
// stay in lockstep.
function pillContentWidth(name: string, fontScale: number): number {
  const textW = Math.min(shortParkName(name).length * LABEL_CHAR_W * fontScale, LABEL_PILL_MAX_TEXT_W * fontScale);
  return textW + LABEL_PILL_PAD;
}

function estimateLabelRectWidth(name: string, fontScale: number): number {
  return DOT_RESERVE + LABEL_GAP + pillContentWidth(name, fontScale);
}

interface LabelRect { x: number; y: number; w: number; h: number }

function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

type MapRegion = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

// Greedy label declutter. Projects lat/lng to approximate screen pixels using the
// region's own deltas — react-native-maps already normalizes those to the screen's
// aspect ratio, so no separate latitude/Mercator correction is needed for a
// show/hide heuristic like this. `parks` order determines priority on ties.
//
// Layered on top of that is a flat gate: at the default whole-US view
// (latitudeDelta 35), no label shows even if it'd technically clear the
// collision test — that view is the map's resting state and should read as
// dots-only. A small zoom in past LABEL_ZOOM_GATE lifts the gate and lets the
// declutter pass take over.
function computeVisibleLabelCodes(
  parks: ParkForMap[], region: MapRegion, fontScale: number,
  // Labels visible in the previous pass get first claim on space — so a text
  // resize (or pan/zoom nudge) never hides a label that still fits just
  // because a different park happened to come earlier in array order.
  sticky?: Set<string>,
): Set<string> {
  if (region.latitudeDelta <= 0 || region.longitudeDelta <= 0) return new Set();
  if (region.latitudeDelta >= LABEL_ZOOM_GATE) return new Set();
  const pxPerDegLat = SCREEN_H / region.latitudeDelta;
  const pxPerDegLon = SCREEN_W / region.longitudeDelta;

  const ordered = sticky?.size
    ? [...parks.filter(p => sticky.has(p.park_code)), ...parks.filter(p => !sticky.has(p.park_code))]
    : parks;
  const points = ordered.map(p => ({
    park: p,
    x: (p.longitude - region.longitude) * pxPerDegLon,
    y: (region.latitude - p.latitude) * pxPerDegLat,
  }));

  const placed: LabelRect[] = [];
  const visible = new Set<string>();

  for (const pt of points) {
    const rect: LabelRect = {
      x: pt.x - DOT_RESERVE,
      y: pt.y - LABEL_RECT_H / 2,
      w: estimateLabelRectWidth(pt.park.name, fontScale),
      h: LABEL_RECT_H,
    };

    const dotCollision = points.some(other =>
      other.park.park_code !== pt.park.park_code &&
      other.x >= rect.x && other.x <= rect.x + rect.w &&
      other.y >= rect.y && other.y <= rect.y + rect.h
    );
    const labelCollision = !dotCollision && placed.some(pr => rectsOverlap(rect, pr));

    if (!dotCollision && !labelCollision) {
      placed.push(rect);
      visible.add(pt.park.park_code);
    }
  }

  return visible;
}

// ── Dot clustering ────────────────────────────────────────────────────────────
// Same screen-pixel projection as the label declutter above, but for the dots
// themselves — greedily bucketing parks into a grid of CLUSTER_CELL_PX cells so
// cold start (whole-US view) mounts a handful of cluster markers instead of one
// native Marker view per park. No separate zoom gate needed: as the user zooms
// in, px distances between parks grow and cells naturally end up with a single
// member, so clusters dissolve into individual pins on their own.
const CLUSTER_CELL_PX = 44;
// Max individual markers added/removed per animation frame while ramping
// renderedIndividualParks toward its target — see the effect in MapScreen.
const STAGE_CHUNK = 40;

// The other parks' dots while one park is up close: still there to tap.
const FADED = 0.45;
// A park's outline takes its dot's color (the to-go gray is too faint for a line).
const outlineColor = (status: ParkForMap['status'], dark: boolean) =>
  status === 'visited' ? (dark ? '#8FE0AE' : '#2F7A4A')
  : status === 'bucketList' ? (dark ? '#F2C461' : '#B97D14')
  : (dark ? '#FFFBF1' : '#6F6A60');

const mercY = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
const mercLat = (y: number) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90;

/** The region that fits [west, south, east, north] into part of a w by h map, in points. */
function regionFor(
  [west, south, east, north]: [number, number, number, number],
  box: { left: number; right: number; top: number; bottom: number }, w: number, h: number,
): MapRegion {
  const perDeg = Math.min((box.right - box.left) / (east - west), (box.bottom - box.top) / (mercY(north) - mercY(south)));
  const longitude = (west + east) / 2 - ((box.left + box.right) / 2 - w / 2) / perDeg;
  const y = (mercY(south) + mercY(north)) / 2 + ((box.top + box.bottom) / 2 - h / 2) / perDeg;
  const latitude = mercLat(y);
  // Apple Maps grows whichever side is short, so the width alone sets the zoom.
  return { latitude, longitude, longitudeDelta: w / perDeg, latitudeDelta: (mercLat(y + h / 2 / perDeg) - mercLat(y - h / 2 / perDeg)) * 0.8 };
}

interface ParkCluster { id: string; parks: ParkForMap[]; latitude: number; longitude: number }

function computeClusters(
  parks: ParkForMap[], region: MapRegion, keepIndividual: Set<string>,
): { individual: ParkForMap[]; clusters: ParkCluster[] } {
  if (region.latitudeDelta <= 0 || region.longitudeDelta <= 0) {
    return { individual: parks, clusters: [] };
  }
  const pxPerDegLat = SCREEN_H / region.latitudeDelta;
  const pxPerDegLon = SCREEN_W / region.longitudeDelta;

  const cells = new Map<string, ParkForMap[]>();
  const individual: ParkForMap[] = [];
  for (const p of parks) {
    if (keepIndividual.has(p.park_code)) { individual.push(p); continue; }
    const cx = Math.floor(((p.longitude - region.longitude) * pxPerDegLon) / CLUSTER_CELL_PX);
    const cy = Math.floor(((region.latitude - p.latitude) * pxPerDegLat) / CLUSTER_CELL_PX);
    const key = `${cx}:${cy}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push(p); else cells.set(key, [p]);
  }

  const clusters: ParkCluster[] = [];
  for (const [key, members] of cells) {
    if (members.length === 1) { individual.push(members[0]); continue; }
    const latitude = members.reduce((s, p) => s + p.latitude, 0) / members.length;
    const longitude = members.reduce((s, p) => s + p.longitude, 0) / members.length;
    clusters.push({ id: key, parks: members, latitude, longitude });
  }
  return { individual, clusters };
}

// Plain circle, colored by the cluster's own status mix (visited > bucket list >
// not-visited, same priority the status filter chips use) — no glow/gradient,
// matching the existing dot's flat halo+border language. Deliberately skips the
// tracksViewChanges bitmap-snapshot dance ParkMapMarker needs: there are only
// ever a handful of clusters on screen, so re-rendering them live is cheap.
function ParkClusterMarker({
  cluster, onPress, faded,
}: { cluster: ParkCluster; onPress: (cluster: ParkCluster) => void; faded: boolean }) {
  const dark = useColorScheme() === 'dark' && Platform.OS === 'ios';
  const anyVisited = cluster.parks.some(p => p.status === 'visited');
  const anyBucket = cluster.parks.some(p => p.status === 'bucketList');
  const color = anyVisited ? (dark ? '#5DB582' : '#2F7A4A') : anyBucket ? (dark ? '#D9A63E' : '#C48A20') : UNVISITED;
  const border = dark ? '#201D17' : '#FFFBF1';
  const size = 30;
  return (
    <Marker
      opacity={faded ? FADED : 1}
      coordinate={{ latitude: cluster.latitude, longitude: cluster.longitude }}
      onPress={e => { e.stopPropagation(); onPress(cluster); }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={3}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${cluster.parks.length} parks`}
        accessibilityHint="Zooms in on them"
        style={{
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: color, borderWidth: 2.5, borderColor: border,
          alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{cluster.parks.length}</Text>
      </View>
    </Marker>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────

type ParkStatus = 'visited' | 'bucketList' | 'notVisited';
type FilterStatus = 'all' | 'visited' | 'bucketList' | 'notVisited';
const SHOW_TO_FILTER: Record<MapShow, FilterStatus> = {
  all: 'all', visited: 'visited', bucket_list: 'bucketList', to_go: 'notVisited',
};

interface VisitEntry {
  id: number;
  visited_date: string;
  end_date?: string | null;
  title?: string | null;
  notes?: string | null;
}

interface ParkForMap {
  park_code: string;
  name: string;
  states: string;
  latitude: number;
  longitude: number;
  status: ParkStatus;
  description?: string | null;
  image_url?: string | null;
  visits?: VisitEntry[];
  title?: string | null;
  notes?: string | null;
  photos?: string[] | null;
  is_national_park: boolean;
  designation: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function apiFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// The map already has every park loaded — passes it straight through as
// ParkProfileScreen's seed props so the sheet paints the hero instantly
// instead of opening on a blank spinner while it fetches nps/weather/visits
// itself. Mirrors logVisitParams' pattern elsewhere in the app. Props, not
// route params, now that the sheet is rendered inline rather than
// presented as its own screen — see the comment above ParkDetailRoute in
// park/[id].tsx for why that changed.
function parkSheetProps(park: ParkForMap) {
  return {
    id: park.park_code, seedName: park.name, seedStates: park.states,
    seedDescription: park.description ?? '',
    seedLatitude: String(park.latitude), seedLongitude: String(park.longitude),
    seedImageUrl: park.image_url ?? '',
    // The map already knows visited/bucket-list status (it's what colors
    // the dot) — seeding it lets the header buttons paint their final
    // "Log another visit" / "Edit last visit" set immediately instead of
    // opening as "Log a visit" and popping once the sheet's own /api/visits
    // fetch lands.
    seedStatus: park.status,
  };
}

// Concrete hex strings only — markers render into static bitmaps
// (tracksViewChanges={false}), and a DynamicColorIOS resolves at whatever
// theme was active when each marker happened to be snapshotted, leaving a
// mix of light- and dark-resolved borders after a theme change.
// Every dot is the same size/opacity regardless of type — shrinking the
// non-national ones made them too small to reliably see or tap. The
// "special" signal for national parks is entirely the star badge riding
// the dot's corner (see ParkMarker) now, not size or color.
function markerConfig(status: ParkStatus, selected: boolean, dark: boolean, isNationalPark: boolean) {
  const color =
    status === 'visited'    ? (dark ? '#5DB582' : '#2F7A4A') :
    status === 'bucketList' ? (dark ? '#D9A63E' : '#C48A20') : UNVISITED;
  // The ring says it too (Dan, Dec 5): a deeper shade of the status color
  // for visited and bucket list; the usual page-colored ring for to go.
  const border =
    status === 'visited'    ? (dark ? '#2F7A4A' : '#1E5233') :
    status === 'bucketList' ? (dark ? '#A9791F' : '#8F6212') :
    (dark ? '#201D17' : '#FFFBF1');
  const dotR  = selected ? 11 : status === 'visited' ? 8 : 6.5;
  const haloR = selected ? 18 : status === 'visited' ? 14 : 11;
  const haloOpacity = selected ? 0.24 : 0.16;
  const dotOpacity = 1;
  const borderWidth = 2.5;
  return { color, border, dotR, haloR, haloOpacity, dotOpacity, borderWidth };
}

// Map labels drop the designation (shortParkName, shared with the web map).

// ── ParkMarker ────────────────────────────────────────────────────────────────

// A five-point star for the National Park dots, drawn at the dot's exact
// center. The icon-font star it replaced sat off center (Dan, Dec 4: most
// visible on iPad) because of the font's own metrics. Nudged down a little
// so it looks centered: a star's top point reaches further than its feet.
function DotStar({ dotR }: { dotR: number }) {
  const size = dotR * 2;
  const R = dotR * 0.56;
  const r = R * 0.45;
  const cx = dotR;
  const cy = dotR + R * 0.06;
  const points = Array.from({ length: 10 }, (_, i) => {
    const rad = (i % 2 ? r : R);
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return (
    <Svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Polygon points={points} fill="#FFFBF1" strokeLinejoin="round" />
    </Svg>
  );
}

// The map compass's needle: red points north, the gray half south.
function CompassNeedle({ heading }: { heading: number }) {
  return (
    <View style={{ transform: [{ rotate: `${-heading}deg` }] }}>
      <Svg width={22} height={22} viewBox="0 0 22 22">
        <Polygon points="11,2 15,11 7,11" fill="#E5484D" />
        <Polygon points="11,20 15,11 7,11" fill="#8E8676" />
      </Svg>
    </View>
  );
}

function ParkMarker({ park, selected }: { park: ParkForMap; selected: boolean }) {
  // Android is pinned to the light theme app-wide (see palette.tsx), so only
  // iOS ever resolves dark marker colors.
  const dark = useColorScheme() === 'dark' && Platform.OS === 'ios';
  const { color, border, dotR, haloR, haloOpacity, dotOpacity, borderWidth } =
    markerConfig(park.status, selected, dark, park.is_national_park);
  // Outer box is ALWAYS sized for the selected (largest) halo, never the
  // actual current haloR — when the marker's own declared size changes in
  // the same tick tracksViewChanges goes live (both happen together on
  // select/deselect, see ParkMapMarker), MapKit briefly re-anchors the
  // resized native view at its (0,0) corner instead of re-centering it on
  // the geo coordinate, reading as the dot jumping to the top-left of the
  // map for a frame. A fixed outer box means selecting only changes what's
  // drawn INSIDE a view whose own size never moves, so there's nothing for
  // MapKit to re-anchor.
  const maxSz = markerConfig(park.status, true, dark, park.is_national_park).haloR * 2;
  return (
    <View
      style={{ width: maxSz, height: maxSz, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${park.name}, ${park.status === 'visited' ? 'visited' : park.status === 'bucketList' ? 'on your bucket list' : 'to go'}`}
      accessibilityState={{ selected }}
    >
      <View style={{
        position: 'absolute',
        width: haloR * 2, height: haloR * 2, borderRadius: haloR,
        backgroundColor: color, opacity: haloOpacity,
      }} />
      <View style={{ width: dotR * 2, height: dotR * 2, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{
          width: dotR * 2, height: dotR * 2, borderRadius: dotR,
          backgroundColor: color,
          opacity: dotOpacity,
          borderWidth,
          borderColor: border,
        }} />
        {park.is_national_park && (
          // Stamped in the center of the dot itself, not a corner badge.
          // The dot is the full status color (Dan, Dec 4: the pastel fill
          // read as uncolored), so the star is cream on every theme.
          <DotStar dotR={dotR} />
        )}
      </View>
    </View>
  );
}

// Marker is normally rendered with tracksViewChanges={false} — once placed, its
// native view is snapshotted to a static bitmap and never re-rendered, which is
// what keeps a map of 60+ pins smooth. But react-native-maps only refreshes that
// bitmap while tracksViewChanges is true, so if we leave it permanently false a
// status flip (e.g. right after logging a visit) never gets painted — worse, on
// Android the marker can go fully blank mid-transition instead of just staying
// stale. So: flip tracksViewChanges on for a beat whenever this park's status
// changes, long enough for react-native-maps to re-snapshot the new color, then
// drop back to false.
function ParkMapMarker({
  park, selected, onSelect, opacity,
}: { park: ParkForMap; selected: boolean; onSelect: (park: ParkForMap) => void; opacity: number }) {
  // Theme is part of the snapshot key too — marker colors are resolved per
  // scheme (see markerConfig), so a light/dark flip needs a re-snapshot just
  // like a status flip. `selected` is in the key for the same reason: without
  // it, deselecting (tracksViewChanges true -> false on the same render, no
  // settle beat) could snapshot before Apple Maps had actually redrawn the
  // smaller/unselected halo, leaving the dot blank until some unrelated
  // region change forced every marker to redraw.
  const scheme = useColorScheme();
  const snapshotKey = `${park.status}:${scheme}:${selected}`;
  const prevKey = useRef(snapshotKey);
  // Live for a moment after mounting too, so the first picture is taken
  // after the dot has actually drawn.
  const [justChanged, setJustChanged] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setJustChanged(false), 600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (prevKey.current === snapshotKey) return;
    prevKey.current = snapshotKey;
    setJustChanged(true);
    const t = setTimeout(() => setJustChanged(false), 300);
    return () => clearTimeout(t);
  }, [snapshotKey]);

  // A new status or theme rebuilds the native marker outright (the key), so
  // it gets a fresh picture. On a real iPhone the brief tracksViewChanges
  // window alone didn't redraw it: dots first drawn from the cached park
  // list, before your visits loaded, stayed "to go" gray (Dan, Dec 5).
  const drawKey = `${park.status}:${scheme}`;

  return (
    <Marker
      key={drawKey}
      opacity={opacity}
      coordinate={{ latitude: park.latitude, longitude: park.longitude }}
      onPress={e => { e.stopPropagation(); onSelect(park); }}
      tracksViewChanges={selected || justChanged}
      anchor={{ x: 0.5, y: 0.5 }}
      // National Parks draw over every other designation and over clusters
      // (3), the selected park over all dots; name labels (6) stay on top.
      zIndex={selected ? 5 : park.is_national_park ? 4 : 1}
    >
      <ParkMarker park={park} selected={selected} />
    </Marker>
  );
}

// Floating name label, anchored at the same coordinate as its dot but shifted
// right so the dot stays uncovered. Only mounted for parks the declutter pass
// (computeVisibleLabelCodes) keeps clear of overlap. Tapping the label opens
// the same sheet as tapping the dot.
//
// Placement is platform-split because react-native-maps' custom marker-view
// anchoring works differently per backend: `anchor` (a 0–1 fraction of the
// view) is only wired up for Google Maps, which is what Android always uses
// here — but this app's iOS provider is Apple Maps (PROVIDER_DEFAULT), where
// `anchor` is silently ignored and the view is always center-anchored on the
// coordinate instead. Apple Maps only exposes `centerOffset`, a raw-pixel shift
// applied on top of that center anchor — so on iOS we shift right by half the
// view's own width to land its left edge on the coordinate, matching what
// `anchor={{x:0}}` already gives Android.
//
// The pill hugs its text exactly (no fixed/estimated width — the declutter
// pass's width estimate is only for the show/hide decision, not the render),
// so the real width isn't known until the first layout pass. tracksViewChanges
// stays on through that first pass — invisible until measured, so the wrong
// (default centered) snapshot is never seen — then settles false once the
// measured width has been applied for one more frame, same re-snapshot pattern
// ParkMapMarker uses for a status/theme flip.
function ParkLabelMarker({
  park, onSelect, fontSize,
}: { park: ParkForMap; onSelect: (park: ParkForMap) => void; fontSize: number }) {
  const [pillW, setPillW] = useState<number | null>(null);
  const [tracking, setTracking] = useState(true);

  useEffect(() => {
    if (pillW === null) return;
    const t = setTimeout(() => setTracking(false), 50);
    return () => clearTimeout(t);
  }, [pillW]);


  const totalW = LABEL_GAP + (pillW ?? 0);

  return (
    <Marker
      coordinate={{ latitude: park.latitude, longitude: park.longitude }}
      onPress={e => { e.stopPropagation(); onSelect(park); }}
      anchor={{ x: 0, y: 0.5 }}
      centerOffset={{ x: totalW / 2, y: 0 }}
      tracksViewChanges={tracking}
      zIndex={6}
    >
      {/* The dot already reads the park's name to VoiceOver. */}
      <View style={[styles.mapLabelRow, pillW === null && { opacity: 0 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: LABEL_GAP }} />
        <View
          style={[
            styles.mapLabelPill,
            // Historical park labels stay smaller/lighter — same hierarchy
            // as their dots, so National Parks read as primary content.
            !park.is_national_park && { paddingHorizontal: 5, paddingVertical: 2, opacity: 0.75 },
          ]}
          onLayout={e => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            setPillW(prev => (prev === w ? prev : w));
          }}
        >
          <Text
            style={[
              styles.mapLabelText,
              { fontSize: park.is_national_park ? fontSize : fontSize - 1.5 },
              !park.is_national_park && { fontWeight: '600' },
            ]}
            numberOfLines={1}
          >
            {shortParkName(park.name)}
          </Text>
        </View>
      </View>
    </Marker>
  );
}

const FILTERS: Array<{ key: FilterStatus; dot: ColorValue; label: string }> = [
  { key: 'all',        dot: C.ink,       label: 'All'         },
  { key: 'visited',    dot: C.visited,   label: 'Visited'     },
  { key: 'bucketList', dot: C.bucket,    label: 'Bucket list' },
  { key: 'notVisited', dot: UNVISITED,   label: 'To go'       },
];

// ── Status pills ──────────────────────────────────────────────────────────────

const PILL_LABELS: Record<FilterStatus, string> = {
  all: 'All', visited: 'Visited', bucketList: 'Bucket', notVisited: 'To go',
};

// The design's row of status pills under the search bar (Dan, Dec 4: bring
// them back): "● 52 All · ● 16 Visited · ● 1 Bucket · ● 36 To go", each dot
// in its pin color, counted against the park types showing. The same choice
// as Status in Map options. A plain row, not a ScrollView: iOS 26 shades a
// scroll view's whole frame over the map. It shrink-wraps its pills so the
// map beside them still pans, and tightens up on narrow phones to fit.
function StatusPills({ options, active, dark, onSelect }: {
  options: StatusOption[];
  active: FilterStatus;
  dark: boolean;
  onSelect: (key: FilterStatus) => void;
}) {
  const onFill = dark ? '#F2EBDB' : '#1B1A16';
  const onInk = dark ? '#1B1A16' : '#FFFBF1';
  const narrow = useWindowDimensions().width < 390;
  return (
    <View style={[styles.statusPills, narrow && styles.statusPillsNarrow]}>
      {options.map(o => {
        const key = o.key as FilterStatus;
        const on = key === active;
        return (
          <GlassButton
            key={key}
            style={[styles.statusPill, narrow && styles.statusPillNarrow]}
            standard={false}
            tintColor={on ? onFill : undefined}
            fallbackColor={on ? onFill : undefined}
            onPress={() => { if (!on) { Haptics.selectionAsync(); onSelect(key); } }}
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${PILL_LABELS[key]}, ${o.count}`}
          >
            <View style={[styles.statusDot, { backgroundColor: on && key === 'all' ? onInk : o.dot }]} />
            <Text style={[styles.statusCount, on && { color: onInk }]}>{o.count}</Text>
            <Text style={[styles.statusLabel, on && { color: onInk }]}>{PILL_LABELS[key]}</Text>
          </GlassButton>
        );
      })}
    </View>
  );
}

// ── Search bar ────────────────────────────────────────────────────────────────

// Parks only (Dan, Dec 5): people are found from the Search tab.
function MapSearchBar({
  parks, closeSignal, onSelectPark,
}: {
  parks: ParkForMap[];
  closeSignal: number;
  onSelectPark: (p: ParkForMap) => void;
}) {
  const [query, setQuery]             = useState('');
  const [parkResults, setParkResults] = useState<ParkForMap[]>([]);
  const [open, setOpen]               = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close dropdown when the map is tapped
  useEffect(() => {
    if (closeSignal > 0) { setOpen(false); Keyboard.dismiss(); }
  }, [closeSignal]);

  const runSearch = useCallback((q: string) => {
    const trimmed = q.trim();
    if (!trimmed) { setParkResults([]); setOpen(false); return; }
    const lower = trimmed.toLowerCase();
    const matchedParks = parks.filter(p =>
      p.name.toLowerCase().includes(lower) ||
      p.states.toLowerCase().includes(lower) ||
      fullStateName(p.states).toLowerCase().includes(lower)
    ).slice(0, 5);
    setParkResults(matchedParks);
    setOpen(matchedParks.length > 0);
  }, [parks]);

  const handleChange = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => runSearch(q), 250);
  };

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    setQuery('');
    setParkResults([]);
    setOpen(false);
    Keyboard.dismiss();
  };

  return (
    <View>
      {/* Liquid Glass like the map's other controls (Dan, Dec 4: the solid
          bar was an eyesore over the map); a frosted fill without it. */}
      <View style={[styles.searchBar, glassControls && styles.searchBarGlass]}>
        {glassControls && <GlassIconBg borderRadius={SEARCH_H / 2} />}
        <Ionicons name="search" size={16} color={C.inkMute} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={handleChange}
          onFocus={() => { if (parkResults.length > 0) setOpen(true); }}
          placeholder="Parks or states…"
          accessibilityRole="search"
          placeholderTextColor={C.inkMute}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={clear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={16} color={C.inkMute} />
          </TouchableOpacity>
        )}
      </View>

      {open && (
        <View style={styles.searchResults}>
          {parkResults.length > 0 && (
            <>
              <Text style={styles.searchSectionTitle} accessibilityRole="header" accessibilityLabel="Parks">PARKS</Text>
              {parkResults.map(p => (
                <TouchableOpacity accessibilityRole="button"
                  key={p.park_code}
                  style={styles.searchRow}
                  onPress={() => { clear(); onSelectPark(p); }}
                  activeOpacity={0.7}
                >
                  <View style={styles.searchRowIcon}>
                    <Ionicons name="location" size={15} color={C.visited} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.searchRowTitle} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.searchRowSub} numberOfLines={1}>{p.states}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}
        </View>
      )}
    </View>
  );
}

// ── MapScreen ─────────────────────────────────────────────────────────────────

// iPad (Dan, Dec 11): the map runs under the floating sidebar, as in the
// design; the search bar, controls and park panel sit to the right of it.
export default function MapTab() {
  return (
    <TabInsets fullBleed>
      <MapScreen />
    </TabInsets>
  );
}

function MapScreen() {
  const { getToken } = useAuth();
  const T = useColors();
  const insets = useSafeAreaInsets();
  const topInset = useTopInset();
  // iPad with room beside the sidebar: the park sheet is a column on the
  // left (v2.1 redesign); narrower, it's the iPhone half sheet.
  const sidePanel = useMapSidePanel();
  // iPad: the map fills the screen under the sidebar, and its mapPadding
  // tells MapKit to keep that strip clear: regions are set, reported and
  // centered in the part to the sidebar's right, so `mapW` is that part's
  // width and everything below measures from its left edge.
  const side = sidebarSpace(usePadSidebar());
  const mapW = useContentWidth() - side;
  // Where a selected park should land across the screen: the middle of what
  // the side panel leaves visible.
  const panelRight = MAP_PANEL_INSET + MAP_PANEL_W;
  const sideTargetX = (panelRight + (mapW - panelRight) / 2) / mapW;
  const logButtonBottom = useLogButtonBottom();
  const router = useRouter();
  const { parkCode: focusParkCode, filter: focusFilter, zoomClose: focusZoomClose } = useLocalSearchParams<{ parkCode?: string; filter?: FilterStatus; zoomClose?: string }>();

  const [token, setToken]               = useState<string | null>(null);
  const [parks, setParks]               = useState<ParkForMap[]>([]);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [selectedPark, setSelectedPark] = useState<ParkForMap | null>(null);
  // A park's half sheet covers the map's lower half on iPhone (not iPad's side panel).
  const sheetOverMap = !!selectedPark && !sidePanel;
  // The park sheet's top edge (sheetPosition in park/[id].tsx: 0 = full,
  // SCREEN_H = gone). The map controls ride 12pt above it while it's open
  // and follow it live as it's dragged (Dan, Dec 17), up to the half
  // sheet's height; above that the sheet slides over them.
  const sheetPosition = useRef(new Animated.Value(SCREEN_H)).current;
  // The floating + hides while a park sheet is open here on iPhone (the
  // sheet's own Log a visit bar sits where it floats), and comes back when
  // the sheet closes or another tab shows. iPad's side column doesn't overlap.
  const sheetOver = !!selectedPark && !sidePanel;
  useFocusEffect(useCallback(() => {
    DeviceEventEmitter.emit(PARK_SHEET_EVENT, sheetOver);
    return () => { DeviceEventEmitter.emit(PARK_SHEET_EVENT, false); };
  }, [sheetOver]));
  // A sheet closed without its own close animation (a filter change, say)
  // still lets the controls back down.
  useEffect(() => {
    if (!selectedPark) Animated.timing(sheetPosition, { toValue: SCREEN_H, duration: 220, useNativeDriver: true }).start();
  }, [selectedPark, sheetPosition]);
  const [loading, setLoading]           = useState(true);
  // Kept mounted a beat past `loading` going false so the compass spinner can
  // fade out instead of popping off instantly.
  const [showLoadingOverlay, setShowLoadingOverlay] = useState(true);
  const loadingOpacity = useRef(new Animated.Value(1)).current;
  const [mapPressKey, setMapPressKey]   = useState(0);
  // The status pills wrap to a second row at larger text sizes, and the
  // park-type picker grows with its text, so what's under them goes by
  // their measured heights.
  const [pillsH, setPillsH] = useState(PILL_H);
  const [typeMenuH, setTypeMenuH] = useState(PILL_H);
  const [offlineFetchedAt, setOfflineFetchedAt] = useState<string | null>(null);
  const isOnline = useIsOnline();
  const hasLoadedRef = useRef(false);
  const mapRef = useRef<MapView>(null);

  // Compass (Dan, Dec 4): like Apple Maps, it shows once the map is rotated
  // off north, turns with it, and a tap swings the map back to north.
  // MapKit's own compass would sit under the search bar, and this version of
  // react-native-maps can't move it.
  const [heading, setHeading] = useState(0);
  const headingBusy = useRef(false);
  const readHeading = useCallback(() => {
    if (headingBusy.current || !mapRef.current) return;
    headingBusy.current = true;
    mapRef.current.getCamera()
      .then(c => setHeading(h => (Math.abs(h - c.heading) > 0.5 ? c.heading : h)))
      .catch(() => {})
      .finally(() => { headingBusy.current = false; });
  }, []);
  const offNorth = Math.min(((heading % 360) + 360) % 360, 360 - (((heading % 360) + 360) % 360)) > 1;
  const faceNorth = useCallback(() => {
    Haptics.selectionAsync();
    mapRef.current?.animateCamera({ heading: 0 }, { duration: 350 });
    setHeading(0);
  }, []);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  // The first tap on a park opens its sheet and draws its outline where it is.
  // A second tap, on the dot or the outline, shows the whole park above the
  // sheet with its visitor centers and campgrounds (Dan, Jan 1, 2027).
  const [asked, setAsked] = useState<{ code: string } | null>(null);
  const openCode = asked && asked.code === selectedPark?.park_code ? asked.code : null;
  const outline = useParkOutline(selectedPark?.park_code ?? null);
  const outlines = useMemo(() => outlineShapes(outline), [outline]);
  const places = useParkPlaces(openCode);
  // Once the map has come to rest on the park, so they pop in on a still map.
  const [settled, setSettled] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = (openCode && settled && places.find(p => p.id === pickedId)) || null;
  // Where the map was before it moved in on a park, for when the sheet closes.
  const beforeRef = useRef<MapRegion | null>(null);
  const flownRef = useRef<object | null>(null);
  const openSpan = useRef(0);
  // Opened from a park's page, this tab can be asked before its map has a size to fit the park into.
  const [mapReady, setMapReady] = useState(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current); }, [asked]);
  const selectPark = useCallback((park: ParkForMap | null) => {
    setSelectedPark(park);
    setAsked(a => (a && a.code !== park?.park_code ? null : a));
  }, []);
  const openPark = useCallback((code: string) => {
    setSettled(false);
    setPickedId(null);
    setAsked({ code });
  }, []);
  const { height: windowH, width: windowW } = useWindowDimensions();
  // Last ?parkCode= deep-link value already presented (see the effect below).
  const focusHandledRef = useRef<string | null>(null);
  const rawParksRef = useRef<Array<{
    park_code: string; name: string; states: string;
    latitude: string | null; longitude: string | null;
    description: string | null; image_url: string | null;
    is_national_park?: boolean; designation?: string | null;
  }>>([]);
  const currentRegionRef = useRef({ latitude: 39.0, longitude: -98.5, latitudeDelta: 35, longitudeDelta: 55 });
  // Drives the label declutter recompute below — kept separate from
  // currentRegionRef (read synchronously by zoomIn/zoomOut/goHome without waiting
  // on a re-render) since this one exists purely to trigger the useMemo.
  const [labelRegion, setLabelRegion] = useState(currentRegionRef.current);
  const [labelsEnabled, setLabelsEnabled] = useState(true);
  const [labelFontSize, setLabelFontSize] = useState(LABEL_FONT_DEFAULT);
  // One consolidated "Map Details" sheet (status + park types + labels)
  // instead of three separate floating pills — see MapDetailsSheet.
  const [mapDetailsOpen, setMapDetailsOpen] = useState(false);
  const isDarkScheme = useColorScheme() === 'dark';
  // Starts as the default (National Parks), then swaps to whatever the user's
  // set in Profile → Appearance, once that async read resolves — see
  // lib/settings' getDefaultParkTypes.
  const [enabledParkTypes, setEnabledParkTypes] = useState<Set<string>>(() => new Set(DEFAULT_PARK_TYPES));
  useEffect(() => { getDefaultParkTypes().then(keys => setEnabledParkTypes(new Set(keys))); }, []);

  // What the map opens on and goes back to (Settings › Default map view, v2.1
  // redesign): the phone's copy first, then the account's, in case another
  // phone saved a newer one. The account's only applies if nothing changed yet.
  const defaultFilterRef = useRef<FilterStatus>('all');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = SHOW_TO_FILTER[await getDefaultMapShow()];
      if (cancelled) return;
      defaultFilterRef.current = local;
      if (!focusFilter) setFilterStatus(f => (f === 'all' ? local : f));
      const tok = await getTokenRef.current().catch(() => null);
      const view = tok ? await syncDefaultMapView(tok) : null;
      if (cancelled || !view) return;
      const remote = SHOW_TO_FILTER[view.show];
      defaultFilterRef.current = remote;
      if (!focusFilter) setFilterStatus(f => (f === local ? remote : f));
      setEnabledParkTypes(prev => (prev.size === 1 && prev.has(DEFAULT_PARK_TYPES[0]) ? new Set(view.park_types) : prev));
    })();
    return () => { cancelled = true; };
  // Once, when the map first opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Last declutter result — fed back in as the sticky set so still-fitting
  // labels survive font-size changes and region nudges.
  const prevVisibleLabelsRef = useRef<Set<string>>(new Set());

  // Pins + status-filter counts respect the park-type filter; search
  // deliberately doesn't — you can still find and log a visit to any park
  // regardless of what the map is currently showing.
  const visibleParks = parks.filter(p => PARK_TYPES.some(t => enabledParkTypes.has(t.key) && t.match(p)));
  const parkTypeCounts: Record<string, number> = Object.fromEntries(
    PARK_TYPES.map(t => [t.key, parks.filter(t.match).length])
  );

  // Shared by the Map Details sheet's checklist and the quick-access chip
  // row below the search bar. Every chip's highlight is independent — tap
  // always just flips that one, regardless of whether "All" happens to be
  // active — no special-cased narrowing, which was the same gesture doing
  // two different things depending on invisible prior state.
  // At least one type always stays on: unticking the last one does nothing.
  const toggleParkType = useCallback((key: string) => {
    setEnabledParkTypes(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next.size ? next : prev;
    });
    selectPark(null);
  }, []);

  // The park-type menu's two actions: one designation alone, or all of them.
  // (Any-combination toggling stays in the Map Details sheet's checklist.)
  const showOnlyParkType = useCallback((key: string) => {
    setEnabledParkTypes(new Set([key]));
    selectPark(null);
  }, []);
  const showAllParkTypes = useCallback(() => {
    setEnabledParkTypes(new Set(PARK_TYPES.map(t => t.key)));
    selectPark(null);
  }, []);

  // "All Park Areas" turns every type on. Unticking it while everything's on
  // goes back to the default (National Parks), since at least one type
  // always stays on.
  const toggleAllParkTypes = useCallback(() => {
    setEnabledParkTypes(prev =>
      prev.size === PARK_TYPES.length ? new Set(DEFAULT_PARK_TYPES) : new Set(PARK_TYPES.map(t => t.key))
    );
    selectPark(null);
  }, []);

  const counts: Record<FilterStatus, number> = {
    all:        visibleParks.length,
    visited:    visibleParks.filter(p => p.status === 'visited').length,
    bucketList: visibleParks.filter(p => p.status === 'bucketList').length,
    // To go includes the bucket list, the same as its filter (below).
    notVisited: visibleParks.filter(p => p.status !== 'visited').length,
  };

  // Plain hex strings, not STATIC/dyn() DynamicColorIOS objects — these dots
  // render inside a plain View here so either would actually work, but kept
  // consistent with the same light/dark pairs used everywhere else.
  const statusOptions: StatusOption[] = FILTERS.map(f => ({
    key: f.key,
    label: f.label,
    count: counts[f.key],
    dot:
      f.key === 'all'        ? (isDarkScheme ? '#F0EAD9' : '#1B1A16') :
      f.key === 'visited'    ? (isDarkScheme ? '#5DB582' : '#2F7A4A') :
      f.key === 'bucketList' ? (isDarkScheme ? '#D9A63E' : '#C48A20') :
      UNVISITED,
  }));

  const filteredParks =
    filterStatus === 'all'        ? visibleParks :
    filterStatus === 'notVisited' ? visibleParks.filter(p => p.status === 'notVisited' || p.status === 'bucketList') :
    visibleParks.filter(p => p.status === filterStatus);

  // National parks (all of them) always get their own dot, never absorbed into a
  // cluster — they're the primary content, so density-hiding them at low zoom
  // would bury the exact pins someone opens the map to find. The tapped/
  // deep-linked park is exempted too — selection and sheet-anchoring both key
  // off its own marker and must never see it vanish into a cluster mid-interaction.
  const keepIndividualCodes = useMemo(() => {
    const s = new Set<string>();
    for (const p of filteredParks) if (p.is_national_park) s.add(p.park_code);
    if (selectedPark) s.add(selectedPark.park_code);
    if (focusParkCode) s.add(focusParkCode);
    return s;
  }, [filteredParks, selectedPark, focusParkCode]);

  const { individual: individualParks, clusters } = useMemo(
    () => computeClusters(filteredParks, labelRegion, keepIndividualCodes),
    [filteredParks, labelRegion, keepIndividualCodes]
  );

  // react-native-maps' iOS backing view (AIRMap) can throw an out-of-bounds
  // NSRangeException when many Marker children are added/removed in the same
  // commit (react-native-maps#5345, react/react-native#57872) — exactly what
  // a fast pinch-zoom triggers here when it crosses many cluster-dissolve
  // cells at once and individualParks' membership jumps by a lot in one tick.
  // Capping how many individual dots can appear/disappear per frame keeps
  // every single commit's marker-count delta small regardless of gesture
  // speed. Clusters themselves are never staged — there are only ever a
  // handful on screen, so swapping them freely is safe.
  const [renderedIndividualParks, setRenderedIndividualParks] = useState(individualParks);
  const rampRef = useRef<number | null>(null);

  useEffect(() => {
    if (rampRef.current != null) cancelAnimationFrame(rampRef.current);
    const targetCodes = new Set(individualParks.map(p => p.park_code));

    const step = () => {
      let converged = false;
      setRenderedIndividualParks(prev => {
        // Dots already showing take the latest park data (Dan, Dec 5): this
        // kept the old objects, so a park whose status changed after it was
        // first drawn (visits load after the cached park list) stayed "to
        // go" gray forever.
        const latest = new Map(individualParks.map(p => [p.park_code, p]));
        const refreshed = prev.map(p => latest.get(p.park_code) ?? p);
        const changed = refreshed.some((p, i) => p !== prev[i]);
        const prevCodes = new Set(prev.map(p => p.park_code));
        const toAdd = individualParks.filter(p => !prevCodes.has(p.park_code));
        const dropCodes = new Set(prev.filter(p => !targetCodes.has(p.park_code)).map(p => p.park_code));
        if (toAdd.length === 0 && dropCodes.size === 0) { converged = true; return changed ? refreshed : prev; }
        const addNow = toAdd.slice(0, STAGE_CHUNK);
        const dropNow = new Set([...dropCodes].slice(0, STAGE_CHUNK));
        return [...refreshed.filter(p => !dropNow.has(p.park_code)), ...addNow];
      });
      rampRef.current = converged ? null : requestAnimationFrame(step);
    };
    rampRef.current = requestAnimationFrame(step);

    return () => { if (rampRef.current != null) cancelAnimationFrame(rampRef.current); };
  }, [individualParks]);

  const visibleLabelCodes = useMemo(
    () => {
      const v = computeVisibleLabelCodes(
        renderedIndividualParks, labelRegion, labelFontSize / LABEL_FONT_DEFAULT, prevVisibleLabelsRef.current
      );
      prevVisibleLabelsRef.current = v;
      return v;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [renderedIndividualParks, labelRegion, labelFontSize]
  );

  const handleClusterPress = useCallback((cluster: ParkCluster) => {
    mapRef.current?.fitToCoordinates(
      cluster.parks.map(p => ({ latitude: p.latitude, longitude: p.longitude })),
      { edgePadding: { top: 80, right: 60, bottom: 200, left: 60 }, animated: true }
    );
  }, []);

  const mergeVisits = useCallback((
    parksData: typeof rawParksRef.current,
    visitsData: Array<{
      id: number; park_code: string; is_bucket_list: boolean;
      visited_date: string | null; end_date: string | null;
      title: string | null; notes: string | null; photos: string[] | null;
      visibility: string | null;
    }>
  ) => {
    const visitedSet    = new Set<string>();
    const bucketSet     = new Set<string>();
    const visitsPerPark: Record<string, VisitEntry[]> = {};

    for (const v of visitsData) {
      if (v.is_bucket_list) {
        bucketSet.add(v.park_code);
      } else if (v.visited_date) {
        visitedSet.add(v.park_code);
        if (!visitsPerPark[v.park_code]) visitsPerPark[v.park_code] = [];
        visitsPerPark[v.park_code].push({
          id: v.id,
          visited_date: v.visited_date,
          end_date: v.end_date,
          title: v.title,
          notes: v.notes,
        });
      }
    }

    const transformed: ParkForMap[] = parksData
      .filter(p => p.latitude && p.longitude)
      .map(p => {
        let status: ParkStatus = 'notVisited';
        if (visitedSet.has(p.park_code))     status = 'visited';
        else if (bucketSet.has(p.park_code)) status = 'bucketList';
        return {
          park_code:   p.park_code,
          name:        p.name,
          states:      p.states,
          latitude:    parseFloat(p.latitude!),
          longitude:   parseFloat(p.longitude!),
          status,
          description: p.description,
          image_url:   p.image_url,
          visits:      visitsPerPark[p.park_code] ?? [],
          // Defaults false for a stale offline cache predating this field —
          // self-heals on the next successful online fetch (which always
          // saves a fresh cache), so this is a narrow, temporary edge case.
          is_national_park: p.is_national_park ?? false,
          designation: p.designation ?? null,
        };
      });

    setParks(transformed);
  }, []);

  const loadVisits = useCallback(async () => {
    let tok: string | null;
    try { tok = await getTokenRef.current(); } catch { tok = null; }
    if (!tok) return;
    setToken(tok);
    try {
      const visitsData = await apiFetch<Array<{
        id: number; park_code: string; is_bucket_list: boolean;
        visited_date: string | null; end_date: string | null;
        title: string | null; notes: string | null; photos: string[] | null;
        visibility: string | null;
      }>>('/api/visits', tok);
      mergeVisits(rawParksRef.current, visitsData);
    } catch (e) {
      console.error('Map visits load failed:', e);
    }
  }, [mergeVisits]);

  const loadData = useCallback(async () => {
    let tok: string | null;
    try { tok = await getTokenRef.current(); } catch { tok = null; }
    if (tok) setToken(tok);
    const isFirstLoad = !hasLoadedRef.current;
    if (isFirstLoad) setLoading(true);

    let parksData: typeof rawParksRef.current | null = null;
    // Paint whatever's already downloaded instantly instead of blocking on the
    // network — the live fetch below still runs and replaces it once it lands.
    let cache = isFirstLoad ? await loadOfflineParks() : null;
    if (cache) {
      parksData = cache.parks;
      rawParksRef.current = cache.parks;
      mergeVisits(cache.parks, []);
      setOfflineFetchedAt(isOnline && tok ? null : cache.fetchedAt);
      setLoading(false);
      hasLoadedRef.current = true;
    }

    // No token also covers Clerk still bootstrapping (e.g. offline at
    // startup) — fall back to cache same as being offline rather than hang.
    //
    // NOT gated behind `!hasLoadedRef.current` — it used to be, which meant
    // a screen that had already loaded once while online (so hasLoadedRef
    // was already true) got NOTHING here after connectivity later dropped:
    // this whole block was skipped, parksData stayed null, and the function
    // returned early below without ever calling setOfflineFetchedAt. The
    // offline banner would just silently never appear for the rest of that
    // session, even though the app really was offline — going online→
    // offline mid-session (not just launching already offline) is exactly
    // when this needs to run.
    if (!isOnline || !tok) {
      cache ??= await loadOfflineParks();
      if (!cache) { setLoading(false); return; }
      parksData = cache.parks;
      setOfflineFetchedAt(cache.fetchedAt);
      hasLoadedRef.current = true;
    } else {
      try {
        parksData = await apiFetch<Array<{
          park_code: string; name: string; states: string;
          latitude: string | null; longitude: string | null;
          description: string | null; image_url: string | null;
          is_national_park?: boolean; designation?: string | null;
        }>>('/api/parks', tok);
        setOfflineFetchedAt(null);
        hasLoadedRef.current = true;
        saveOfflineParks(parksData); // silent background refresh of the offline cache
      } catch (e) {
        console.error('Map parks load failed, falling back to offline cache:', e);
        cache ??= await loadOfflineParks();
        if (cache) {
          parksData = cache.parks;
          setOfflineFetchedAt(cache.fetchedAt);
          hasLoadedRef.current = true;
        } else if (!hasLoadedRef.current) {
          setLoading(false);
          return;
        }
      }
    }
    if (!parksData) { setLoading(false); return; }
    rawParksRef.current = parksData;
    if (!tok) { setLoading(false); return; }
    try {
      const visitsData = await apiFetch<Array<{
        id: number; park_code: string; is_bucket_list: boolean;
        visited_date: string | null; end_date: string | null;
        title: string | null; notes: string | null; photos: string[] | null;
        visibility: string | null;
      }>>('/api/visits', tok);
      mergeVisits(parksData, visitsData);
    } catch (e) {
      console.error('Map visits load failed:', e);
      mergeVisits(parksData, []);
    } finally {
      setLoading(false);
    }
  }, [mergeVisits, isOnline]);

  // Parks are static — load once on mount. Visits change — reload on every focus.
  useEffect(() => { loadData(); }, [loadData]);

  // Fades the compass spinner out on completion instead of popping it off —
  // stays mounted through the animation, then unmounts once fully transparent.
  useEffect(() => {
    if (loading) {
      setShowLoadingOverlay(true);
      loadingOpacity.setValue(1);
    } else {
      Animated.timing(loadingOpacity, {
        toValue: 0, duration: 300, useNativeDriver: true,
      }).start(({ finished }) => { if (finished) setShowLoadingOverlay(false); });
    }
  }, [loading, loadingOpacity]);

  const loadVisitsRef = useRef(loadVisits);
  loadVisitsRef.current = loadVisits;
  // Refreshes parks/dot status on every focus-regain — which fires far more
  // often than just "switched tabs and back": pushing ANY screen on top of
  // the tabs navigator (log-visit, a journal entry, settings, ...) also
  // blurs then re-focuses this screen when it's dismissed, since the sheet
  // is inline here now rather than a screen of its own insulating it from
  // that. This used to also clear `selectedPark` on every focus-regain —
  // reasonable-sounding, but wrong: it meant tapping "Log a visit" from the
  // sheet, then closing the log-visit modal, silently lost the sheet
  // instead of returning to it. Left out on purpose now; nothing here
  // clears `selectedPark` except an explicit close (drag/tap-the-map/the
  // close button/mapTabPress) — see dismissSheet and its callers.
  useFocusEffect(useCallback(() => {
    loadVisitsRef.current();
  }, []));

  // The half sheet covers the bottom half of the screen — a dot tapped down
  // there would otherwise vanish under it the instant the sheet opens. Pan
  // (never zoom, so the park's actual size on screen doesn't change) to put
  // it in the visible top quarter instead, the same "make room for the
  // place card" move Apple Maps makes. A dot already in the top half is
  // left alone — this is a correction for the sheet hiding it, not a
  // general recenter-on-select.
  const revealAboveSheet = useCallback((park: ParkForMap) => {
    const r = currentRegionRef.current;
    // iPad: the panel is on the left, so move a dot it would cover sideways.
    if (sidePanel) {
      const xFrac = 0.5 + (park.longitude - r.longitude) / r.longitudeDelta;
      if (xFrac > panelRight / mapW + 0.04) return;
      mapRef.current?.animateToRegion(
        { ...r, longitude: park.longitude - (sideTargetX - 0.5) * r.longitudeDelta },
        350
      );
      return;
    }
    const yFracFromTop = 0.5 + (r.latitude - park.latitude) / r.latitudeDelta;
    if (yFracFromTop <= 0.5) return;
    mapRef.current?.animateToRegion(
      { ...r, latitude: park.latitude - 0.25 * r.latitudeDelta },
      350
    );
  }, [sidePanel, panelRight, mapW, sideTargetX]);

  // Marks the dot selected (bigger halo, visible beneath the sheet's half
  // detent) and presents the shared park profile page — ParkProfileScreen,
  // rendered inline near the bottom of this component's JSX (see
  // parkSheetProps below and its render site), keyed on park_code so
  // switching to a different park while one's already open remounts fresh
  // rather than reusing stale internal state. Never zooms — only pans, and
  // only if the sheet would otherwise hide the dot (see revealAboveSheet).
  // The map stays interactive underneath regardless (this is genuinely the
  // SAME screen, not a presented one — see park/[id].tsx's ParkDetailRoute
  // comment for why that matters), so tapping another dot just swaps
  // `selectedPark` in place instead of stacking anything.
  const handleSelectPark = useCallback((park: ParkForMap) => {
    selectPark(park);
    revealAboveSheet(park);
  }, [selectPark, revealAboveSheet]);

  const selectedCode = selectedPark?.park_code;
  const handleDotPress = useCallback((park: ParkForMap) => {
    if (park.park_code === selectedCode) openPark(park.park_code);
    else handleSelectPark(park);
  }, [selectedCode, openPark, handleSelectPark]);

  // Fits the whole park into what the sheet (or iPad's side panel) leaves.
  const fitPark = ({ latitude: lat, longitude: lng }: ParkForMap) => {
    const region = regionFor(
      outline ? outlineView(outline, places) : [lng - 0.06, lat - 0.06, lng + 0.06, lat + 0.06],
      sidePanel
        ? { left: panelRight + 28, right: mapW - 76, top: topInset + 76, bottom: windowH - insets.bottom - 60 }
        : { left: 28, right: mapW - 28, top: topInset + 62 + pillsH + 8 + typeMenuH + 12, bottom: HALF_SHEET_Y - 20 },
      mapW, windowH,
    );
    openSpan.current = region.longitudeDelta;
    mapRef.current?.animateToRegion(region, 650);
  };
  // iPad: the window changed size with a park open. Once the map has its new
  // size, the park goes back to where the sheet doesn't cover it.
  const refitPark = useRef(() => {});
  refitPark.current = () => {
    if (!selectedPark) return;
    if (openCode) fitPark(selectedPark); else revealAboveSheet(selectedPark);
  };
  const sizedRef = useRef({ windowW, windowH });
  useEffect(() => {
    if (sizedRef.current.windowW === windowW && sizedRef.current.windowH === windowH) return;
    sizedRef.current = { windowW, windowH };
    // With no sheet open its position still means "gone", at the new height.
    if (!selectedCode) { sheetPosition.stopAnimation(); sheetPosition.setValue(windowH); }
    const t = setTimeout(() => refitPark.current(), 600);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowW, windowH]);

  // Move in on the park once its outline is in, or is known not to be coming.
  useEffect(() => {
    if (!mapReady || !asked || !openCode || !selectedPark || flownRef.current === asked) return;
    const go = () => {
      flownRef.current = asked;
      const now = currentRegionRef.current;
      if (!beforeRef.current || now.longitudeDelta > beforeRef.current.longitudeDelta) beforeRef.current = now;
      fitPark(selectedPark);
      settleTimer.current = setTimeout(() => setSettled(true), 800);
    };
    if (outline !== null) { go(); return; }
    const t = setTimeout(go, 1200);
    return () => clearTimeout(t);
  // Only a new ask, or its outline arriving, moves the map.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, asked, openCode, outline]);

  const pickPlace = (place: ParkPlace) => {
    if (place.id === pickedId) { setPickedId(null); return; }
    setPickedId(place.id);
    // Its name sits at the bottom of what the sheet leaves: a marker under there moves up.
    const r = currentRegionRef.current;
    const y = windowH * (0.5 + (r.latitude - place.latitude) / r.latitudeDelta);
    const lowest = HALF_SHEET_Y - 88;
    if (sidePanel || y <= lowest) return;
    mapRef.current?.animateToRegion({ ...r, latitude: r.latitude - ((y - lowest) / windowH) * r.latitudeDelta }, 300);
  };

  // The sheet closed: back to where the map was, unless it's been zoomed out since.
  useEffect(() => {
    if (selectedCode) return;
    const before = beforeRef.current;
    beforeRef.current = null;
    if (before && currentRegionRef.current.longitudeDelta < before.longitudeDelta * 0.9) mapRef.current?.animateToRegion(before, 550);
  }, [selectedCode]);

  // From the search bar the park can be anywhere, off screen included, so
  // the map always moves to it (Dan, Dec 5): same zoom, the park a quarter
  // of the way down, above the half sheet (iPad: right of the side panel).
  const handleSearchPark = useCallback((park: ParkForMap) => {
    beforeRef.current = null;
    selectPark(park);
    const r = currentRegionRef.current;
    mapRef.current?.animateToRegion(
      sidePanel
        ? { ...r, latitude: park.latitude, longitude: park.longitude - (sideTargetX - 0.5) * r.longitudeDelta }
        : { ...r, latitude: park.latitude - 0.25 * r.latitudeDelta, longitude: park.longitude },
      400
    );
  }, [sidePanel, sideTargetX]);

  const zoomToCoords = useCallback((latitude: number, longitude: number) => {
    beforeRef.current = null;
    const delta = 0.08;
    mapRef.current?.animateToRegion({ latitude, longitude, latitudeDelta: delta, longitudeDelta: delta }, 500);
  }, []);

  const zoomToCurrentLocation = useCallback(async () => {
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      zoomToCoords(pos.coords.latitude, pos.coords.longitude);
    } catch { /* location temporarily unavailable — no-op */ }
  }, [zoomToCoords]);

  // The locate button asks only when tapped: the primer sheet first, or
  // "Location is off" with Open Settings if it was turned off (v2.1 redesign).
  const handleLocatePress = useCallback(async () => {
    if (await ensureLocationPermission()) zoomToCurrentLocation();
  }, [zoomToCurrentLocation]);

  // Deep links (park profile's "View on full map", passport stats) land here
  // with ?parkCode=X. Present that park's sheet exactly once per arrival:
  // consume the param immediately, with the ref bridging the frames until
  // the cleared param propagates — this effect re-runs on every parks
  // refresh, and a re-run must not re-present the sheet.
  useEffect(() => {
    if (!focusParkCode) { focusHandledRef.current = null; return; }
    if (parks.length === 0 || focusHandledRef.current === focusParkCode) return;
    const park = parks.find(p => p.park_code === focusParkCode);
    if (!park) return;
    focusHandledRef.current = focusParkCode;
    router.setParams({ parkCode: undefined, zoomClose: undefined });
    handleSelectPark(park);
    // Opt-in only (park profile's "View on full map" sets it) — the
    // passport stats deep-link hits this same param and should keep its
    // existing pan-only behavior, not suddenly start zooming in close too.
    if (focusZoomClose) openPark(park.park_code);
  }, [focusParkCode, focusZoomClose, parks, handleSelectPark, router, openPark]);

  // Lets other screens (e.g. the passport's Bucket stat) deep-link straight into
  // a pre-filtered map instead of dumping the user on "All" and making them tap it.
  useEffect(() => {
    if (!focusFilter) return;
    setFilterStatus(focusFilter);
  }, [focusFilter]);

  const zoomIn = useCallback(() => {
    const r = currentRegionRef.current;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: Math.max(r.latitudeDelta / 2, 0.005), longitudeDelta: Math.max(r.longitudeDelta / 2, 0.005) },
      300
    );
  }, []);

  const zoomOut = useCallback(() => {
    const r = currentRegionRef.current;
    mapRef.current?.animateToRegion(
      { ...r, latitudeDelta: Math.min(r.latitudeDelta * 2, 120), longitudeDelta: Math.min(r.longitudeDelta * 2, 120) },
      300
    );
  }, []);

  const goHome = useCallback(() => {
    beforeRef.current = null;
    mapRef.current?.animateToRegion(
      { latitude: 39.0, longitude: -98.5, latitudeDelta: 35, longitudeDelta: 55 },
      500
    );
    // Matches the tab bar's own re-press reset (mapTabPress below) — the
    // status filter is part of "the default first view" too, not just
    // camera position. Doesn't touch enabledParkTypes/labels, same as
    // mapTabPress — those aren't part of "home", just the status filter.
    setFilterStatus(defaultFilterRef.current);
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('mapTabPress', () => {
      // Same animate-then-clear path as tapping the map itself (see
      // MapView onPress below) — an open sheet needs to slide away, not
      // instantly vanish, when the tab bar's own map button resets the
      // view. selectedPark is cleared by the sheet's own onDismiss once
      // that animation finishes, not here. Filter/home reset stay
      // immediate either way — hidden behind the closing sheet at full,
      // and harmless to have already settled by the time it clears at half.
      if (selectedPark != null) {
        DeviceEventEmitter.emit('dismissParkSheet');
      }
      setFilterStatus(defaultFilterRef.current);
      goHome();
    });
    return () => sub.remove();
  }, [goHome, selectedPark]);

  // "View on full map" from the INLINE sheet (park/[id].tsx, inSheet) —
  // map.tsx is already mounted/focused in that case (the sheet is a child
  // of this very screen), so a direct event is reliable, unlike the pushed-
  // page case below which uses the existing parkCode/zoomClose deep-link
  // params instead (map.tsx may not even be mounted yet when that fires).
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'zoomToParkOnMap',
      ({ parkCode }: { parkCode: string }) => openPark(parkCode)
    );
    return () => sub.remove();
  }, [openPark]);

  // The right stack sits above the floating Log a visit button; My location
  // sits alone at the bottom-left.
  const rightControlsBottom = logButtonBottom + LOG_BUTTON_SIZE + 12;
  const leftControlsBottom = insets.bottom + 68;
  const rightLift = Math.max(0, HALF_SHEET_TOP_FROM_BOTTOM + 12 - rightControlsBottom);
  const leftLift = Math.max(0, HALF_SHEET_TOP_FROM_BOTTOM + 12 - leftControlsBottom);
  // 1:1 with the sheet's top edge between where it reaches the controls and
  // the half sheet; iPad's side column doesn't cover them, so they stay put.
  const rideSheet = (lift: number) => (sidePanel || lift <= 0 ? 0 : sheetPosition.interpolate({
    inputRange: [HALF_SHEET_Y, HALF_SHEET_Y + lift], outputRange: [-lift, 0], extrapolate: 'clamp',
  }));

  return (
    <View style={styles.screen}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        initialRegion={{
          latitude:       39.0,
          longitude:      -98.5,
          latitudeDelta:  35,
          longitudeDelta: 55,
        }}
        // iPad: MapKit keeps the sidebar's strip clear (centering, regions,
        // Apple's logo and Legal link) while the map still draws under it.
        mapPadding={side ? { top: 0, right: 0, bottom: 0, left: side } : undefined}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        onMapReady={() => setMapReady(true)}
        onRegionChange={readHeading}
        onRegionChangeComplete={region => {
          readHeading();
          currentRegionRef.current = region;
          setLabelRegion(region);
          // Zoomed well back out by hand: the park goes back to a dot.
          if (settled && openCode && region.longitudeDelta > openSpan.current * 4) setAsked(null);
        }}
        onPress={e => {
          const at = e.nativeEvent.coordinate;
          if (selectedCode && outline && at && inOutline(outline, at.longitude, at.latitude)) {
            // Already up close, a tap inside the park only puts away a picked place.
            if (openCode) setPickedId(null); else openPark(selectedCode);
            return;
          }
          // ParkProfileScreen's own root View sets pointerEvents:box-none
          // over the "gap" area above a half-height peek, so THIS handler
          // is what actually receives a tap there (the sheet's own content
          // stays interactive regardless — box-none only affects
          // otherwise-empty area). Emitting rather than clearing
          // selectedPark directly: only the sheet itself knows how to
          // close with its own animation (dismissSheet), so it listens for
          // this and drives its own dismissal, which THEN calls onDismiss
          // (below) to clear selectedPark once the animation finishes —
          // clearing it here instead would yank the sheet away instantly,
          // mid-animation.
          if (selectedPark != null) {
            DeviceEventEmitter.emit('dismissParkSheet');
          }
          setMapPressKey(k => k + 1);
        }}
      >
        {selectedPark && outlines.map((o, i) => (
          <MapPolygon
            key={`${selectedPark.park_code}-${i}`}
            coordinates={o.edge}
            holes={o.holes}
            strokeColor={outlineColor(selectedPark.status, isDarkScheme)}
            strokeWidth={2}
            fillColor={`${outlineColor(selectedPark.status, isDarkScheme)}2E`}
          />
        ))}
        {clusters.map(cluster => (
          <ParkClusterMarker key={`cluster-${cluster.id}`} cluster={cluster} onPress={handleClusterPress} faded={!!openCode} />
        ))}
        {renderedIndividualParks.map(park => (
          <ParkMapMarker
            key={park.park_code}
            park={park}
            selected={selectedPark?.park_code === park.park_code}
            onSelect={handleDotPress}
            // Up close the outline stands in for the dot.
            opacity={!openCode ? 1 : openCode !== park.park_code ? FADED : outline ? 0 : 1}
          />
        ))}
        {labelsEnabled && renderedIndividualParks.filter(park => visibleLabelCodes.has(park.park_code) && !(outline && park.park_code === openCode)).map(park => (
          // fontSize in the key: a size change fully remounts the marker so it
          // re-measures through the reliable initial-mount path — resetting
          // measurement state in place left pills invisible, because a mounted
          // marker view on Apple Maps never re-fires onLayout.
          <ParkLabelMarker key={`label-${park.park_code}-${labelFontSize}`} park={park} onSelect={handleDotPress} fontSize={labelFontSize} />
        ))}
        {openCode && settled && places.map(p => (
          <PlaceMarker key={p.id} place={p} on={p.id === pickedId} onPress={() => pickPlace(p)} zBase={6} />
        ))}
      </MapView>

      {showLoadingOverlay && (
        <Animated.View style={[styles.mapLoadingOverlay, { opacity: loadingOpacity }]} pointerEvents="none">
          <CompassSpinner size={36} dark />
        </Animated.View>
      )}

      {/* iPad: everything on the map sits to the right of the sidebar. */}
      <View style={[StyleSheet.absoluteFill, { left: side }]} pointerEvents="box-none">
      {/* Map controls — Apple Maps' own grouping: independent buttons (Map
          Details, home) are circles, while the zoom pair share one rounded
          capsule split by a hairline divider — two separately-tappable
          halves, not two separate boxes. Single column, anchored by its
          bottom edge, so adding/removing buttons just grows it upward. */}
      {/* Stacked above the tab bar's floating Log a visit button. */}
      {/* Liquid Glass circles (v2.1 redesign); the zoom pair shares one capsule. */}
      <Animated.View
        style={[styles.mapControls, {
          bottom: rightControlsBottom,
          transform: [{ translateY: rideSheet(rightLift) }],
        }]}
      >
        {/* While a park's half sheet is open on iPhone only Home stays: the
            map above the sheet is small, and the rest crowded it (Dan, Dec 5). */}
        {offNorth && !sheetOverMap && (
          <GlassButton style={styles.mapControlCircle} onPress={faceNorth} accessibilityLabel="Point the map north">
            <CompassNeedle heading={heading} />
          </GlassButton>
        )}

        {!sheetOverMap && (
          <GlassButton style={styles.mapControlCircle} onPress={() => setMapDetailsOpen(true)} accessibilityLabel="Map options">
            <Ionicons name="options-outline" size={20} color={CONTROL_INK} />
          </GlassButton>
        )}

        {!sheetOverMap && (
        <View style={styles.zoomGroup}>
          {glassControls && GlassView
            ? <GlassView style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} glassEffectStyle="regular" />
            : <View style={[StyleSheet.absoluteFill, styles.controlFallback]} />}
          <TouchableOpacity accessibilityRole="button" style={styles.zoomBtn} onPress={zoomIn} activeOpacity={0.75} accessibilityLabel="Zoom in">
            <Ionicons name="add" size={22} color={CONTROL_INK} />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity accessibilityRole="button" style={styles.zoomBtn} onPress={zoomOut} activeOpacity={0.75} accessibilityLabel="Zoom out">
            <Ionicons name="remove" size={22} color={CONTROL_INK} />
          </TouchableOpacity>
        </View>
        )}

        <GlassButton style={styles.mapControlCircle} onPress={goHome} accessibilityLabel="Show the whole country">
          <Ionicons name="home-outline" size={17} color={CONTROL_INK} />
        </GlassButton>
      </Animated.View>

      {/* My location, alone at the bottom-left. */}
      <Animated.View
        style={[styles.mapControlsLeft, {
          bottom: leftControlsBottom,
          transform: [{ translateY: rideSheet(leftLift) }],
        }]}
      >
        <GlassButton style={styles.mapControlCircle} onPress={handleLocatePress} accessibilityLabel="My location">
          <LineIcon name="locate" size={19} strokeWidth={1.9} color={T.primary} />
        </GlassButton>
      </Animated.View>

      {/* The visitor center or campground that was tapped, between Locate and Home. */}
      {picked && (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[styles.pickedWrap, {
            bottom: leftControlsBottom,
            transform: [{ translateY: rideSheet(leftLift) }],
          }, sidePanel && { left: panelRight + 14 }]}
          pointerEvents="box-none"
        >
          <View style={styles.picked}>
            <View style={styles.pickedWords}>
              <Text style={styles.pickedName} numberOfLines={2}>{picked.name}</Text>
              <Text style={styles.pickedLine}>{placeLine(picked)}</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="link"
              accessibilityLabel={`Directions to ${picked.name}`}
              hitSlop={12}
              onPress={() => Linking.openURL(`https://maps.apple.com/?daddr=${picked.latitude},${picked.longitude}`).catch(() => {})}
            >
              <Text style={[styles.pickedLink, { color: T.primary }]}>Directions</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      {/* Search — rendered before the sheet so results overlay the map
          chrome but not the other way around. */}
      <View style={[styles.searchBarWrap, { top: topInset + 12 }]}>
        <MapSearchBar
          parks={parks}
          closeSignal={mapPressKey}
          onSelectPark={handleSearchPark}
        />
      </View>

      <View
        style={[styles.statusPillsWrap, { top: topInset + 62 }]}
        pointerEvents="box-none"
        onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); if (h !== pillsH) setPillsH(h); }}
      >
        <StatusPills
          options={statusOptions}
          active={filterStatus}
          dark={isDarkScheme}
          onSelect={key => { setFilterStatus(key); selectPark(null); }}
        />
      </View>

      {/* Park-type picker — "Showing: National Parks ⌄". One tap away instead
          of buried in the Map Details sheet, whose checklist (any combination,
          via toggleParkType) it shares enabledParkTypes with. Was a scrolling
          chip row — see ParkTypeMenu for why it isn't any more. */}
      <View
        style={[styles.parkTypeMenuWrap, { top: topInset + 62 + pillsH + 8 }]}
        onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); if (h !== typeMenuH) setTypeMenuH(h); }}
      >
        <ParkTypeMenu
          floating
          enabled={enabledParkTypes}
          counts={parkTypeCounts}
          onSelectOnly={showOnlyParkType}
          onSelectAll={showAllParkTypes}
        />
      </View>

      {offlineFetchedAt && (
        // zIndex required, not optional — searchBarWrap(40)/parkTypeMenuWrap(39)/
        // mapControls(31) all set one, and once ANY sibling does, plain JSX
        // order stops deciding paint order for the rest of them too.
        <View style={{ position: 'absolute', top: topInset + 62 + pillsH + 8 + typeMenuH + 8, left: 0, right: 0, zIndex: 38 }} pointerEvents="none">
          <OfflineBanner fetchedAt={offlineFetchedAt} style={{ marginHorizontal: 14 }} />
        </View>
      )}

      {/* The park sheet itself. Rendered last so it paints over everything
          above BY DEFAULT, but several map overlays (searchBarWrap: 40,
          mapControls: 31, filterPillWrap/mapLoadingOverlay: 20) set an
          explicit zIndex — once ANY sibling does that, plain JSX order no
          longer decides stacking against it, so the sheet needs its own
          zIndex higher than all of them too, not just to come last. Kept
          on this wrapper rather than baked into ParkProfileScreen's own
          root style since it's specifically about outranking map.tsx's
          OTHER overlays — a concern that belongs where those zIndex values
          are visible together, not hardcoded into the shared component
          that also renders as the plain pushed page. box-none so the
          wrapper itself doesn't shadow the map interactivity fix (see this
          file's own memory note on activityState/pointerEvents ancestors —
          same class of bug: any plain wrapper here needs box-none too, or
          it silently re-blocks the gap). Keyed on park_code so switching
          to a different park while one's open remounts fresh (see
          handleSelectPark) rather than reusing stale internal state. */}
      {selectedPark && (
        // iPad: a floating card inset at the top and bottom, so its pull
        // pill stays visible (Dan, Dec 5).
        <View style={[styles.sheetWrap, sidePanel && styles.sheetWrapSide, sidePanel && { top: topInset + 10, bottom: MAP_PANEL_INSET }]} pointerEvents="box-none">
          <ParkProfileScreen
            key={selectedPark.park_code}
            {...parkSheetProps(selectedPark)}
            inSheet
            sheetPosition={sheetPosition}
            onDismiss={() => selectPark(null)}
          />
        </View>
      )}
      </View>

      {mapDetailsOpen && (
        <MapDetailsSheet
          onClose={() => setMapDetailsOpen(false)}
          statusOptions={statusOptions}
          activeStatus={filterStatus}
          onSelectStatus={(key) => { setFilterStatus(key as FilterStatus); selectPark(null); }}
          enabledParkTypes={enabledParkTypes}
          parkTypeCounts={parkTypeCounts}
          onToggleParkType={toggleParkType}
          onToggleAllParkTypes={toggleAllParkTypes}
          labelsEnabled={labelsEnabled}
          onLabelsEnabledChange={setLabelsEnabled}
          labelFontSize={labelFontSize}
          onLabelFontSizeChange={setLabelFontSize}
          labelFontMin={LABEL_FONT_MIN}
          labelFontMax={LABEL_FONT_MAX}
        />
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#CECDBC',
  },
  // Highest of every other zIndex in this file (searchBarWrap's 40 is the
  // current max) — see the render site's comment for why this needs to
  // beat them explicitly rather than relying on JSX order.
  sheetWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 50,
  },
  // iPad: a column on the left instead of the full width.
  sheetWrapSide: {
    right: undefined,
    left: MAP_PANEL_INSET,
    width: MAP_PANEL_W,
  },

  // Search bar
  searchBarWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 40,
    elevation: 10,
  },
  statusPillsWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 39,
    elevation: 9,
  },
  // Sized to its pills (not the full width).
  statusPills: { alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 14, gap: 5 },
  statusPillsNarrow: { marginHorizontal: 12, gap: 4 },
  statusPill: {
    minHeight: PILL_H,
    borderRadius: PILL_H / 2,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusPillNarrow: { paddingHorizontal: 8, gap: 4 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusCount: { fontSize: 13, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] },
  statusLabel: { fontSize: 13, fontWeight: '600', color: C.inkSoft, marginLeft: -1 },
  // No `right` — shrink-wraps the pill, so the rest of that strip of map
  // stays pannable.
  parkTypeMenuWrap: {
    position: 'absolute',
    left: 14,
    zIndex: 39,
    elevation: 9,
  },
  // Same input bar shape as the header's SearchOverlay (12pt radius, 10pt
  // vertical padding, 15pt text) — but filled with the warm translucent white
  // all the other floating map chrome (control buttons, filter pill) uses,
  // plus a soft shadow the overlay doesn't need.
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: dyn('rgba(255,251,241,0.93)', 'rgba(32,29,23,0.93)'),
    borderWidth: 0.5,
    borderColor: C.hairline,
    // A full pill (iOS 26's rounded search bar). A fixed height so the glass
    // can be given the same radius (it ignores its parent's clipping).
    height: SEARCH_H,
    borderRadius: SEARCH_H / 2,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  searchBarGlass: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    overflow: 'hidden',
    shadowOpacity: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: C.ink,
    padding: 0,
  },
  searchResults: {
    marginTop: 6,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
    borderRadius: 14,
    paddingBottom: 6,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  searchSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.inkMute,
    letterSpacing: 0.8,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 2,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  searchRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRowTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: C.ink,
  },
  searchRowSub: {
    fontSize: 13,
    color: C.inkMute,
    marginTop: 1,
  },

  // Park name labels (floating, next to each dot)
  mapLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mapLabelPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: C.hairline,
    backgroundColor: dyn('rgba(255,251,241,0.9)', 'rgba(32,29,23,0.9)'),
  },
  mapLabelText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: C.ink,
  },
  mapControls: {
    position: 'absolute',
    right: 14,
    zIndex: 31,
    flexDirection: 'column',
    gap: 8,
  },
  mapControlsLeft: {
    position: 'absolute',
    left: 14,
    zIndex: 31,
  },
  pickedWrap: {
    position: 'absolute',
    left: 68, right: 68,
    zIndex: 31,
    alignItems: 'center',
  },
  picked: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    minHeight: 44, maxWidth: 420,
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  pickedWords: { flexShrink: 1 },
  pickedName: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  pickedLine: { fontSize: 12, color: C.inkMute },
  pickedLink: { fontSize: 13.5, fontWeight: '700' },
  mapControlCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomGroup: {
    width: 44,
    borderRadius: 22,
    overflow: 'hidden',
  },
  // Without Liquid Glass (older iOS, Expo Go): the old translucent fill.
  controlFallback: {
    borderRadius: 22,
    backgroundColor: dyn('rgba(255,251,241,0.93)', 'rgba(32,29,23,0.93)'),
  },
  zoomBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: C.hairline,
  },
  mapLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
});
