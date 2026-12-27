import {
  AccessibilityInfo, ActivityIndicator, Animated, DeviceEventEmitter, Dimensions, FlatList, Image, InteractionManager, Linking, Modal,
  PanResponder, Pressable, ScrollView, Share, StyleSheet, TouchableOpacity, View,
  useColorScheme, useWindowDimensions,
  type ColorValue, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Reanimated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { BlurView } from 'expo-blur';

// Lets RN Animated drive the blur's `intensity` prop (JS driver — see the
// scroll listener's blurAnim note).
const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);
import { useAuth, useUser } from '@clerk/clerk-expo';
import { PostCard, type FeedPost } from '@/components/PostCard';
import { MenuView } from '@react-native-menu/menu';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { distanceMiles } from '@/lib/location';
import { GlassIconBg } from '@/components/GlassIconBg';
import { GlassButton } from '@/components/GlassButton';
import { liquidGlassAvailable } from '@/lib/glass';
import { MAP_PANEL_W, useCardScale, useFeedColumns, useLargeText } from '@/lib/responsive';
import { statesLabel } from '@/lib/stateNames';
import { STATIC as C, useColors, colorStr } from '@/lib/palette';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { parkColor, parkGradient } from '@/lib/parkColors';
import { openImageLightbox } from '@/lib/imageLightbox';
import { FriendsVisitedSheet } from '@/components/FriendsVisitedSheet';
import { VisitPickerSheet } from '@/components/VisitPickerSheet';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Avatar } from '@/components/Avatar';
import { useContentWidth, useMapSidePanel, useTabBarSpace } from '@/lib/tabBar';
import { useIsOnline } from '@/lib/network';
import type { ParkDetail, NpsData, NpsImage, ParkVisitorsSummary } from '@/lib/api';
import { loadOfflineParks, loadOfflineParksNps } from '@/lib/offlineParks';
import { npsImage } from '@/lib/npsImage';
import { ParkGuideCard } from '@/components/ParkGuideCard';
import { useFormatTemp, useTemperatureUnit } from '@/lib/temperature';
import { useDistanceUnit } from '@/lib/distance';
import { fmtMilesAway } from '@parkquest/types';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
let SW = Dimensions.get('window').width;
// The body column's widest (iPad).
const READING_W = 760;
let SH = Dimensions.get('window').height;
// The sheet's resting "peek" position — its top edge sits halfway down the
// screen. Full is 0 (true top); dismissed is SH (fully below the screen).
let SHEET_PEEK = SH * 0.5;
// iPad windows change size (rotation, Split View, Stage Manager), and a
// sheet sized for the old one hung its pinned Log a visit bar off screen.
// Kept current here; the screen re-renders on the same change through
// useWindowDimensions, and the gesture handlers read these when they run.
Dimensions.addEventListener('change', ({ window }) => {
  SW = window.width;
  SH = window.height;
  SHEET_PEEK = SH * 0.5;
});
// photoStripItem's height (72) + photoStrip's paddingVertical (12) * 2 —
// given explicitly to BOTH the skeleton and the real strip's ScrollView
// (see the photo strip below) so they share one exact, numeric height
// instead of each auto-sizing from content and possibly landing a pixel or
// two apart — a horizontal ScrollView with only contentContainerStyle set
// (no explicit style/height) doesn't reliably auto-size to precisely match
// a plain View using the same padding, which is what caused a small pop
// even once the skeleton's padding/item-height matched the real strip's.
const PHOTO_STRIP_HEIGHT = 96;
// Photo strip boxes, and the most photos it lists.
const STRIP_ITEM_W = 110;
const STRIP_MAX = 12;

// Local luminance of an image at a normalized (x, y) point, decoded from a
// spatial blurhash by evaluating the full DCT — no pixel access and no new
// dependencies. Lets each header button pick its ink from the region of the
// cover actually behind it instead of the whole-image average (a bright sky
// on the right shouldn't force dark ink on a button over dark trees on the
// left). Positions are approximate — the hash is in source-image space and
// the hero is cover-cropped — but blurhash is so low-pass it doesn't matter.
const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
function linearToSrgb(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}
// Hero photo url → a detailed blurhash of a tiny copy, for the session (see
// headerLight).
const heroHashCache = new Map<string, string>();
// Each park's "who's visited", from this session (see visitors).
const visitorsCache = new Map<string, ParkVisitorsSummary>();
// The tiny copy of a hero photo the header reads its brightness from:
// nps.gov resizes on request, so this is a few KB and quick to encode.
// Any other host uses the photo itself.
const inkSampleUrl = (url: string) =>
  /[?&]width=\d+/.test(url) ? url.replace(/([?&]width=)\d+/, '$1200') : url;
// The hero's height before the status bar: 320 on phones and in the map's
// sheet. On wide screens (iPad) 30% of the window's height, 260 to 380: a
// full-width photo that tall showed little of itself and pushed the page
// below the fold (Dan, Dec 11), so the strip, the stats and Info show at once.
const heroBaseFor = (inSheet: boolean, winW: number, winH: number) =>
  inSheet || winW < 600 ? HERO_MAX : Math.round(Math.min(Math.max(winH * 0.3, 260), 380));

function blurhashLumaAt(hash: string, x: number, y: number): number {
  const b83 = (s: string) => { let v = 0; for (const ch of s) v = v * 83 + B83.indexOf(ch); return v; };
  const sizeFlag = B83.indexOf(hash[0]);
  const numX = (sizeFlag % 9) + 1;
  const numY = Math.floor(sizeFlag / 9) + 1;
  const maxAc = (B83.indexOf(hash[1]) + 1) / 166;
  // AC values are quantized to 19 levels per channel with a signed-square curve
  const ac = (q: number) => { const t = (q - 9) / 9; return Math.sign(t) * t * t * maxAc; };
  let r = 0, g = 0, b = 0;
  for (let j = 0; j < numY; j++) {
    for (let i = 0; i < numX; i++) {
      const basis = Math.cos(Math.PI * i * x) * Math.cos(Math.PI * j * y);
      const idx = i + j * numX;
      if (idx === 0) {
        const v = b83(hash.slice(2, 6));
        r += srgbToLinear((v >> 16) & 255) * basis;
        g += srgbToLinear((v >> 8) & 255) * basis;
        b += srgbToLinear(v & 255) * basis;
      } else {
        const v = b83(hash.slice(4 + idx * 2, 6 + idx * 2));
        r += ac(Math.floor(v / 361)) * basis;
        g += ac(Math.floor(v / 19) % 19) * basis;
        b += ac(v % 19) * basis;
      }
    }
  }
  return 0.299 * linearToSrgb(r) + 0.587 * linearToSrgb(g) + 0.114 * linearToSrgb(b);
}

// Hero collapses down to `barHeight` (derived from headerTop below, near
// the other hero interpolations) as the page scrolls, and stretches taller
// than HERO_MAX on overscroll (see the hero interpolations).
const HERO_MAX = 320;

// ── Types ─────────────────────────────────────────────────────────────────────

// Same shape as the base parks list (lib/api.ts's ParkDetail) — kept as a local
// alias since this file refers to it as `Park` throughout.
type Park = ParkDetail;

interface Visit {
  id: number;
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
  end_date: string | null;
  title: string | null;
  notes: string | null;
  highlight: string | null;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  weather_conditions: string[] | null;
  activities: string[] | null;
  companions: string[] | null;
  photos: string[] | null;
  cover_photo: string | null;
  visibility: string | null;
  created_at: string;
}

interface ForecastPeriod {
  name: string;
  startTime: string;
  temperature: number;
  temperatureUnit: string;
  shortForecast: string;
  icon: string;
  windSpeed: string;
  windDirection: string;
  isDaytime: boolean;
}

interface WeatherForecast {
  periods: ForecastPeriod[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function dayLabel(period: ForecastPeriod): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const periodDate = new Date(period.startTime);
  periodDate.setHours(0, 0, 0, 0);
  const diffDays = Math.round((periodDate.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return period.name.replace('This ', '');
}

function weatherEmoji(shortForecast: string): string {
  const f = shortForecast.toLowerCase();
  if (f.includes('thunder') || f.includes('storm'))    return '⛈️';
  if (f.includes('snow') && f.includes('rain'))         return '🌨️';
  if (f.includes('heavy snow'))                         return '❄️';
  if (f.includes('snow'))                               return '❄️';
  if (f.includes('heavy rain') || f.includes('showers')) return '🌧️';
  if (f.includes('rain') || f.includes('drizzle'))     return '🌦️';
  if (f.includes('fog') || f.includes('haze'))         return '🌫️';
  if (f.includes('windy') || f.includes('breezy'))     return '🌬️';
  if (f.includes('partly cloudy') || f.includes('partly sunny')) return '⛅';
  if (f.includes('mostly cloudy'))                      return '🌥️';
  if (f.includes('cloud') || f.includes('overcast'))   return '☁️';
  if (f.includes('sunny') || f.includes('clear'))      return '☀️';
  return '🌤️';
}

async function apiFetch<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Carries the park's name/states/image along so the log-visit modal can render its
// "Where" banner filled in on the first frame, instead of waiting on its own /api/parks fetch.
function logVisitParams(park: { park_code: string; name: string; states: string; image_url?: string | null }) {
  return { parkCode: park.park_code, parkName: park.name, parkStates: park.states, parkImageUrl: park.image_url ?? '' };
}

const WEATHER_CARD_W = 104;
const WEATHER_GAP = 9;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Each state's time zone, close enough for "open now" (a few states span two
// zones; this picks the one their national parks are in).
const STATE_TZ: Record<string, string> = {
  AK: 'America/Anchorage', AZ: 'America/Phoenix', HI: 'Pacific/Honolulu',
  CA: 'America/Los_Angeles', NV: 'America/Los_Angeles', OR: 'America/Los_Angeles', WA: 'America/Los_Angeles',
  CO: 'America/Denver', ID: 'America/Denver', MT: 'America/Denver', NM: 'America/Denver', UT: 'America/Denver',
  WY: 'America/Denver', SD: 'America/Denver', ND: 'America/Denver',
  AL: 'America/Chicago', AR: 'America/Chicago', IA: 'America/Chicago', IL: 'America/Chicago', KS: 'America/Chicago',
  KY: 'America/Chicago', LA: 'America/Chicago', MN: 'America/Chicago', MO: 'America/Chicago', MS: 'America/Chicago',
  NE: 'America/Chicago', OK: 'America/Chicago', TX: 'America/Chicago', WI: 'America/Chicago',
  MI: 'America/Detroit', IN: 'America/Indiana/Indianapolis',
  VI: 'America/St_Thomas', PR: 'America/Puerto_Rico', AS: 'Pacific/Pago_Pago', GU: 'Pacific/Guam', MP: 'Pacific/Guam',
};

/**
 * Whether a park is open right now, from today's NPS standard hours in the
 * park's time zone: "All Day", "Closed" or "9:00AM - 5:00PM". Null for any
 * other wording (no guess).
 */
function openNow(hours: { standardHours?: Record<string, string> } | undefined, states: string): 'open' | 'closed' | null {
  const std = hours?.standardHours;
  if (!std) return null;
  const tz = STATE_TZ[states.split(',')[0]?.trim() ?? ''] ?? 'America/New_York';
  let day = '', mins = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(new Date());
    day = parts.find(p => p.type === 'weekday')?.value.toLowerCase() ?? '';
    mins = Number(parts.find(p => p.type === 'hour')?.value ?? 0) * 60 + Number(parts.find(p => p.type === 'minute')?.value ?? 0);
  } catch { return null; }
  const today = (std[day] ?? '').trim();
  if (!today) return null;
  if (/all day|24 hours/i.test(today)) return 'open';
  if (/^closed/i.test(today)) return 'closed';
  const m = today.match(/(\d{1,2})(?::(\d{2}))?\s*([AP]M)\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*([AP]M)/i);
  if (!m) return null;
  const toMins = (h: string, mm: string | undefined, ap: string) =>
    ((Number(h) % 12) + (/p/i.test(ap) ? 12 : 0)) * 60 + Number(mm ?? 0);
  const start = toMins(m[1], m[2], m[3]);
  const end = toMins(m[4], m[5], m[6]);
  const inside = end > start ? mins >= start && mins < end : mins >= start || mins < end;
  return inside ? 'open' : 'closed';
}

// ── Section wrapper ───────────────────────────────────────────────────────────

// The gap between a section's header and its content, which opens and closes
// with it.
const SECTION_GAP = 12;
const SECTION_EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

// The hero photo strip's glides (RN Animated takes a plain function).
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// How long the strip takes to finish a let-go swipe: an ease-out starts at
// three times its average speed, so this starts it at the finger's speed.
function flingMs(from: number, to: number, speed: number) {
  return Math.round(Math.min(420, Math.max(200, (3 * Math.abs(to - from)) / Math.max(speed, 0.5))));
}

function Section({ title, children, defaultOpen = true, collapsedTag }: {
  title: string; children: React.ReactNode;
  /** Less-used sections start collapsed (Dan, Dec 5). */
  defaultOpen?: boolean;
  /** A small tag beside the arrow while collapsed, e.g. Open / Closed. */
  collapsedTag?: { label: string; color: string; bg: string } | null;
}) {
  const C = useColors();
  const [open, setOpen] = useState(defaultOpen);
  // Clips only while moving or closed: settled open, the forecast strip runs
  // past the section's padding to the screen edge (its -16 margins).
  const [clip, setClip] = useState(!defaultOpen);
  const progress = useSharedValue(defaultOpen ? 1 : 0);
  // The content's own height, measured live. The content is absolutely
  // positioned inside the clip, so the clip's height never squeezes it and
  // every reading is its natural size, including later growth (a PostCard's
  // comment preview landing, a chip grid's Show more). That's what keeps the
  // ends of the animation from jumping: the old JS-driven version had to
  // snapshot a height when it started and swap to natural sizing when it
  // finished, and the two rarely matched; it also re-laid out the whole park
  // page on the JS thread every frame. This one runs on the UI thread.
  const contentH = useSharedValue(0);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    setClip(true);
    progress.value = withTiming(next ? 1 : 0, { duration: 300, easing: SECTION_EASE }, finished => {
      if (finished && next) runOnJS(setClip)(false);
    });
  };

  const bodyStyle = useAnimatedStyle(() => ({
    height: progress.value * (contentH.value + SECTION_GAP),
    opacity: progress.value,
  }));
  // Up while open, down while closed, as designed.
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 180}deg` }],
  }));
  const tagStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  return (
    <View style={styles.section}>
      <TouchableOpacity accessibilityRole="button"
        onPress={toggle}
        activeOpacity={0.6}
        style={styles.sectionHeader}
      >
        <Text accessibilityRole="header" style={[styles.sectionTitle, { marginBottom: 0, flex: 1 }]}>{title}</Text>
        {collapsedTag && (
          // The tag's colors sit on a plain View: dynamic colors crash
          // inside a Reanimated view's style.
          <Reanimated.View style={tagStyle} pointerEvents="none">
            <View style={[styles.sectionTag, { backgroundColor: collapsedTag.bg }]}>
              <Text style={[styles.sectionTagText, { color: collapsedTag.color }]}>{collapsedTag.label}</Text>
            </View>
          </Reanimated.View>
        )}
        <Reanimated.View style={chevronStyle}>
          <Ionicons name="chevron-down" size={18} color={C.inkMute} />
        </Reanimated.View>
      </TouchableOpacity>

      <Reanimated.View
        pointerEvents={open ? 'auto' : 'none'}
        style={[{ overflow: clip ? 'hidden' : 'visible' }, bodyStyle]}
      >
        <View
          style={{ position: 'absolute', top: SECTION_GAP, left: 0, right: 0 }}
          onLayout={e => { contentH.value = e.nativeEvent.layout.height; }}
        >
          {children}
        </View>
      </Reanimated.View>
    </View>
  );
}

// ── Chip grid ─────────────────────────────────────────────────────────────────

function ChipGrid({
  items, muted = false, limit = 8,
}: { items: string[]; muted?: boolean; limit?: number }) {
  const C = useColors();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, limit);
  const hidden = items.length - limit;
  return (
    <View style={styles.chipWrap}>
      {shown.map(item => (
        <View key={item} style={[styles.chip, muted && styles.chipMuted]}>
          <Text style={[styles.chipText, muted && styles.chipTextMuted]}>{item}</Text>
        </View>
      ))}
      {items.length > limit && !expanded && (
        <TouchableOpacity accessibilityRole="button" onPress={() => setExpanded(true)} style={[styles.chip, styles.chipExpand, { borderColor: C.primary }]}>
          <Text style={[styles.chipExpandText, { color: C.primary }]}>+{hidden} more</Text>
        </TouchableOpacity>
      )}
      {expanded && items.length > limit && (
        <TouchableOpacity accessibilityRole="button" onPress={() => setExpanded(false)} style={[styles.chip, styles.chipExpand, { borderColor: C.primary }]}>
          <Text style={[styles.chipExpandText, { color: C.primary }]}>Show less</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Visit card ────────────────────────────────────────────────────────────────

function VisitCard({ visit }: { visit: Visit }) {
  const C = useColors();
  const date = visit.visited_date
    ? new Date(visit.visited_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
  return (
    <View style={styles.visitCard}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        {date && <Text style={styles.visitDate}>{date}</Text>}
        {visit.rating ? (
          <View style={{ flexDirection: 'row', gap: 1 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Ionicons
                key={i} name={visit.rating! >= i + 1 ? 'star' : visit.rating! >= i + 0.5 ? 'star-half' : 'star-outline'}
                size={11} color={C.accent}
              />
            ))}
          </View>
        ) : null}
      </View>
      {visit.title && <Text style={styles.visitTitle}>{visit.title}</Text>}
      {visit.notes && <Text style={styles.visitNotes} numberOfLines={3}>{visit.notes}</Text>}
      {visit.photos && visit.photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {visit.photos.map((uri, i) => (
              <Image key={i} source={{ uri }} style={styles.visitPhoto} />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

type ParkProfileScreenProps = {
  id: string;
  seedName?: string; seedStates?: string; seedDescription?: string;
  seedLatitude?: string; seedLongitude?: string; seedImageUrl?: string;
  seedStatus?: 'visited' | 'bucketList' | 'notVisited';
  // false for the plain pushed page (/park/[id]); true when rendered inline
  // by map.tsx as the custom sheet. Used to be derived from usePathname()
  // when this WAS two separate routes — see the file-level comment above
  // ParkProfileScreen for why it's a prop now.
  inSheet: boolean;
  // Called once the screen wants to go away: the pushed page's back-arrow,
  // or the sheet's own dismissSheet() once its close animation finishes.
  // The route wrapper below supplies router.back(); map.tsx supplies
  // whatever clears its `selectedPark` state.
  onDismiss?: () => void;
  // The sheet's position (its top edge, 0 = full, screen height = gone),
  // owned by map.tsx so its controls can ride the sheet's top edge live
  // while it's dragged. Reset to off-screen on mount; left out, the sheet
  // keeps its own.
  sheetPosition?: Animated.Value;
};

// Route entry point for the plain pushed page (/park/[id], from the parks
// tab or passport) — translates route params into ParkProfileScreenProps.
// map.tsx's custom sheet renders ParkProfileScreen directly instead (see
// handleSelectPark there), with no route/screen of its own at all: park-
// sheet/[id] used to be a second route presenting this same component as a
// transparentModal, but react-native-screens demotes a backgrounded
// screen's `activityState` the instant another screen presents over it,
// and a demoted screen is genuinely non-interactive at the native level —
// no pointerEvents configuration on either screen's React content can
// override that (confirmed: neither pointerEvents='box-none' up the
// presented screen's own ancestor chain, nor react-native-screens'/
// native-stack's exposed options, expose a way to keep a backgrounded
// screen interactive). That's what made the map underneath the half-sheet
// impossible to pan/tap through, no matter how the sheet's own tree was
// configured. Rendering the sheet as a plain overlay inside map.tsx's own
// screen — same screen the whole time, never backgrounded — sidesteps the
// mechanism entirely instead of fighting it.
export default function ParkDetailRoute() {
  const {
    id, name, states, description, latitude, longitude, imageUrl, status,
  } = useLocalSearchParams<{
    id: string; name?: string; states?: string; description?: string;
    latitude?: string; longitude?: string; imageUrl?: string;
    status?: 'visited' | 'bucketList' | 'notVisited';
  }>();
  const router = useRouter();
  return (
    <ParkProfileScreen
      id={id}
      seedName={name} seedStates={states} seedDescription={description}
      seedLatitude={latitude} seedLongitude={longitude} seedImageUrl={imageUrl}
      seedStatus={status}
      inSheet={false}
      onDismiss={() => router.back()}
    />
  );
}

// The actual park profile UI, shared verbatim by both presentations.
export function ParkProfileScreen({
  id, seedName, seedStates, seedDescription,
  seedLatitude, seedLongitude, seedImageUrl, seedStatus,
  inSheet, onDismiss, sheetPosition,
}: ParkProfileScreenProps) {
  const router = useRouter();
  // Forecast cards widen with the text size.
  const weatherW = WEATHER_CARD_W * useCardScale();
  // The map sheet's cover shows only its lower part under the sheet's
  // buttons, so at the accessibility text sizes its name grows less and
  // takes two lines at most; the full page's cover has room for it.
  const largeText = useLargeText();
  const sheetLarge = !!inSheet && largeText;
  const heroNameFit = sheetLarge
    ? { numberOfLines: 2, adjustsFontSizeToFit: true, minimumFontScale: 0.6, maxFontSizeMultiplier: 1.15 }
    : null;
  const fmtTemp = useFormatTemp();
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  // The map already has every park loaded (it draws all the dots) — a dot
  // tap carries that data along as seed props (see parkSheetProps in
  // map.tsx) so this screen paints the hero instantly instead of opening on
  // a blank spinner, same trick the old in-map sheet used. /park/[id] pushed
  // from the parks tab or passport has no seed props and behaves exactly as
  // before: blank spinner until the fetch lands.
  const hasSeed = !!seedName;
  const { getToken } = useAuth();
  const { user } = useUser();
  const insets = useSafeAreaInsets();
  // For the hero's height on wide screens (see heroBase).
  const winW = useContentWidth();
  const winH = useWindowDimensions().height;
  // Only relevant inSheet: the pushed page is a root-stack screen the tab
  // navigator doesn't render chrome around at all, so FloatingTabBar
  // genuinely isn't there to clear (see the pinned action bar below).
  // inSheet, by contrast, renders inline inside (tabs)/map.tsx — still
  // structurally ON the tab navigator the whole time — so the floating
  // pill is always mounted underneath it, real height and all.
  const tabBarSpace = useTabBarSpace();
  const isDark = useColorScheme() === 'dark';
  const C = useColors();
  // Shared by every "this section's own data isn't in yet" placeholder
  // below (About/Activities/Topics/Operating Hours/Location/Entrance Fees/
  // Directions/Contact, plus Weather) — a spinner inside the section's OWN
  // header/frame rather than the section not existing at all until its
  // data lands, so the page's layout doesn't jump around as each piece
  // resolves independently (see parkLoaded/npsLoaded above).
  const sectionSpinner = (
    <View style={{ paddingVertical: 18, alignItems: 'center' }}>
      <ActivityIndicator size="small" color={C.inkMute} />
    </View>
  );
  // sheetFull: whether the custom sheet (see the gesture/animation block
  // below) is currently at its full, true-top-of-screen position. Declared
  // here (ahead of its sibling sheet-state hooks) specifically because
  // headerTop needs it immediately below — the sheet is rendered inline
  // over the REAL device bounds (map.tsx's own screen, full size), so
  // insets.top genuinely reports the notch/status-bar inset at ALL
  // times (unlike the old native formSheet, whose own smaller frame kept
  // insets.top near 0 throughout). That inset only matters once the sheet
  // has actually reached the true top — at the half peek there's no notch
  // anywhere near the visible content, and adding insets.top there would
  // push the header buttons much too far down. Pops between the two
  // values when sheetFull flips (on snap, not continuously during the
  // drag) rather than interpolating smoothly — simpler, and the header
  // buttons only need to be roughly right until the sheet actually settles.
  const [sheetFull, setSheetFull] = useState(false);
  // 20, not the old 32 — moved closer to the grab pill (top:10, 5px tall)
  // to free up more of the hero image below the header row while peeked.
  // iPad with room for it: the map's park sheet is the left column (v2.1 redesign).
  const mapSidePanel = useMapSidePanel();
  const sidePanel = inSheet && mapSidePanel;
  // iPad's side panel is a card that starts below the status bar (map.tsx)
  // with its pull pill always showing (Dan, Dec 5), so nothing in it makes
  // room for the status bar.
  const headerTop = sidePanel ? 22 : inSheet ? (sheetFull ? insets.top + 8 : 20) : insets.top + 8;

  const [park,         setPark]         = useState<Park | null>(() => hasSeed ? {
    park_code: id, name: seedName!, states: seedStates ?? '',
    description: seedDescription || null, latitude: seedLatitude || null,
    longitude: seedLongitude || null, image_url: seedImageUrl || null,
  } : null);
  // Settle flags for park/nps, same idea as weatherLoaded below — park and
  // nps used to update together (both awaited inside the SAME
  // Promise.allSettled as visits/posts/visitors in loadData), so About/
  // Location (sourced from `park`, normally fast — its own database row)
  // sat blank until NPS.gov's own slow live API, bundled in the same
  // batch, finally answered too. loadData now resolves park/nps as soon as
  // EACH one individually lands (see the .then() attached to each fetch
  // there) — these flags are what let the sections below tell "still
  // fetching, show a spinner" apart from "genuinely nothing to show".
  const [parkLoaded, setParkLoaded] = useState(hasSeed);
  const [npsLoaded,  setNpsLoaded]  = useState(false);
  const [nps,          setNps]          = useState<NpsData | null>(null);
  const [weather,      setWeather]      = useState<WeatherForecast | null>(null);
  // Settles (true) once the NWS forecast fetch finishes, success or not —
  // separate from `weather` itself so the Weather section below can show a
  // spinner while genuinely still in flight, rather than either rendering
  // nothing at all (indistinguishable from "this park truly has no
  // forecast data") or showing a spinner forever after a failed fetch.
  const [weatherLoaded, setWeatherLoaded] = useState(false);
  // Best-effort real photo-strip box count for the skeleton below, read
  // from the on-device offline nps cache (lib/offlineParks.ts) — which
  // only has data for parks the user explicitly downloaded for offline
  // use, NOT a general visit-history cache, so this is narrow coverage,
  // not "have I looked at this park before." null = no cache entry (the
  // skeleton falls back to a fixed guess); 0 = cache confirms fewer than 2
  // total images, so no strip will render at all once nps loads either.
  const [cachedStripCount, setCachedStripCount] = useState<number | null>(null);
  const [visits,       setVisits]       = useState<Visit[]>([]);
  // Whether the real /api/visits fetch has settled (success OR failure) at
  // least once — NOT the same as `loading`, which flips false immediately
  // for a seeded navigation to paint the rest of the page. This exists so
  // `parkStatus` below knows when to stop trusting `seedStatus` and defer
  // to the authoritative (possibly different) `visits` array instead.
  const [visitsLoaded, setVisitsLoaded] = useState(false);
  // Your visits to every park, for the guide card's match; null while they load.
  const [trips, setTrips] = useState<Visit[] | null>(null);
  const [myParkPosts,  setMyParkPosts]  = useState<FeedPost[]>([]);
  // Friends' AND public strangers' posts about this park (everyone in the
  // /api/feed?park=X result except the current user) — the Journal
  // section's "Community" tab. See journalTab below for the you/community
  // switch and its default.
  const [communityParkPosts, setCommunityParkPosts] = useState<FeedPost[]>([]);
  // null = no explicit tap yet, use the smart default (see journalTab
  // below); once the user taps a tab, their choice sticks even if the
  // underlying data changes (e.g. a background refresh shouldn't yank
  // them back to a different tab).
  const [journalTabOverride, setJournalTabOverride] = useState<'you' | 'community' | null>(null);
  // 2-up at iPad width — see renderJournalYou/renderJournalCommunity below.
  // Not in iPad's side panel: at 440pt two cards were cramped, names cut
  // short and the save pill clipped (Dan, Dec 25).
  const feedColumns = useFeedColumns();
  const columns = sidePanel ? 1 : feedColumns;
  // Top-of-page Info/Community switcher — see GlassScrubTabs. Always
  // opens on Info; the "Visits" stat cell below can jump straight to
  // Community (see its onPress).
  const [pageTab, setPageTab] = useState<'info' | 'community'>('info');
  // GlassScrubTabs' own indicator is already fully UI-thread-driven
  // (Reanimated shared values, a `withSpring` that plays out independent of
  // whatever the JS thread is doing) and was never the slow part — this
  // page's Info/Community content sits in ONE big component, so flipping
  // pageTab re-renders (and, for Community, mounts a whole new post-list
  // tree) the ENTIRE page synchronously. Mounting that much native view
  // hierarchy is real main-thread work, and it was landing in the SAME
  // frame as the gesture's release spring, competing with it for the one
  // thread Reanimated's worklets ultimately still share with view-tree
  // commits — that's what read as the indicator "freezing before the end"
  // and only catching up once the heavy swap finished. Deferring the
  // state change lets the drag/tap's own animation finish first.
  const setPageTabDeferred = useCallback((tab: 'info' | 'community') => {
    InteractionManager.runAfterInteractions(() => setPageTab(tab));
  }, []);
  const [token,        setToken]        = useState<string | null>(null);
  const [loading,      setLoading]      = useState(!hasSeed);
  // Seeded from the map's own last-known status (see parkSheetProps in
  // map.tsx) so the bucket icon doesn't pop on mount for a seeded nav —
  // reconciled by the real fetch below exactly like `visits`/`parkStatus`.
  const [onBucket,     setOnBucket]     = useState(() => hasSeed && seedStatus === 'bucketList');
  const [bucketBusy,   setBucketBusy]   = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [heroIdx,      setHeroIdx]      = useState(0);
  // Slides of the hero's photo strip; see heroX below.
  const [heroV,        setHeroV]        = useState(0);
  const [heroLoaded,   setHeroLoaded]   = useState(false);
  const [actionBtnHeight, setActionBtnHeight] = useState<number | null>(null);
  const [bottomOverlayHeight, setBottomOverlayHeight] = useState(0);
  const [showVisitPicker, setShowVisitPicker] = useState(false);
  // Flips true if the frozen title's one line can't fit the full park name —
  // it then re-renders with "National" abbreviated instead of an ellipsis.
  const [offlineFetchedAt, setOfflineFetchedAt] = useState<string | null>(null);
  // Seeded from this session's last look at the park, so reopening shows it
  // straight away (Dan, Dec 5: it came in well after everything else).
  const [visitors, setVisitors] = useState<ParkVisitorsSummary | null>(() => visitorsCache.get(id) ?? null);
  // Whether the visitors fetch has settled once (either way), so the row's
  // placeholder can't outlive a failed request.
  const [visitorsSettled, setVisitorsSettled] = useState(() => visitorsCache.has(id));
  const [showFriendsSheet, setShowFriendsSheet] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const isOnline = useIsOnline();
  const npsRef = useRef<NpsData | null>(null);
  npsRef.current = nps;
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  // Plain-number mirror of scrollY's current position, for contentPan's
  // synchronous reads (PanResponder callbacks can't read an Animated.Value
  // directly) — kept in sync from the ScrollView's own onScroll listener
  // below, same ref-mirror convention as sheetFullRef/dismissedRef. Used to
  // detect "scrolled to (or overscrolled past) the top" so a downward drag
  // starting there can hand off to a sheet-drag instead of just bouncing.
  const scrollYRef = useRef(0);
  const [titleCollapsed, setTitleCollapsed] = useState(false);
  const titleCollapsedRef = useRef(false);
  // Discrete 0/1 value driven by a timing animation on the `titleCollapsed`
  // breakpoint — NOT interpolated straight off scrollY. That way the frozen
  // bar is always either fully hidden or fully shown; it can't be caught
  // half-in if the user stops scrolling mid-transition.
  const barAnim = useRef(new Animated.Value(0)).current;
  // Same 0/1 breakpoint, longer duration — the three action buttons slide
  // into the "..." more lazily than the title swap. The duration shrinks
  // with scroll velocity (see the scroll listener): a fast fling brings the
  // frozen title in on top of buttons still mid-travel, so the faster the
  // scroll, the quicker the buttons must clear the title's lane.
  const actionsAnim = useRef(new Animated.Value(0)).current;
  // Last scroll sample (offset + timestamp) for the velocity estimate above.
  const lastScrollSample = useRef({ y: 0, t: 0 });
  // Scroll progress (0 at top → 1 at the hero lock point), set from the
  // scroll listener — drives the readability blur's `intensity`. JS-side
  // value: a native-driven node can't feed a non-style prop.
  const blurAnim = useRef(new Animated.Value(0)).current;

  const loadData = useCallback(async () => {
    let tok: string | null;
    try { tok = await getToken(); } catch { tok = null; }
    if (!tok || !id) return;
    setToken(tok);
    setPark(prev => { if (!prev) setLoading(true); return prev; });

    // Fully offline — skip the network entirely and read whatever the "download
    // for offline" flow (settings/offline.tsx) has cached for this park, instead of
    // leaving the screen on its "failed to load" state.
    if (!isOnline) {
      const [parksCache, npsCache] = await Promise.all([loadOfflineParks(), loadOfflineParksNps()]);
      const cachedPark = parksCache?.parks.find(p => p.park_code === id) ?? null;
      const cachedNps = npsCache?.npsByCode[id] ?? null;
      if (cachedPark) setPark(cachedPark);
      if (cachedNps) setNps(cachedNps);
      setParkLoaded(true);
      setNpsLoaded(true);
      setOfflineFetchedAt(npsCache?.fetchedAt ?? parksCache?.fetchedAt ?? null);
      // "Friends who've visited" depends on the current user's live friends list —
      // there's no offline cache for it (unlike the park content above), so it
      // just stays hidden while offline rather than showing stale mutuals.
      setVisitors(null);
      // Visits aren't cached here either, so the match goes by interests alone.
      setTrips([]);
      setLoading(false);
      return;
    }

    try {
      const parkPromise = apiFetch<Park>(`/api/parks/${id}`, tok);
      const npsPromise = apiFetch<NpsData>(`/api/parks/${id}/nps`, tok);
      // park and nps used to only ever update once ALL FIVE of these
      // requests below had settled — About/Location (sourced from `park`,
      // normally a fast same-database lookup) sat blank the whole time
      // NPS.gov's own slow live API was still out, since both were awaited
      // together. Attaching a resolve handler directly to each one's own
      // promise lets it update the moment IT individually lands, rather
      // than waiting on the slowest of five. The Promise.allSettled below
      // still runs (for the offline-fallback logic and the overall
      // loading/visitsLoaded bookkeeping) — these are a strictly earlier,
      // best-effort path to the SAME setters, so firing both is harmless.
      parkPromise.then(setPark).catch(() => {}).finally(() => setParkLoaded(true));
      npsPromise.then(setNps).catch(() => {}).finally(() => setNpsLoaded(true));
      // Who's visited shows as soon as it lands too, not after all five.
      const visitorsPromise = apiFetch<ParkVisitorsSummary>(`/api/parks/${id}/visitors`, tok);
      visitorsPromise.then(v => { visitorsCache.set(id, v); setVisitors(v); }).catch(() => {}).finally(() => setVisitorsSettled(true));

      const [parkData, npsData, visitsData, postsData, visitorsData] = await Promise.allSettled([
        parkPromise,
        npsPromise,
        apiFetch<Visit[]>('/api/visits', tok),
        apiFetch<FeedPost[]>(`/api/feed?park=${id}`, tok),
        visitorsPromise,
      ]);

      // Live fetch succeeded for both — clear any previous "showing offline data"
      // state. If either piece failed (flaky connection, not necessarily airplane
      // mode), fall back per-field to whatever's cached rather than losing content
      // that was visible a moment ago.
      let staleAt: string | null = null;

      if (parkData.status === 'fulfilled') {
        setPark(parkData.value);
      } else {
        const parksCache = await loadOfflineParks();
        const cachedPark = parksCache?.parks.find(p => p.park_code === id) ?? null;
        if (cachedPark) { setPark(cachedPark); staleAt = parksCache!.fetchedAt; }
      }

      if (npsData.status === 'fulfilled') {
        setNps(npsData.value);
      } else {
        const npsCache = await loadOfflineParksNps();
        const cachedNps = npsCache?.npsByCode[id] ?? null;
        if (cachedNps) {
          setNps(cachedNps);
          staleAt = staleAt && staleAt > npsCache!.fetchedAt ? staleAt : npsCache!.fetchedAt;
        }
      }

      setOfflineFetchedAt(staleAt);

      const allVisits = visitsData.status === 'fulfilled' ? visitsData.value : [];
      setTrips(allVisits);
      const parkVisits = allVisits.filter((v: Visit) => v.park_code === id && !v.is_bucket_list && v.visited_date);
      setVisits(parkVisits);
      setOnBucket(allVisits.some((v: Visit) => v.park_code === id && v.is_bucket_list));

      if (postsData.status === 'fulfilled') {
        // /api/feed (not /api/posts) — same visibility rules, but already
        // joins visit_*/park_image_url/is_friend_post server-side, so no
        // more manual cross-referencing against parkVisits here. Own posts
        // vs. everyone else's (friends AND public posts from strangers —
        // is_friend_post distinguishes those two within the second bucket,
        // not used to exclude strangers) is a simple split of the one list.
        setMyParkPosts(postsData.value.filter(p => p.clerk_user_id === user?.id));
        setCommunityParkPosts(postsData.value.filter(p => p.clerk_user_id !== user?.id));
      }

      // No offline fallback here by design (see the !isOnline branch above) —
      // just hide the mutuals section if this particular call didn't land.
      setVisitors(visitorsData.status === 'fulfilled' ? visitorsData.value : (visitorsCache.get(id) ?? null));
    } catch (e) {
      console.error('Park detail load failed:', e);
    } finally {
      setLoading(false);
      setVisitsLoaded(true);
    }
  }, [getToken, id, user?.id, isOnline]);

  const loadWeather = useCallback(async () => {
    let tok: string | null;
    try { tok = await getToken(); } catch { tok = null; }
    if (!tok || !id) {
      setWeatherLoaded(true);
      return;
    }
    try {
      const data = await apiFetch<WeatherForecast>(`/api/parks/${id}/weather`, tok);
      setWeather(data);
    } catch { /* weather is optional */ } finally {
      // Settled either way — this is what lets the Weather section tell
      // "still fetching, show a spinner" apart from "genuinely nothing to
      // show" once the request comes back empty/failed. Refetches (pull to
      // refresh, reconnect) don't reset this back to false — the section
      // already has content or has already decided there's none, so there's
      // no missing-content span left for a spinner to fill in.
      setWeatherLoaded(true);
    }
  }, [getToken, id]);

  const toggleBucketList = useCallback(async () => {
    let tok: string | null;
    try { tok = await getToken(); } catch { tok = null; }
    if (!tok || !id) return;
    setBucketBusy(true);
    try {
      if (onBucket) {
        await fetch(`${BASE}/api/visits?park_code=${id}`, {
          method: 'DELETE', headers: { Authorization: `Bearer ${tok}` },
        });
        setOnBucket(false);
      } else {
        await fetch(`${BASE}/api/visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ park_code: id, is_bucket_list: true }),
        });
        setOnBucket(true);
      }
    } catch { /* ignore */ }
    setBucketBusy(false);
  }, [getToken, id, onBucket]);

  const handleShare = useCallback(async () => {
    if (!park) return;
    // Universal Link — opens the app if installed, public web profile otherwise
    const url = `https://parkquest.me/parks/${park.park_code}`;
    try {
      await Share.share({ message: `Check out ${park.name} on ParkQuest! ${url}` });
    } catch {
      // user dismissed the share sheet
    }
  }, [park]);

  const loadDataRef = useRef(loadData);
  const loadWeatherRef = useRef(loadWeather);
  loadDataRef.current = loadData;
  loadWeatherRef.current = loadWeather;

  useEffect(() => {
    loadDataRef.current();
    loadWeatherRef.current();
    // Silent — only reads location if permission was already granted elsewhere
    // (Parks tab's explainer flow); this screen never prompts for it itself.
    Location.getForegroundPermissionsAsync().then(({ status }) => {
      if (status !== 'granted') return;
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then(pos => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }))
        .catch(() => {});
    });
  }, []);

  // See cachedStripCount's own comment above — a best-effort, exact-when-
  // available box count for the photo-strip skeleton, sourced from the
  // offline nps cache rather than the (still in-flight) real nps fetch.
  useEffect(() => {
    let cancelled = false;
    loadOfflineParksNps().then(cache => {
      if (cancelled) return;
      const cachedNps = cache?.npsByCode[id];
      if (!cachedNps) return;
      const total = cachedNps.images.length;
      // Mirrors stripImages below (every photo, up to STRIP_MAX) —
      // a cache hit should produce the SAME count (and, via the shared
      // width formula, the same box widths) the real strip renders once
      // nps itself loads.
      setCachedStripCount(total >= 2 ? Math.min(total, STRIP_MAX) : 0);
    });
    return () => { cancelled = true; };
  }, [id]);

  // Connectivity just returned — quietly refetch so live data (and weather,
  // which isn't cached at all) replaces whatever offline fallback is showing.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (!wasOnlineRef.current && isOnline) {
      loadDataRef.current();
      loadWeatherRef.current();
    }
    wasOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    setHeroIdx(0);
    setHeroLoaded(false);
  }, [nps]);

  const totalImgs = nps?.images?.length ?? 0;
  // The photos the lightbox opens: NPS's full set once it's in, the cover
  // alone before that, so a tap on the photo works from the first frame.
  const lightboxImages = totalImgs > 0
    ? nps!.images
    : park?.image_url ? [{ url: park.image_url, title: park.name }] : [];
  const heroImage = npsImage(totalImgs > 0 ? nps!.images[heroIdx]?.url : park?.image_url);
  // What the hero's photo strip holds: the photo shown and, once NPS's set
  // is in, the ones before and after it (wrapping), so a swipe has
  // something to bring in.
  const heroSlots: { v: number; url: string }[] = totalImgs >= 2
    ? [-1, 0, 1].map(d => ({ v: heroV + d, url: npsImage(nps!.images[(((heroIdx + d) % totalImgs) + totalImgs) % totalImgs].url) }))
    : heroImage ? [{ v: heroV, url: heroImage }] : [];

  // Header icons flip to dark ink over bright covers (sky-heavy photos) —
  // the glass itself is untouched. Each button samples the cover region
  // behind its own center from a 4x3 spatial blurhash (see blurhashLumaAt
  // above), so a button over bright sky can go dark while one over dark
  // cliffs stays light. Slots: back (left), then the right-side trio's
  // three 44pt-plus-8-gap positions. Only meaningful where real Liquid
  // Glass renders; the fallback circle is a fixed dark fill, so light ink
  // stays correct there.
  // Redone Dec 5 (Dan: often unreadable). It read a 4×3 blurhash of the full
  // photo at a fixed 320pt height, ignoring the cover crop, so a bright sky
  // corner blended with the rock beside it came out "dark". Now: a 7×5 hash
  // of a tiny copy, each button's spot mapped through the real hero size and
  // cover crop (from the photo's own size), averaged over the button's area,
  // with a lower cutoff for dark ink.
  const [headerLight, setHeaderLight] = useState({ back: false, slot1: false, slot2: false, slot3: false });
  // Each photo's real size, by URL: the strip loads the photos either side
  // of the one shown too (see heroSlots).
  const [heroSizes, setHeroSizes] = useState<Record<string, { w: number; h: number }>>({});
  useEffect(() => {
    let cancelled = false;
    if (!heroImage) { setHeaderLight({ back: false, slot1: false, slot2: false, slot3: false }); return; }
    const sampleUrl = inkSampleUrl(heroImage);
    // Kept per photo: the hero rotates every 5 seconds through the same few.
    const cached = heroHashCache.get(sampleUrl);
    (cached ? Promise.resolve(cached) : ExpoImage.generateBlurhashAsync(sampleUrl, [7, 5]))
      .then(hash => {
        if (!hash) return;
        heroHashCache.set(sampleUrl, hash);
        if (cancelled) return;
        // The hero box, and where the photo sits in it (cover, top-aligned).
        const boxW = sidePanel ? MAP_PANEL_W : winW;
        const boxH = heroBaseFor(inSheet, winW, winH) + (sidePanel ? 0 : insets.top);
        const nat = heroSizes[heroImage] ?? { w: 3, h: 2 };
        const scale = Math.max(boxW / nat.w, boxH / nat.h);
        const dispW = nat.w * scale, dispH = nat.h * scale;
        const offX = (dispW - boxW) / 2;
        const cy = headerTop + 22; // button centers
        // Average brightness over a button's area (44pt round).
        const brightAt = (cx: number) => {
          let sum = 0, n = 0;
          for (const dx of [-14, 0, 14]) for (const dy of [-14, 0, 14]) {
            const u = Math.min(Math.max((cx + dx + offX) / dispW, 0), 1);
            const v = Math.min(Math.max((cy + dy) / dispH, 0), 1);
            sum += blurhashLumaAt(hash, u, v); n++;
          }
          return sum / n > 0.52;
        };
        setHeaderLight({
          back:  brightAt(38),
          slot1: brightAt(boxW - 142),
          slot2: brightAt(boxW - 90),
          slot3: brightAt(boxW - 38),
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroImage, heroSizes, insets.top, headerTop, winW, sidePanel]);
  const inkFor = (light: boolean) => light && liquidGlassAvailable ? '#26231C' : '#FFFBF1';
  const backInk = inkFor(headerLight.back);
  const slot1Ink = inkFor(headerLight.slot1);
  const slot2Ink = inkFor(headerLight.slot2);
  const slot3Ink = inkFor(headerLight.slot3);
  // "..." context-menu icon tint — menu surface follows the system scheme.
  const menuInk = isDark ? '#FFFBF1' : '#26231C';

  // Bumped on every manual swipe so the auto-rotate timer restarts — otherwise
  // an auto-advance could land right after the user swiped.
  const [heroSwipeEpoch, setHeroSwipeEpoch] = useState(0);

  // The photos sit side by side in a strip that slides (heroX), so a swipe
  // moves them with the finger and the next one comes in from the side,
  // instead of swapping once the swipe passed a threshold (testers, Dec 18).
  // heroV counts slides and never wraps, so each photo box keeps its place
  // in the strip while it's on screen; heroIdx is the photo shown and wraps
  // both ways, so swiping back from the first photo shows the last.
  const heroBoxW = sidePanel ? MAP_PANEL_W : winW;
  const heroBoxWRef = useRef(heroBoxW);
  heroBoxWRef.current = heroBoxW;
  const heroVRef = useRef(0);
  heroVRef.current = heroV;
  const heroIdxRef = useRef(0);
  heroIdxRef.current = heroIdx;
  const heroX = useRef(new Animated.Value(0)).current;
  // Where a drag left the strip, and how fast the finger was going (pt/ms)
  // when a swipe changes photo, so the photo carries on at that speed.
  // heroFlingRef is null for the timer and strip taps, which glide instead.
  const heroDragPosRef = useRef(0);
  const heroFlingRef = useRef<number | null>(null);
  const reduceMotionRef = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(r => { reduceMotionRef.current = r; }).catch(() => {});
  }, []);
  useEffect(() => { heroX.setValue(-heroVRef.current * heroBoxW); }, [heroBoxW, heroX]);
  useEffect(() => {
    const to = -heroV * heroBoxWRef.current;
    const fling = heroFlingRef.current;
    heroFlingRef.current = null;
    if (fling == null && reduceMotionRef.current) { heroX.setValue(to); return; }
    Animated.timing(heroX, fling == null
      ? { toValue: to, duration: 560, easing: easeInOutCubic, useNativeDriver: true }
      : { toValue: to, duration: flingMs(heroDragPosRef.current, to, fling), easing: easeOutCubic, useNativeDriver: true },
    ).start();
  }, [heroV, heroX]);

  const stepHero = useCallback((dir: 1 | -1) => {
    const total = npsRef.current?.images.length ?? 0;
    if (total < 2) return;
    setHeroIdx(prev => (prev + dir + total) % total);
    setHeroV(v => v + dir);
  }, []);

  // A finger on the photo holds the cycle (testers, Dec 18), and a photo
  // stays at least 5 seconds after the finger lifts. Refs, not state: a
  // re-render of this whole screen on every touch would land just as a
  // swipe starts.
  const heroHeldRef = useRef(false);
  const heroTouchedAtRef = useRef(0);
  const holdHero = useCallback((held: boolean) => {
    heroHeldRef.current = held;
    heroTouchedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    // Paused while collapsed — the hero is just a thin strip behind the
    // frozen title there, so cycling covers is invisible churn.
    if (!heroLoaded || !nps || nps.images.length < 2 || titleCollapsed) return;
    const tid = setInterval(() => {
      if (heroHeldRef.current || Date.now() - heroTouchedAtRef.current < 5000) return;
      stepHero(1);
    }, 5000);
    return () => clearInterval(tid);
  }, [heroLoaded, nps, heroSwipeEpoch, titleCollapsed, stepHero]);

  const goHero = useCallback((dir: 1 | -1) => {
    stepHero(dir);
    setHeroSwipeEpoch(e => e + 1);
  }, [stepHero]);

  // Tapping a strip photo slides it into the hero (and restarts the timer).
  const pickHero = useCallback((idx: number) => {
    const cur = heroIdxRef.current;
    if (idx === cur) return;
    setHeroV(v => v + (idx > cur ? 1 : -1));
    setHeroIdx(idx);
    setHeroSwipeEpoch(e => e + 1);
  }, []);

  // A sideways drag let go: a quick flick or a drag past about a third of
  // the photo moves on (the way it was going); otherwise it slides back.
  const heroDragBaseRef = useRef(0);
  const heroGrantDxRef = useRef(0);
  const settleHeroDrag = useCallback((vx: number) => {
    const w = heroBoxWRef.current;
    const off = heroDragPosRef.current + heroVRef.current * w; // > 0: pulled right, the photo before coming in
    const dir: 0 | 1 | -1 = Math.abs(vx) >= 0.3
      ? (vx < 0 && off < 0 ? 1 : vx > 0 && off > 0 ? -1 : 0)
      : (off <= -w * 0.35 ? 1 : off >= w * 0.35 ? -1 : 0);
    if (dir !== 0 && (npsRef.current?.images.length ?? 0) >= 2) {
      heroFlingRef.current = Math.abs(vx);
      goHero(dir);
      return;
    }
    const to = -heroVRef.current * w;
    Animated.timing(heroX, {
      toValue: to, duration: flingMs(heroDragPosRef.current, to, Math.abs(vx)), easing: easeOutCubic, useNativeDriver: true,
    }).start();
  }, [goHero, heroX]);

  // Keep the hero's photo in view in the strip, centered where it can be.
  const stripRef = useRef<ScrollView>(null);
  const [stripW, setStripW] = useState(0);
  useEffect(() => {
    if (!stripW || totalImgs < 2) return;
    const n = Math.min(totalImgs, STRIP_MAX);
    const contentW = 16 * 2 + n * STRIP_ITEM_W + (n - 1) * 8;
    const center = 16 + heroIdx * (STRIP_ITEM_W + 8) + STRIP_ITEM_W / 2;
    const x = Math.max(0, Math.min(center - stripW / 2, contentW - stripW));
    stripRef.current?.scrollTo({ x, animated: true });
  }, [heroIdx, stripW, totalImgs]);

  // ── Custom sheet (inSheet only) ────────────────────────────────────────
  // Not a native formSheet, and not a separate presented screen at all —
  // see the long comment above ParkDetailRoute for the full history (two
  // native-formSheet designs, then a transparentModal-route design, all
  // abandoned for confirmed platform/library limitations). This component
  // fully owns its own presentation: a fixed, screen-height Animated.View
  // translated between
  // 0 (full, true top of screen) and SH (fully dismissed), with SHEET_PEEK
  // as the resting "half" stop in between. translateY, not height, so
  // dragging stays on the native-driver/UI thread (see the hero's own
  // "Geometry" comment below for why this file already avoids animating
  // layout for anything touch-driven).
  const ownSheetY = useRef(new Animated.Value(inSheet ? SH : 0)).current;
  const sheetY = sheetPosition ?? ownSheetY;
  // A shared position still holds wherever the last park's sheet left it;
  // start this one off-screen, before the entrance animation and first paint.
  useLayoutEffect(() => {
    if (sheetPosition) { sheetPosition.stopAnimation(); sheetPosition.setValue(inSheet ? SH : 0); }
  // Mount only, like the entrance animation.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // JS-driven mirror of sheetY, kept in sync via addListener. Needed
  // because sheetY's own snap/dismiss/entrance animations run
  // useNativeDriver: true (the sheet's primary translateY has to stay
  // smooth on the UI thread — this file already avoids animating layout
  // for anything touch-driven, see the hero's "Geometry" comment below for
  // why). borderRadius (the sheet's corner-radius interpolation, below)
  // isn't a native-driver-eligible prop, and a native-driven animation
  // doesn't push per-frame updates back to a JS-driven consumer of the SAME
  // value while it's running — only a direct .setValue() (live finger-
  // dragging) does that correctly. On a flick (release, then the automatic
  // spring finishes the rest), that meant a JS interpolation reading sheetY
  // directly would sit frozen for the whole spring and jump to its final
  // value only once it completed. addListener DOES receive per-frame
  // updates regardless of the source value's own driver mode, so mirroring
  // into a plain value here and interpolating THAT is the standard fix.
  //
  // The header row's half↔full offset (headerExtraTranslateY, near
  // heroParallaxY below) used to read this too, but `top` turned out not to
  // be fixable by JS-mirroring alone: RN's native-driver eligibility check
  // is per rendered component, not per Animated.Value, so an animated `top`
  // throws "Style property 'top' is not supported by native animated
  // module" the instant it shares a style object with ANY native-driven
  // transform/opacity, regardless of which value feeds `top` itself. The
  // real fix was switching those four consumers to a static `top` plus an
  // animated `transform: translateY` (transform IS native-driver-eligible),
  // which let them go back to reading sheetY directly — no JS mirror
  // needed. borderRadius has no transform equivalent at all, so it's the
  // one remaining consumer sheetYJS exists for.
  const sheetYJS = useRef(new Animated.Value(inSheet ? SH : 0)).current;
  useEffect(() => {
    if (!inSheet) return;
    const id = sheetY.addListener(({ value }) => sheetYJS.setValue(value));
    return () => sheetY.removeListener(id);
  }, [inSheet, sheetY, sheetYJS]);
  const sheetYBase = useRef(SHEET_PEEK);
  // sheetFull itself is declared up near headerTop (see the comment there)
  // — it's needed before this point in the component, and React only
  // requires hook call ORDER to stay consistent across renders, not that
  // related hooks stay textually adjacent.
  const sheetFullRef = useRef(false);
  const dismissedRef = useRef(false);

  const snapSheetTo = useCallback((target: number) => {
    const wasFull = sheetFullRef.current;
    sheetFullRef.current = target === 0;
    setSheetFull(target === 0);
    Animated.spring(sheetY, { toValue: target, useNativeDriver: true, bounciness: 4 }).start();
    // Collapsing from full to half leaves scrollEnabled false (see the
    // ScrollView below) at whatever position it was left at — half only
    // ever shows the hero + a peek of content, so a stale scrolled-down
    // position (reachable at full — e.g. "View on full map" lives well
    // down the page, in the Location section) needs resetting, or half
    // opens showing the middle of the page instead of the cover image
    // it's supposed to peek. Instant, not animated — this happens behind
    // the sheet's own collapse animation, and scrolling is about to be
    // disabled anyway, so there's nothing to visually reconcile.
    if (wasFull && target !== 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [sheetY]);

  // Every log-visit/edit-visit/journal-entry navigation away from the sheet
  // routes through this instead of calling router.push directly. Two
  // reasons: (1) the sheet is inline now, not its own screen — map.tsx no
  // longer clears `selectedPark` on focus-regain (see its useFocusEffect),
  // so the sheet is still there, still mounted, whenever these flows close
  // and hand focus back; snapping to full here means it's there at a useful
  // size, not wherever it happened to be (often half, for the header
  // buttons). (2) harmless no-op when already full (in-content Journal
  // section buttons only render reachable once scrolling is enabled, which
  // is already full-only) and a no-op entirely when !inSheet (pushed page
  // has no half/full concept).
  const pushFromSheet = useCallback((href: Parameters<typeof router.push>[0]) => {
    if (inSheet) snapSheetTo(0);
    router.push(href);
  }, [inSheet, snapSheetTo, router]);

  // The only way this screen's own back-navigation should ever fire — drag,
  // chevron, and the gap-tap backdrop all funnel through this, so dismissal
  // always plays the same close animation regardless of trigger.
  // dismissedRef guards against firing twice (e.g. a fast drag-release
  // landing right as a double-tap on the backdrop lands too).
  const dismissSheet = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    Animated.timing(sheetY, { toValue: SH, duration: 220, useNativeDriver: true })
      .start(() => onDismiss?.());
  }, [sheetY, onDismiss]);

  useEffect(() => {
    if (!inSheet) return;
    // iPad's side column opens full straight away (Dan, Dec 4); a drag down
    // still goes to half, then away.
    if (sidePanel) { snapSheetTo(0); return; }
    Animated.spring(sheetY, { toValue: SHEET_PEEK, useNativeDriver: true, bounciness: 4 }).start();
    // With VoiceOver on it opens full too: at half the page can't scroll, so
    // everything under the fold would be out of reach.
    AccessibilityInfo.isScreenReaderEnabled()
      .then(on => { if (on && !dismissedRef.current) snapSheetTo(0); })
      .catch(() => {});
  // Entrance animation — mount only, deliberately not re-run on any dep change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The map underneath is genuinely interactive through the gap (see
  // pointerEvents box-none on the root View below), so its own onPress
  // (map.tsx) is what actually receives an empty-map tap — it emits this
  // event rather than touching navigation directly, since only THIS screen
  // knows how to close itself with the right animation (dismissSheet).
  useEffect(() => {
    if (!inSheet) return;
    const sub = DeviceEventEmitter.addListener('dismissParkSheet', dismissSheet);
    return () => sub.remove();
  }, [inSheet, dismissSheet]);

  // Which gesture a touch on the hero turned out to be, decided once at the
  // moment it's claimed (onMoveShouldSetPanResponder) and held for the rest
  // of that touch — re-deciding on every move would let a wavering finger
  // flip-flop between changing photos and dragging the sheet mid-gesture.
  const heroDragModeRef = useRef<'horizontal' | 'vertical' | null>(null);

  const onSheetDragMove = useCallback((dy: number) => {
    const raw = sheetYBase.current + dy;
    sheetY.setValue(Math.max(0, Math.min(SH, raw)));
  }, [sheetY]);

  const onSheetDragRelease = useCallback((dy: number, vy: number) => {
    const raw = sheetYBase.current + dy;
    if (vy < -1.2) { snapSheetTo(0); return; }
    // A drag that started at full used to dismiss the whole sheet on
    // basically the same flick that would otherwise just drop it to half —
    // full → gone read as one accidental gesture away. Starting full now
    // needs a very hard flick to skip past half and dismiss outright;
    // anything gentler — including a drag that's traveled nearly to the
    // bottom, as long as it's released slowly — settles at half instead of
    // falling all the way through.
    const startedFull = sheetYBase.current < SHEET_PEEK / 2;
    if (startedFull) {
      if (vy > 3.2) { dismissSheet(); return; }
      if (raw < SHEET_PEEK / 2) snapSheetTo(0);
      else snapSheetTo(SHEET_PEEK);
      return;
    }
    if (vy > 1.2) { dismissSheet(); return; }
    const midFullHalf = SHEET_PEEK / 2;
    const midHalfDismiss = (SHEET_PEEK + SH) / 2;
    if (raw < midFullHalf) snapSheetTo(0);
    else if (raw < midHalfDismiss) snapSheetTo(SHEET_PEEK);
    else dismissSheet();
  }, [dismissSheet, snapSheetTo]);

  // Horizontal swipe over the hero switches covers manually (the tap-to-open
  // lightbox stays: a swipe claims the responder, which cancels the tap).
  // In the sheet, a vertical swipe here instead drags the WHOLE sheet — the
  // hero is a fixed overlay outside the ScrollView, so it's always
  // available for this regardless of scroll/detent state, standing in for
  // the "grab region" without a visible pill. Claim only clearly
  // horizontal-or-vertical moves so the page's own vertical scroll (once
  // enabled — see contentPan below) still wins for ambiguous drags.
  const heroPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dx, dy }) => {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          heroDragModeRef.current = 'horizontal';
          return true;
        }
        if (inSheet && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.5) {
          heroDragModeRef.current = 'vertical';
          return true;
        }
        return false;
      },
      onPanResponderGrant: (_, { dx }) => {
        if (heroDragModeRef.current === 'vertical') {
          sheetY.stopAnimation(v => { sheetYBase.current = v; });
        } else if (heroDragModeRef.current === 'horizontal') {
          // Follows the finger from here, without first jumping the few
          // points it took to tell this was a sideways drag. Picks up
          // mid-glide if the timer had just moved the photos.
          heroGrantDxRef.current = dx;
          heroDragBaseRef.current = -heroVRef.current * heroBoxWRef.current;
          heroDragPosRef.current = heroDragBaseRef.current;
          heroX.stopAnimation(v => { heroDragBaseRef.current = v; heroDragPosRef.current = v; });
        }
      },
      onPanResponderMove: (_, { dx, dy }) => {
        if (heroDragModeRef.current === 'vertical') onSheetDragMove(dy);
        else if (heroDragModeRef.current === 'horizontal' && (npsRef.current?.images.length ?? 0) >= 2) {
          heroDragPosRef.current = heroDragBaseRef.current + dx - heroGrantDxRef.current;
          heroX.setValue(heroDragPosRef.current);
        }
      },
      onPanResponderRelease: (_, { dy, vx, vy }) => {
        if (heroDragModeRef.current === 'vertical') {
          onSheetDragRelease(dy, vy);
        } else if (heroDragModeRef.current === 'horizontal') {
          settleHeroDrag(vx);
        }
        heroDragModeRef.current = null;
      },
      onPanResponderTerminate: () => {
        if (heroDragModeRef.current === 'horizontal') settleHeroDrag(0);
        heroDragModeRef.current = null;
      },
    })
  ).current;

  // Edge-swipe to dismiss, like iOS's own interactive-pop gesture. inSheet
  // this screen has no navigation stack of its own to inherit that from at
  // all (it's rendered inline over map.tsx); pushed, it IS a real stack
  // screen so the OS gesture already exists there — but this still needs
  // to work in both presentations for one behavior the user actually
  // triggers, so it's reproduced by hand here rather than only covering
  // the pushed case.
  //
  // A separate, narrow (0–14pt) strip, not a capture claim woven into
  // heroPan/contentPan above: onStartShouldSetPanResponder stays false (a
  // plain tap always falls through), so the only question is whether a
  // real drag starting in this strip gets claimed here first. 14pt keeps
  // it entirely clear of the back button at left:16..60 — no need to
  // reason about which of two overlapping responders a touch should
  // prefer, since they never overlap. heroPan's own horizontal swipe (photo
  // paging) still works everywhere else on the hero; this claims only
  // drags that start within the strip, which a deliberate edge-swipe does
  // and a swipe-to-change-photo essentially never does.
  // In the map's sheet the swipe also pulls the sheet down with your finger
  // (Dan, Dec 5: it just vanished on release), then slides it away from
  // there, or springs it back if you didn't go far.
  const edgeBase = useRef(0);
  const edgeSwipeBack = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dx, dy }) => dx > 10 && dx > Math.abs(dy) * 1.5,
      onPanResponderGrant: () => {
        if (inSheet) sheetY.stopAnimation(v => { edgeBase.current = v; });
      },
      onPanResponderMove: (_, { dx }) => {
        if (inSheet) sheetY.setValue(Math.min(SH, edgeBase.current + Math.max(0, dx) * 1.1));
      },
      onPanResponderRelease: (_, { dx, vx }) => {
        if (dx > 80 || vx > 0.5) {
          if (inSheet) dismissSheet(); else onDismiss?.();
        } else if (inSheet) {
          snapSheetTo(edgeBase.current < SHEET_PEEK / 2 ? 0 : SHEET_PEEK);
        }
      },
      onPanResponderTerminate: () => {
        if (inSheet) snapSheetTo(edgeBase.current < SHEET_PEEK / 2 ? 0 : SHEET_PEEK);
      },
    })
  ).current;

  // Below the full detent, the ScrollView is disabled (see scrollEnabled
  // below) and this wrapper claims vertical drags instead (via the regular,
  // non-capture should-set below), so the whole visible content area — not
  // just the hero — can drag the sheet.
  //
  // At full, scrolling IS enabled, and a plain (non-capture)
  // onMoveShouldSetPanResponder can't reliably win against the
  // ScrollView's own active native scroll gesture for a vertical drag — so
  // reaching full used to mean every section except the hero lost the
  // ability to drag the sheet at all, full stop. This is the reverse
  // hand-off a real bottom-sheet library adds: onMoveShouldSetPanResponder
  // CAPTURE runs before the ScrollView's own gesture ever gets a look, so
  // it can intercept specifically the "already scrolled to (or
  // overscrolled past) the top, and still pulling down" case and hand it
  // to the sheet-drag instead — every other drag (scrolling up, or down
  // from anywhere but the top) is left alone, capture declines, and the
  // ScrollView scrolls normally, uncontested, exactly as before.
  const contentPan = useRef(
    PanResponder.create({
      // Claimed at touch START (not just on move) while at half — half
      // only ever shows a peek with nothing independently tappable in it,
      // so any touch there is either a drag (handled below) or a plain tap,
      // and a plain tap should expand to full rather than fall through and
      // do nothing. onPanResponderRelease tells the two apart by distance.
      onStartShouldSetPanResponder: () => inSheet && !sheetFullRef.current,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        inSheet && !sheetFullRef.current && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.5,
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
        // <= 2, not strictly <= 0 — a resting top scroll position can land
        // a fraction of a pixel off exact zero; negative values (iOS
        // overscroll/rubber-band past the top) are always included too.
        inSheet && sheetFullRef.current && scrollYRef.current <= 2 &&
        dy > 8 && dy > Math.abs(dx) * 1.5,
      onPanResponderGrant: () => {
        sheetY.stopAnimation(v => { sheetYBase.current = v; });
      },
      onPanResponderMove: (_, { dy }) => onSheetDragMove(dy),
      onPanResponderRelease: (_, { dx, dy, vy }) => {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { snapSheetTo(0); return; }
        onSheetDragRelease(dy, vy);
      },
    })
  ).current;

  // Smooth (parallax-like), not state-popped, version of headerTop for the
  // four header elements actually POSITIONED on screen (back button,
  // frozen title, expanded actions, actions menu) — tracks the drag
  // continuously via sheetY instead of jumping the instant sheetFull flips
  // on snap. The plain numeric `headerTop` above stays as the settled,
  // two-value version for math that needs a concrete number (barHeight,
  // collapseThreshold, the luma sample) rather than an Animated node —
  // those only ever matter once actually settled at full anyway, so the
  // simpler value is correct for them regardless.
  //
  // This is a STATIC base + an animated `transform: translateY` offset, not
  // an animated `top` — `top` isn't native-driver-eligible, and RN's
  // native-driver check is per rendered component, not per Animated.Value:
  // an Animated node feeding `top` throws "Style property 'top' is not
  // supported by native animated module" the instant it shares a style
  // object with ANY native-driven transform/opacity, even from a totally
  // different value (barAnim on the frozen title, GrowTouchable's own
  // internal press-scale on the back button). transform has no such
  // conflict, so this reads straight off the native-driven sheetY — no
  // JS-mirrored value needed for this piece.
  // In iPad's side column the full sheet's buttons sit below Apple's top tab
  // bar (the share button ran into it).
  const headerBaseTop = sidePanel ? 22 : insets.top + 8;
  // 20 here matches headerTop's own peek-state constant above — keep them
  // in lockstep, this is just the continuously-animated version of it.
  const headerExtraTranslateY = inSheet
    ? sheetY.interpolate({ inputRange: [0, SHEET_PEEK], outputRange: [0, 20 - headerBaseTop], extrapolate: 'clamp' })
    : 0;

  // Fades out (not a hard show/hide) as the sheet nears the true top — by
  // the time it's gone, headerExtraTranslateY has also finished sliding the
  // header row up into notch-clearing position, so there's nothing left to
  // grab a pill for. Position stays flat; insets.top is always comfortably
  // bigger than this fade's own [0,40] window, so the pill is already
  // invisible well before it would need repositioning to clear the notch.
  const grabPillOpacity = sheetY.interpolate({
    inputRange: [0, 40], outputRange: [sidePanel ? 1 : 0, 1], extrapolate: 'clamp',
  });

  // At the half peek, the hero (unchanged, full HERO_MAX height per an
  // earlier explicit "restore the height" request) fills almost the whole
  // visible window, leaving no room to see anything below it — the whole
  // point of a peek. Rather than shrinking the hero itself (tried before,
  // reverted), shift the hero AND the content below it up together, by the
  // SAME amount, as one rigid unit — the sheet's own overflow:hidden clips
  // whatever goes above y=0, so this reads as "the top of the photo is
  // cropped off, and you can see further down the page than heroMax would
  // normally allow." At sheetY=0 (full) this returns to 0 — normal spacing,
  // identical to the pushed page — so this is only ever visible while
  // still short of full. A SEPARATE transform from heroTranslateY/
  // heroStretchScale (below) rather than folded into them: those exist for
  // scroll-driven collapse, this is drag-driven and needs to keep working
  // identically regardless of whatever that system is doing (and vice
  // versa) — composing as two independent translateY entries in the same
  // transform array is additive and doesn't require touching that math.
  const heroParallaxY = inSheet
    ? sheetY.interpolate({ inputRange: [0, SHEET_PEEK], outputRange: [0, -180], extrapolate: 'clamp' })
    : 0;

  // Prefers the map's seeded status (see parkSheetProps) until the real
  // /api/visits fetch settles — without this, a visited park always opens
  // showing the "Log a visit" / bucket-toggle button set for one render,
  // then pops to "Log another visit" / "Edit last visit" once the fetch
  // lands, even though the map already knew the answer (it's what colors
  // the dot green). Once visitsLoaded flips true, this defers entirely to
  // the authoritative `visits` array — a stale/wrong seed self-corrects
  // the instant real data arrives, same as the rest of the seed system.
  const parkStatus = (() => {
    if (visits.some(v => !v.is_bucket_list && v.visited_date)) return 'visited';
    if (!visitsLoaded && hasSeed && seedStatus === 'visited') return 'visited';
    return 'notVisited';
  })();

  const sortedVisits = [...visits]
    .filter(v => !v.is_bucket_list && v.visited_date)
    .sort((a, b) => new Date(b.visited_date!).getTime() - new Date(a.visited_date!).getTime());
  const lastVisit = sortedVisits[0] ?? null;

  // Journal section's you/community tabs — community only shown at all
  // when there's actually something in it (no point offering a toggle to
  // an empty tab). Defaults to community specifically when the user has
  // no visits of their own yet, per an explicit request — otherwise
  // defaults to you, same as this section always worked before tabs
  // existed. journalTabOverride (set the instant either tab is tapped)
  // always wins once present.
  const hasCommunityPosts = communityParkPosts.length > 0;
  const journalTab = journalTabOverride ?? (visits.length === 0 && hasCommunityPosts ? 'community' : 'you');

  const handleEditVisitPress = () => {
    if (sortedVisits.length > 1) {
      setShowVisitPicker(true);
      return;
    }
    if (sortedVisits[0]) pushFromSheet(`/(modals)/log-visit?visitId=${sortedVisits[0].id}` as never);
  };

  // Up to 7 days, each with the low from the night right after it. Pairing
  // by position instead (nth day with nth night) put tonight's low under
  // tomorrow whenever the forecast starts at night.
  const forecastDays = (weather?.periods ?? []).flatMap((p, i, all) => {
    if (!p.isDaytime) return [];
    const next = all[i + 1];
    return [{ day: p, night: next && !next.isDaytime ? next : null }];
  }).slice(0, 7);

  // Every photo in order, the hero's one ringed and the rest dimmed (v2.1
  // redesign; Dan, Dec 4). It used to list only the next four after the hero.
  const stripImages: Array<{ img: NpsImage; actualIdx: number }> = [];
  if (nps && totalImgs >= 2) {
    for (let i = 0; i < Math.min(totalImgs, STRIP_MAX); i++) {
      stripImages.push({ img: nps.images[i], actualIdx: i });
    }
  }

  // Shared by the loading and failed states below — same dismissal a real
  // header back button uses (dismissSheet's own close animation inSheet,
  // a plain pop otherwise), so there's always a way off this screen even
  // when the fetch never seeded a name and is taking a while, or fails
  // outright. Previously neither state rendered any way to leave at all.
  const loadingBackBtn = (
    <View style={{ position: 'absolute', left: 16, top: insets.top + 8 }}>
      {/* Plain-surface glass (no onMedia/tint): this sits on C.bg, not a
          hero photo. */}
      <GlassButton
        style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
        onPress={() => inSheet ? dismissSheet() : onDismiss?.()}
        hitSlop={8}
        accessibilityLabel={inSheet ? 'Close' : 'Back'}
      >
        <Ionicons name="chevron-back" size={20} color={C.ink} />
      </GlassButton>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        {/* Seeded navigations never reach this branch (loading starts
            false — see hasSeed) — this is unseeded ones, where the name
            genuinely isn't known yet, so there's nothing better to show
            than the spinner. The back button is what actually matters
            here: previously there was no way off this screen if the fetch
            was slow. */}
        <ActivityIndicator size="large" color={C.primary} />
        {loadingBackBtn}
      </View>
    );
  }

  if (!park) {
    return (
      <View style={styles.loadingWrap}>
        <Ionicons name="cloud-offline-outline" size={36} color={C.inkMute} style={{ marginBottom: 10 }} />
        <Text style={{ color: C.inkMute, fontSize: 15, fontWeight: '600', marginBottom: 14 }}>
          Failed to load park
        </Text>
        <TouchableOpacity accessibilityRole="button"
          onPress={() => loadData()}
          style={{ paddingHorizontal: 20, paddingVertical: 10, backgroundColor: C.primary, borderRadius: 12 }}
        >
          <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: 14 }}>Retry</Text>
        </TouchableOpacity>
        {loadingBackBtn}
      </View>
    );
  }

  // Extracted for readability — the Journal section (below) just calls
  // whichever of these matches the active tab. Plain functions, not
  // components (called directly as renderJournalYou(), never as
  // <RenderJournalYou/>) — no reason to give React a new component
  // identity to track here. Defined here, after the !park guard above,
  // specifically because these reference `park` directly and TypeScript
  // only knows it's non-null once past that guard.
  const renderJournalYou = () => visits.length === 0 ? (
    <View style={styles.journalEmpty}>
      <Text style={{ fontSize: 36, marginBottom: 14 }}>🌲</Text>
      <Text style={{ fontWeight: '800', color: C.ink, fontSize: 16, marginBottom: 6 }}>
        No visits yet
      </Text>
      <Text style={{ color: C.inkMute, fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 22 }}>
        Log your first adventure at {park.name}.
      </Text>
      <TouchableOpacity accessibilityRole="button"
        style={[styles.journalEmptyBtn, { backgroundColor: C.primary }]}
        onPress={() => pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never)}
        activeOpacity={0.8}
      >
        <Ionicons name="pencil" size={14} color="#FFFBF1" />
        <Text style={styles.actionBtnText}>Log a visit</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <>
      {token && myParkPosts.length > 0
        ? (
            // 2 columns at iPad width — see the POSTS grid note on
            // renderJournalCommunity below for why flexWrap needs no
            // manual row-chunking.
            <View style={columns === 2 ? styles.postsGrid : undefined}>
              {myParkPosts.map(post => (
                <View key={post.id} style={columns === 2 ? styles.postsGridItem : undefined}>
                  <PostCard
                    post={post}
                    myUserId={user?.id ?? ''}
                    myAvatarUrl={user?.imageUrl}
                    myName={user?.fullName ?? user?.username}
                    onDelete={deletedId => setMyParkPosts(prev => prev.filter(p => p.id !== deletedId))}
                  />
                </View>
              ))}
            </View>
          )
        : visits.map(v => (
            <View key={v.id} style={[styles.visitCard, { marginBottom: 12 }]}>
              <Text style={styles.visitDate}>
                {v.visited_date
                  ? new Date(v.visited_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                  : 'No date'}
              </Text>
              {v.title ? <Text style={styles.visitTitle}>{v.title}</Text> : null}
              {v.notes ? <Text style={styles.visitNotes} numberOfLines={4}>{v.notes}</Text> : null}
            </View>
          ))
      }
      <TouchableOpacity accessibilityRole="button"
        style={[styles.actionBtnOutline, { borderColor: C.primary, marginTop: 4 }]}
        onPress={() => pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never)}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={16} color={C.primary} />
        <Text style={[styles.actionBtnOutlineText, { color: C.primary }]}>Log another visit</Text>
      </TouchableOpacity>
    </>
  );

  // 2 columns at iPad width — flexWrap lays children out left-to-right,
  // top-to-bottom in array order on its own (communityParkPosts is already
  // feed/recency order, no sort applied), so no manual row-chunking is
  // needed. A lone trailing post in an odd-count grid lands at the row's
  // start, column-width, not stretched full-row.
  const renderJournalCommunity = () => (
    <View style={columns === 2 ? styles.postsGrid : undefined}>
      {communityParkPosts.map(post => (
        <View key={post.id} style={columns === 2 ? styles.postsGridItem : undefined}>
          <PostCard
            post={post}
            myUserId={user?.id ?? ''}
            myAvatarUrl={user?.imageUrl}
            myName={user?.fullName ?? user?.username}
            onDelete={deletedId => setCommunityParkPosts(prev => prev.filter(p => p.id !== deletedId))}
          />
        </View>
      ))}
    </View>
  );

  const stateName = statesLabel(park.states, 60);

  const distanceAway = (userLocation && park.latitude && park.longitude)
    ? distanceMiles(userLocation.lat, userLocation.lng, parseFloat(park.latitude), parseFloat(park.longitude))
    : null;
  const distanceLabel = distanceAway != null
    ? fmtMilesAway(distanceAway, distanceUnit)
    : null;

  // Pinned, locking hero: the cover photo is an absolute overlay (not a
  // scrolling child) that stretches taller on overscroll, shrinks smoothly
  // as the page scrolls, and then locks at `barHeight` — the size it needs
  // to sit behind the frozen title — instead of continuing to shrink or
  // scrolling away. The frozen title itself fades/slides in separately once
  // locked (see `barAnim` below), not tied 1:1 to the image's shrink.
  // Taller on wide screens (iPad's pushed page), so a cover-cropped photo
  // shows more of itself (Dan, Dec 5); phones and the map's sheet keep 320.
  const heroBase = heroBaseFor(inSheet, winW, winH);
  const heroMax = heroBase + (sidePanel ? 0 : insets.top);
  // iPad's side panel: the park's full page, opened from its name.
  const openFullPage = () => router.push({
    pathname: '/park/[id]',
    params: { id: park.park_code, name: park.name, states: park.states, imageUrl: park.image_url ?? '' },
  } as never);
  // 44 (button height) + 8 (original breathing-room margin, back when this
  // was flatly `HERO_MIN + insets.top` with HERO_MIN=60=8+44+8) — derived
  // from headerTop instead of that flat constant so the collapsed banner
  // grows along with it whenever headerTop carries extra clearance.
  // Buttons poking out past the banner's blur (see the AnimatedBlurView
  // below) once scrolled was exactly what happened when only headerTop was
  // widened and this wasn't. This DOES matter for inSheet now — scroll (and
  // so the collapse this feeds) is only enabled once sheetFull, at which
  // point headerTop already equals the same insets.top+8 as the pushed
  // page, so this comes out identical to that case too.
  const barHeight = headerTop + 44 + 8;
  // Guarded: barHeight >= heroMax (e.g. a bad constant edit caught by Fast
  // Refresh) would flip shrinkDistance negative and crash every scroll
  // interpolation with "inputRange must be monotonically non-decreasing".
  const shrinkDistance = Math.max(1, heroMax - barHeight);
  // Everything below is transforms only — no animated `height`. Animating
  // layout off scrollY forces the JS driver (every scroll frame does a JS
  // round-trip + a layout pass), which is what made the collapse stutter on
  // fast flicks, worst right at the breakpoint where the title-swap state
  // update lands on the same JS frames. With transforms the scroll event
  // runs with useNativeDriver: true and the hero tracks the finger entirely
  // on the UI thread.
  //
  // Geometry: the hero box is FIXED at heroMax tall and clips its contents.
  //  - collapse: the box translates up (bottom edge rises exactly like the
  //    old height shrink), while the inner image counter-translates down by
  //    the same amount, so the image reads as pinned to the viewport with
  //    the window shrinking over it. Locks at barHeight worth of visible
  //    strip (clamp at shrinkDistance).
  //  - overscroll: the box scales from its top edge instead of growing
  //    taller, covering the stretch gap the fixed height would leave.
  const heroTranslateY = scrollY.interpolate({
    inputRange: [0, shrinkDistance],
    outputRange: [0, -shrinkDistance],
    extrapolate: 'clamp',
  });
  const heroStretchScale = scrollY.interpolate({
    inputRange: [-heroMax, 0],
    outputRange: [2, 1],
    extrapolate: 'clamp',
  });
  // heroStretchScale grows the hero box from its top edge (transformOrigin:
  // 'top'), so its bottom edge moves down by heroMax * (scale - 1) — the
  // title needs to move down by exactly that much on overscroll too, to
  // stay the same distance from the (now lower) bottom of the image,
  // without inheriting the scale itself (see heroTitleTranslateY below).
  const heroTitleOverscrollY = Animated.multiply(Animated.subtract(heroStretchScale, 1), heroMax);
  // heroTranslateY is 0 for any overscroll (negative scrollY, clamped) and
  // heroTitleOverscrollY is 0 for any normal scroll (positive scrollY,
  // clamped) — exactly one of the two is ever nonzero, so adding them just
  // picks whichever applies to the current scroll direction. heroParallaxY
  // (the sheet-drag shift, see its own comment above) is added in too —
  // without it, the big title would stay put while the hero image slides
  // up out from under it at the half peek, visually detaching the two.
  const heroTitleTranslateY = Animated.add(Animated.add(heroTranslateY, heroTitleOverscrollY), heroParallaxY);
  const heroImageCounterY = scrollY.interpolate({
    inputRange: [0, shrinkDistance],
    outputRange: [0, shrinkDistance],
    extrapolate: 'clamp',
  });
  // Rests at the photo's own framing now (it rested zoomed in at 1.15; Dan,
  // Dec 5: too cropped). Never below 1, or the image would narrow past the
  // screen edges.
  const heroImageScale = scrollY.interpolate({
    inputRange: [0, shrinkDistance],
    outputRange: [1, 1],
    extrapolate: 'clamp',
  });
  // The big title is bottom-anchored in the hero (heroContent's 22px bottom
  // padding + the 32px title line height), while the back/action buttons sit
  // fixed at headerTop through headerTop+44 (44px circles). Once the
  // shrinking hero's height puts the title's top edge at or below the
  // buttons' bottom edge, the title is unreadable behind them — that's the
  // actual moment to swap to the frozen title + "..." menu, not an
  // arbitrary point in the shrink.
  const collapseThreshold = heroMax - (headerTop + 44) - (22 + 32);
  // The two titles swap on this threshold as a hard switch (see
  // `titleCollapsed` renders below), not a scroll-scrubbed cross-fade — the
  // big one unmounts the instant the frozen one starts animating in, so
  // there is never a frame where both are visible at once.


  return (
    <View
      // Absolute + inset-0 (not just flex:1) when inSheet: this is now
      // rendered as a sibling inside map.tsx's own screen (see
      // ParkDetailRoute's comment above for why), not as the sole content
      // of a dedicated route, so it needs to explicitly claim the full
      // screen rather than relying on flex layout among map.tsx's other
      // (all absolutely-positioned) overlays.
      style={inSheet
        ? { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'transparent' }
        : { flex: 1, backgroundColor: C.bg }}
      // box-none: this View itself doesn't capture touches, only its
      // children do — so a tap/pan in the gap above the sheet (where the
      // real map, a sibling earlier in map.tsx's own tree, is directly
      // beneath) falls through to it instead of being swallowed here.
      // The sheet's own content below remains fully interactive regardless
      // (box-none only affects whether THIS view intercepts on behalf of
      // otherwise-empty area, not its children's own touch handling).
      pointerEvents={inSheet ? 'box-none' : undefined}
    >
      {/* Backdrop — purely visual dim as the sheet approaches full, no
          touch handling of its own (pointerEvents none) — the map beneath
          is meant to be genuinely interactive through the gap (pan/zoom/
          tap another dot), so nothing here should intercept taps. Dismiss-
          on-tap-the-map is instead the REAL map's own onPress handler (see
          map.tsx), which emits 'dismissParkSheet' for the listener below —
          it has to be the actual map handling its own tap for pan/pinch/
          tap-other-dots to work at all, so dismiss rides along on that
          same real interaction rather than a separate capturing layer
          here. Sits BEHIND the sheet's own Animated.View below via plain
          JSX order (both default zIndex 0, so insertion order decides
          paint order). */}
      {inSheet && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, {
            backgroundColor: '#000',
            opacity: sheetY.interpolate({
              inputRange: [0, SHEET_PEEK], outputRange: [0.4, 0], extrapolate: 'clamp',
            }),
          }]}
        />
      )}
      <Animated.View
        // Escape (two-finger Z) closes the sheet.
        onAccessibilityEscape={inSheet ? dismissSheet : undefined}
        style={inSheet ? {
          // iPad's side panel fills its card (map.tsx insets it top and
          // bottom): sized to the whole screen, its bottom and the pinned
          // Log a visit bar hung off the screen, out of reach.
          position: 'absolute', left: 0, right: 0, top: 0, ...(sidePanel ? { bottom: 0 } : { height: SH }),
          // translateY stays on sheetY (native-driver, not sheetYJS) — this
          // is the sheet's primary, most performance-sensitive motion. Kept
          // on its OWN node with nothing but transform in its style object —
          // background/radius live one level in (below) since borderRadius
          // isn't native-driver-eligible, and mixing an ineligible prop into
          // THIS node's style would throw the same "not supported by native
          // animated module" error transform itself is otherwise immune to.
          transform: [{ translateY: sheetY }],
        } : { flex: 1 }}
      >
      <Animated.View
        style={inSheet ? {
          flex: 1,
          backgroundColor: C.bg,
          // Flattens to square corners as the sheet nears the true top —
          // matches how a native iOS sheet's own corners flatten as it
          // approaches full, and reads correctly against the screen's own
          // edge instead of a rounded strip sitting oddly under the notch.
          // sheetYJS, not sheetY — borderRadius isn't native-driver-
          // eligible, same reasoning as headerBaseTop/headerExtraTranslateY
          // above, which is also exactly why this lives on its own node
          // instead of alongside the translateY above.
          borderTopLeftRadius: sidePanel ? 20 : sheetYJS.interpolate({ inputRange: [0, 40], outputRange: [0, 20], extrapolate: 'clamp' }),
          borderTopRightRadius: sidePanel ? 20 : sheetYJS.interpolate({ inputRange: [0, 40], outputRange: [0, 20], extrapolate: 'clamp' }),
          // The side panel is a floating card, rounded at the bottom too.
          borderBottomLeftRadius: sidePanel ? 20 : 0,
          borderBottomRightRadius: sidePanel ? 20 : 0,
          overflow: 'hidden',
        } : { flex: 1 }}
      >
      {/* Grab pill — purely decorative (pointerEvents none): dragging is
          already handled by heroPan/contentPan over a much broader area
          than this, it's just a visual cue that the sheet is draggable.
          Fades out (not a hard hide) as the sheet nears full — see
          grabPillOpacity above — rather than tracking headerExtraTranslateY's
          position: by the time it's gone, there's nothing left to fade
          it FROM, so it can stay at a flat offset the whole time. */}
      {inSheet && (
        // For VoiceOver the pill is the sheet's handle, as in Apple's own
        // sheets: double-tap opens it full or takes it back to half.
        <Animated.View
          pointerEvents="none"
          accessible
          accessibilityRole="button"
          accessibilityLabel={sheetFull ? 'Collapse the park sheet' : 'Expand the park sheet'}
          onAccessibilityTap={() => snapSheetTo(sheetFull ? SHEET_PEEK : 0)}
          style={{
            position: 'absolute', left: 0, right: 0, top: 10,
            alignItems: 'center', zIndex: 12,
            opacity: grabPillOpacity,
          }}
        >
          <View style={{ width: 36, height: 5, borderRadius: 2.5, backgroundColor: 'rgba(255,255,255,0.55)' }} />
        </Animated.View>
      )}
      {/* Same heroParallaxY shift as the hero above — moving together,
          by the same amount, is what keeps the stats row directly below
          the hero's own bottom edge (normal layout, untouched) while the
          pair of them slides up as one unit. */}
      <Animated.View
        {...(inSheet ? contentPan.panHandlers : {})}
        style={{ flex: 1, transform: [{ translateY: heroParallaxY }] }}
      >
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.screen}
        // Enabled only once the sheet is fully expanded — below that,
        // dragging (anywhere in this wrapper, or on the hero above it)
        // moves the sheet instead (see contentPan/heroPan). This isn't the
        // formSheet won't-fix-bug workaround anymore (there's no native
        // formSheet here at all) — it's the same "not full = drag moves
        // the sheet, full = content scrolls" split a hand-built bottom
        // sheet needs regardless, so a downward drag never has to guess
        // between the two.
        scrollEnabled={!inSheet || sheetFull}
        // inSheet, the native rubber-band bounce at the top competes with
        // contentPan's own reverse hand-off (see its own comment above) —
        // PanResponder's onMoveShouldSetPanResponderCapture returning true
        // doesn't cleanly preempt a native scroll gesture already stretching
        // the content, so a drag from the body (not the hero, which is
        // outside this ScrollView and never had a native gesture to fight)
        // read as the cover image stretching hugely before the sheet-drag
        // took over, instead of the hero's own clean immediate drag. No
        // native bounce at all removes the thing being fought, rather than
        // trying to out-race it with a smaller threshold. Pushed page keeps
        // the normal iOS bounce — there's no sheet-drag to hand off to there.
        bounces={!inSheet}
        overScrollMode={inSheet ? 'never' : 'auto'}
        showsVerticalScrollIndicator={false}
        // On iPad the body is a centered 760pt reading column under the
        // full-width hero (v2.1 redesign; readingColumn below). The scroll
        // content itself stays full width, so the sides scroll too (Dan,
        // Dec 5: they didn't when the content was the column).
        contentContainerStyle={{ paddingTop: heroMax, paddingBottom: bottomOverlayHeight + 12 }}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          {
            // Transform-only consumers (see hero interpolations) — keep it
            // that way. Reintroducing an animated height/layout prop off
            // scrollY forces this back to false and brings the fast-scroll
            // stutter back.
            useNativeDriver: true,
            listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
              const y = e.nativeEvent.contentOffset.y;
              scrollYRef.current = y;
              // Blur over the shrinking cover ramps with scroll progress,
              // hitting max exactly at the lock point (cover fully off
              // screen). JS-driven on purpose: `intensity` isn't a style
              // prop, so it can't ride the native-driver scrollY — and this
              // listener already runs per scroll frame anyway.
              blurAnim.setValue(Math.min(Math.max(y / shrinkDistance, 0), 1));
              // Scroll velocity (px/ms) from consecutive samples. Gaps over
              // 100ms mean the finger was resting between distinct scrolls,
              // not moving — treat those as zero rather than dividing a big
              // offset jump by a big time gap and calling it slow.
              const now = Date.now();
              const dt = now - lastScrollSample.current.t;
              const vel = dt > 0 && dt < 100 ? Math.abs(y - lastScrollSample.current.y) / dt : 0;
              lastScrollSample.current = { y, t: now };
              const collapsed = y >= collapseThreshold;
              if (collapsed !== titleCollapsedRef.current) {
                titleCollapsedRef.current = collapsed;
                setTitleCollapsed(collapsed);
                Animated.timing(barAnim, {
                  toValue: collapsed ? 1 : 0,
                  duration: 220,
                  useNativeDriver: true,
                }).start();
                Animated.timing(actionsAnim, {
                  toValue: collapsed ? 1 : 0,
                  // Lazy 420ms at a leisurely scroll, tightening toward
                  // 160ms as velocity climbs so the buttons are out of the
                  // frozen title's lane (their fade completes at 70% of the
                  // duration) by the time its own 220ms slide-in lands.
                  duration: Math.max(160, Math.min(420, 420 - vel * 160)),
                  useNativeDriver: true,
                }).start();
              }
            },
          }
        )}
      >
        {!inSheet && (
          // Over the hero, inside the scroll content: taps open the photo,
          // sideways swipes change it (heroPan claims only those), and
          // vertical drags fall through to the page's own scrolling.
          <View
            style={[styles.heroTouch, { height: heroMax }]}
            {...heroPan.panHandlers}
            onTouchStart={() => holdHero(true)}
            onTouchEnd={() => holdHero(false)}
            onTouchCancel={() => holdHero(false)}
          >
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              disabled={!lightboxImages.length}
              onPress={() => { lightboxImages.length && openImageLightbox({ images: lightboxImages, initialIndex: totalImgs > 0 ? heroIdx : 0, onClose: () => {} }); }}
              accessibilityRole="imagebutton"
              accessibilityLabel="Open photos"
            />
          </View>
        )}
        <View style={styles.readingColumn}>
        {/* First thing in the scrollable content, not after the photo strip —
            in the half-sheet peek, the strip alone could push it below the
            visible fold, reading as "the banner doesn't show" even though it
            was rendering fine, just scrolled out of view. */}
        {offlineFetchedAt && (
          <OfflineBanner fetchedAt={offlineFetchedAt} noun="park details" style={{ marginTop: 12 }} />
        )}

        {/* ── Photo strip ──────────────────────────────────────────────────── */}
        {/* Skeleton — reserves the strip's exact footprint (PHOTO_STRIP_HEIGHT,
            shared with the real ScrollView below) while nps is still in
            flight, so the stats row below doesn't pop downward the instant
            it arrives. nps isn't seeded (only name/states/description/lat/
            long/imageUrl/status are, see hasSeed above), so this shows for
            every park view, seeded or not — not just a cold, unseeded load.
            Box count is cachedStripCount when known (exact — see its own
            comment above) or a fixed guess of 4 (it fills the width — see stripImages
            in stripImages below) otherwise; skipped
            entirely when the cache confirms 0 (this park has fewer than 2
            total images, so no strip will render once nps loads either).
            Every box is styles.photoStripItem UNCHANGED (its own base
            width: 110, no override) — the real strip below is the same
            fixed width regardless of count now, so there's no stretch
            formula left to keep in sync; any guessed count matches real
            box widths exactly, only the count itself can be off. */}
        {nps === null && cachedStripCount !== 0 && (
          <View style={[styles.photoStrip, { height: PHOTO_STRIP_HEIGHT }]}>
            {Array.from({ length: cachedStripCount ?? 4 }).map((_, i) => (
              // The same ring-and-photo boxes as the real strip below, so
              // nothing moves when it arrives. The first box is the cover,
              // already in the hero: it gets the ink ring and the cover
              // photo now (Dan, Dec 5: the ring used to appear only once
              // every photo had loaded); the rest are dimmed placeholders.
              <View key={i} style={[styles.stripRing, i === 0 && styles.stripRingOn]}>
                <View style={[styles.stripPhoto, i > 0 && styles.stripPhotoOff]}>
                  <LinearGradient
                    colors={parkGradient(park.park_code)}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  {i === 0 && park.image_url ? (
                    <ExpoImage
                      source={{ uri: npsImage(park.image_url) }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
        {stripImages.length > 0 && (
          <ScrollView
            ref={stripRef}
            horizontal showsHorizontalScrollIndicator={false}
            style={{ height: PHOTO_STRIP_HEIGHT }}
            contentContainerStyle={styles.photoStrip}
            onLayout={e => setStripW(e.nativeEvent.layout.width)}
          >
            {stripImages.map(({ img, actualIdx }) => {
              const gc = parkGradient(park.park_code);
              const on = actualIdx === heroIdx;
              // The hero's photo: ink ring (black in light mode, cream in
              // dark), and a tap opens it full screen. Any other: dimmed,
              // and a tap shows it in the hero.
              return (
                <TouchableOpacity
                  key={actualIdx}
                  onPress={() => on
                    ? openImageLightbox({ images: nps!.images, initialIndex: actualIdx, onClose: () => {} })
                    : pickHero(actualIdx)}
                  activeOpacity={0.85}
                  style={[styles.stripRing, on && styles.stripRingOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Photo ${actualIdx + 1} of ${totalImgs}`}
                >
                  <View style={[styles.stripPhoto, !on && styles.stripPhotoOff]}>
                  <LinearGradient
                    colors={gc}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  {/* NPS.gov's own image URLs (see the /nps API route) are
                      stable, permanent CDN links — the same park always
                      returns the same url — and cachePolicy="memory-disk"
                      is already set, so a park viewed again in the same
                      session should be a genuine cache hit. 800ms was long
                      enough that even a cache hit still read as "loading
                      it again" — this screen fully remounts (key={park_
                      code} in map.tsx) every time you switch parks, so
                      EVERY ExpoImage here is a brand-new native view each
                      time regardless of whether its bytes are cached, and
                      transition plays out on that view's own mount
                      lifecycle. 200ms keeps a genuine first-time load from
                      popping in harshly without being long enough to read
                      as a real reload on a cache hit. */}
                  <ExpoImage
                    source={{ uri: npsImage(img.url) }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    transition={200}
                    cachePolicy="memory-disk"
                  />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* ── Quick stats (+ friends who've visited, same card) ───────────────
            One white card, not two — a thin internal divider separates the
            stat cells from the mutuals row instead of a second
            rounded/bordered card with its own gap underneath. */}
        <View
          style={[
            styles.statsCard,
            // The strip OR its skeleton (both above, both styles.photoStrip)
            // already end in their own 12px bottom padding — matching that
            // same 12px is the hero-to-strip gap too, so no extra marginTop
            // is needed here whenever either is present, or the two gaps
            // would read as unequal (12 above, 24 below). nps === null
            // covers the skeleton case — stripImages is still [] then (it's
            // derived from nps), so checking its length alone would miss
            // it and cause a second, smaller pop (24→12) once nps arrives
            // on top of the strip's own content pop. Falls back to 12 only
            // once nps has genuinely resolved with zero images to show.
            { marginTop: (nps === null || stripImages.length > 0) ? 0 : 12 },
          ]}
        >
          {/* Two by two (Dan, Dec 11): four across squeezed a multi-state
              park's states into a tall, narrow column. Half the width each,
              the states fit on a line or two. */}
          <View style={styles.statsRow}>
            <StatCell label={park.states.includes(',') ? 'States' : 'State'} value={statesLabel(park.states, 40)} />
            <View style={styles.statDivider} />
            <StatCell
              label="Status"
              // Only the map's seed knows the status before visits load. Explore,
              // search and the rest pass a name but no status, so "Not yet"
              // then would be a guess that flips (Dan, Dec 19).
              value={!visitsLoaded && !seedStatus
                ? (isOnline ? null : '—')
                : parkStatus === 'visited' ? 'Visited' : onBucket ? 'Bucket list' : 'Not yet'}
              valueColor={parkStatus === 'visited' ? C.visited : onBucket ? C.bucket : C.inkMute}
            />
          </View>
          <View style={styles.statsRowDivider} />
          <View style={styles.statsRow}>
            <StatCell
              label="Visits"
              // Not 0 while loading: that's a wrong number, then a jump (Dan,
              // Dec 19). Offline, visits never load here, so a dash.
              value={visitsLoaded ? String(visits.length) : isOnline ? null : '—'}
              onPress={() => { setPageTab('community'); setJournalTabOverride('you'); }}
            />
            {distanceLabel && (
              <>
                <View style={styles.statDivider} />
                <StatCell label="Distance" value={distanceLabel} />
              </>
            )}
          </View>

          {/* Omitted entirely at zero (no offline-fallback text/spinner
              needed — it's a nice-to-have, not core content) and while
              offline, since this depends on the current user's live friends
              list rather than anything cached for offline viewing. */}
          {/* Holds the row's place while it loads, so the card doesn't grow
              when it lands (Dan, Dec 19). Parks nobody else has visited
              still lose the row once that's known. */}
          {isOnline && !visitors && !visitorsSettled && (
            <>
              <View style={styles.statsCardDivider} />
              <FriendsVisitedPlaceholder />
            </>
          )}
          {isOnline && visitors && (visitors.total > 0 || (visitors.others_total ?? 0) > 0) && (
            <>
              <View style={styles.statsCardDivider} />
              <FriendsVisitedRow
                friends={visitors.friends}
                others={visitors.others ?? []}
                onPress={() => setShowFriendsSheet(true)}
              />
            </>
          )}
        </View>

        {/* marginTop 0, not styles.divider's own 12 — statsCard already ends
            in its own marginBottom: 12, so the default would stack to 24
            here, same double-margin issue statsCard's own top gap had
            against the photo strip above it. */}
        <View style={[styles.divider, { marginTop: 0 }]} />

        <View style={styles.pageTabWrap}>
          <GlassScrubTabs
            segments={[
              { key: 'info', label: 'Info' },
              { key: 'community', label: communityParkPosts.length > 0 ? `Community (${communityParkPosts.length})` : 'Community' },
            ]}
            active={pageTab}
            onChange={setPageTabDeferred}
          />
        </View>

        {pageTab === 'info' && (
        <>
        <ParkGuideCard
          parkCode={id}
          status={parkStatus === 'visited' ? 'visited' : onBucket ? 'bucketList' : 'notVisited'}
          trips={trips}
        />
        {/* ── About ─────────────────────────────────────────────────────────── */}
        {/* Shows the section (spinner inside) as soon as we know it's
            coming, i.e. before parkLoaded, rather than not existing at all
            until park.description lands — that "everything pops in at
            once" jump was the actual complaint here, not any one section
            being slow on its own. */}
        {!parkLoaded ? (
          <Section title="About">{sectionSpinner}</Section>
        ) : park.description ? (
          <Section title="About">
            <Text style={styles.bodyText}>{park.description}</Text>
          </Section>
        ) : null}

        {/* ── Activities ───────────────────────────────────────────────────── */}
        {!npsLoaded ? (
          <Section title="Activities">{sectionSpinner}</Section>
        ) : nps?.activities && nps.activities.length > 0 ? (
          <Section title="Activities">
            <ChipGrid items={nps.activities} />
          </Section>
        ) : null}

        {/* ── Topics ───────────────────────────────────────────────────────── */}
        {!npsLoaded ? null : nps?.topics && nps.topics.length > 0 ? (
          <Section title="Topics" defaultOpen={false}>
            <ChipGrid items={nps.topics} muted />
          </Section>
        ) : null}

        {/* ── Operating hours ───────────────────────────────────────────────── */}
        {!npsLoaded ? null : nps?.operatingHours && nps.operatingHours.length > 0 ? (
          <Section
            title="Operating hours"
            defaultOpen={false}
            collapsedTag={(() => {
              const st = openNow(nps.operatingHours[0], park.states);
              if (st === 'open') return { label: 'Open', color: C.visited as string, bg: 'rgba(63,125,88,0.14)' };
              if (st === 'closed') return { label: 'Closed', color: '#C0453A', bg: 'rgba(192,69,58,0.12)' };
              return null;
            })()}
          >
            {nps.operatingHours.map((h, hi) => (
              <View key={hi} style={[styles.hoursCard, hi < nps.operatingHours.length - 1 && { marginBottom: 10 }]}>
                {nps.operatingHours.length > 1 && (
                  <Text style={styles.hoursName}>{h.name}</Text>
                )}
                {DAYS.map(day => {
                  const val = h.standardHours?.[day.toLowerCase()] ?? '—';
                  return (
                    <View key={day} style={styles.hoursRow}>
                      <Text style={styles.hoursDay}>{day}</Text>
                      <Text style={styles.hoursVal}>{val}</Text>
                    </View>
                  );
                })}
                {h.description ? (
                  <Text style={[styles.bodyText, { marginTop: 10 }]}>
                    {h.description}
                  </Text>
                ) : null}
              </View>
            ))}
          </Section>
        ) : null}

        {/* ── Location ──────────────────────────────────────────────────────── */}
        {/* No spinner of its own — About above already stands in for
            "park data is loading" (same parkLoaded flag); this just waits
            quietly and appears once it lands, same as Topics/Hours do
            relative to Activities' spinner for the nps-derived block. */}
        {!parkLoaded ? null : park.latitude && park.longitude ? (
          <Section title="Location">
            <View style={styles.miniMapContainer}>
              <MapView
                style={styles.miniMap}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                initialRegion={{
                  latitude: parseFloat(park.latitude),
                  longitude: parseFloat(park.longitude),
                  latitudeDelta: 1.2,
                  longitudeDelta: 1.2,
                }}
                showsUserLocation={false}
                showsMyLocationButton={false}
                showsCompass={false}
                toolbarEnabled={false}
                moveOnMarkerPress={false}
                pointerEvents="none"
              >
                <Marker
                  coordinate={{
                    latitude: parseFloat(park.latitude),
                    longitude: parseFloat(park.longitude),
                  }}
                  pinColor={C.primary}
                />
              </MapView>
            </View>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.viewOnMapBtn, actionBtnHeight != null && { height: actionBtnHeight, paddingVertical: 0 }]}
              // In the sheet the full map is already right underneath —
              // collapse to half (snapSheetTo, same as the top-left chevron
              // once full — this button only scrolls into view once
              // scrolling is enabled, i.e. only ever reachable at full, so
              // there's no half-screen case to worry about here) instead of
              // dismissing outright or pushing a second map on top of it —
              // matches the end state the pushed-page branch below produces
              // (its own deep-link reopens the sheet at half, never full).
              // Either way, "View ON the map" should actually show it
              // close up, not just whatever pan/zoom the map already
              // happens to be at — inSheet, map.tsx is already mounted
              // right there, so a direct event is reliable; pushed, it
              // may not even be mounted yet, so this rides the existing
              // parkCode deep-link params instead (zoomClose, read by
              // map.tsx's focusParkCode effect).
              onPress={() => {
                if (inSheet) {
                  DeviceEventEmitter.emit('zoomToParkOnMap', {
                    latitude: parseFloat(park.latitude!),
                    longitude: parseFloat(park.longitude!),
                  });
                  snapSheetTo(SHEET_PEEK);
                } else {
                  router.push({ pathname: '/(tabs)/map', params: { parkCode: park.park_code, zoomClose: '1' } } as never);
                }
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.viewOnMapBtnText, { color: C.primary }]}>View on full map</Text>
              <Ionicons name="arrow-forward" size={13} color={C.primary} />
            </TouchableOpacity>
          </Section>
        ) : null}

        {/* ── Entrance fees ─────────────────────────────────────────────────── */}
        {!npsLoaded ? null : nps?.entranceFees && nps.entranceFees.length > 0 ? (
          <Section title="Entrance fees" defaultOpen={false}>
            {nps.entranceFees.map((fee, fi) => (
              <View key={fi} style={[styles.feeRow, fi < nps.entranceFees.length - 1 && { marginBottom: 12 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 }}>
                  <Text style={styles.feeName}>{fee.title || 'Entrance'}</Text>
                  <Text style={[styles.feeCost, { color: C.primary }]}>
                    {fee.cost === '0.00' || fee.cost === '0' ? 'Free' : `$${parseFloat(fee.cost).toFixed(0)}`}
                  </Text>
                </View>
                {fee.description ? (
                  <Text style={styles.feeDesc}>{fee.description}</Text>
                ) : null}
              </View>
            ))}
          </Section>
        ) : null}

        {/* ── Directions ───────────────────────────────────────────────────── */}
        {!npsLoaded ? null : nps?.directionsInfo ? (
          <Section title="Directions" defaultOpen={false}>
            <Text style={styles.bodyText}>{nps.directionsInfo}</Text>
            {nps.directionsUrl ? (
              <TouchableOpacity accessibilityRole="button"
                onPress={() => Linking.openURL(nps.directionsUrl)}
                style={styles.linkBtn}
              >
                <Ionicons name="navigate-outline" size={14} color={C.primary} />
                <Text style={[styles.linkBtnText, { color: C.primary }]}>Open directions</Text>
              </TouchableOpacity>
            ) : null}
          </Section>
        ) : null}

        {/* ── Contact ───────────────────────────────────────────────────────── */}
        {!npsLoaded ? null : (nps?.phone || nps?.email || nps?.url) ? (
          <Section title="Contact" defaultOpen={false}>
            <View style={{ gap: 10 }}>
              {nps.phone ? (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.contactRow}
                  onPress={() => Linking.openURL(`tel:${nps.phone.replace(/\D/g, '')}`)}
                >
                  <Ionicons name="call-outline" size={15} color={C.inkMute} />
                  <Text style={styles.contactText}>{nps.phone}</Text>
                </TouchableOpacity>
              ) : null}
              {nps.email ? (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.contactRow}
                  onPress={() => Linking.openURL(`mailto:${nps.email}`)}
                >
                  <Ionicons name="mail-outline" size={15} color={C.inkMute} />
                  <Text style={styles.contactText}>{nps.email}</Text>
                </TouchableOpacity>
              ) : null}
              {nps.url ? (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.contactRow}
                  onPress={() => Linking.openURL(nps.url)}
                >
                  <Ionicons name="globe-outline" size={15} color={C.inkMute} />
                  <Text style={styles.contactText}>NPS Website</Text>
                  <Ionicons name="arrow-forward" size={11} color={C.inkMute} />
                </TouchableOpacity>
              ) : null}
            </View>
          </Section>
        ) : null}

        {/* ── Weather ───────────────────────────────────────────────────────── */}
        {/* One Section for both data sources, not two swapped by which has
            loaded — nps.weatherInfo (bundled with the rest of the NPS fetch)
            typically arrives well before forecastDays (a separate, slower
            NWS call), and remounting an entirely different Section
            ("Weather" -> "Weather Forecast") the moment the forecast caught
            up threw away its open/animation state and popped visibly. This
            mounts once as soon as either is available and just fills in the
            forecast row underneath when it arrives, same as any other
            section whose content grows while open. */}
        {/* Also renders (with a spinner standing in for the forecast row)
            while the NWS fetch is still in flight and nothing else has
            landed yet — otherwise this section, sitting well below the
            instantly-seeded name/hero/first-image, just wasn't there at
            all for however long the forecast took, with no sign anything
            was still coming. Disappears for good only once the fetch has
            actually settled with nothing to show. */}
        {(forecastDays.length > 0 || nps?.weatherInfo || !weatherLoaded) && (
          <Section title="Weather">
            {!weatherLoaded && forecastDays.length === 0 && sectionSpinner}
            {forecastDays.length > 0 && (
              // A 7-day strip that snaps card by card (v2.1 redesign).
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -16 }}
                contentContainerStyle={{ gap: WEATHER_GAP, paddingHorizontal: 16, paddingBottom: 4 }}
                snapToInterval={weatherW + WEATHER_GAP}
                decelerationRate="fast"
              >
                {forecastDays.map(({ day, night }) => (
                  <View key={day.startTime} style={[styles.weatherCard, { width: weatherW }]}>
                    <Text style={styles.weatherDay} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{dayLabel(day)}</Text>
                    <Text style={styles.weatherEmoji}>{weatherEmoji(day.shortForecast)}</Text>
                    <Text style={styles.weatherTemp}>{fmtTemp(day.temperature, day.temperatureUnit)}{tempUnit}</Text>
                    {night && <Text style={styles.weatherLow}>{fmtTemp(night.temperature, night.temperatureUnit)} low</Text>}
                    <Text style={styles.weatherDesc} numberOfLines={2}>{day.shortForecast}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
            {nps?.weatherInfo && (
              <Text style={[styles.bodyText, forecastDays.length > 0 && { marginTop: 12 }]}>{nps.weatherInfo}</Text>
            )}
          </Section>
        )}

        {/* ── Attribution ───────────────────────────────────────────────────── */}
        <View style={styles.attribution}>
          <Text style={styles.attributionText}>
            Park information is sourced directly from the{" "}
            <Text style={styles.attributionLink} onPress={() => Linking.openURL("https://www.nps.gov")}>
              National Park Service (NPS)
            </Text>
            . Weather forecasts are provided by the{" "}
            <Text style={styles.attributionLink} onPress={() => Linking.openURL("https://www.weather.gov")}>
              National Weather Service (NWS)
            </Text>
            . ParkQuest does not guarantee the accuracy, completeness, or timeliness of any information displayed. Always verify details with official sources before your visit.
          </Text>
        </View>
        </>
        )}

        {/* ── Community tab ─────────────────────────────────────────────────
            Own/community posts, surfaced directly under the switcher instead
            of behind a second, nested collapsible header — the switcher
            itself is already that disclosure control. No animated clip
            container here (unlike Section), so the You/Everyone swap is a
            plain instant re-render — nothing to remeasure, nothing to clip
            mid-transition. */}
        {pageTab === 'community' && (
          <View style={styles.section}>
            {/* Only offered when there's actually something on BOTH sides to
                switch between — community posts (friends' AND public
                strangers', see communityParkPosts/is_friend_post in the
                fetch above) AND your own visits. No visits of your own means
                "You" would just be the empty "log a visit" invite (see
                renderJournalYou), so there's nothing to toggle to; this
                falls through to showing the community content directly
                (journalTab already defaults to 'community' in that case —
                see journalTab above). */}
            {hasCommunityPosts && visits.length > 0 && (
              // The design's compact switch, the same control as Info /
              // Community above (Dan, Dec 4: this one didn't match).
              <View style={styles.journalTabRow}>
                <GlassScrubTabs
                  size="small"
                  segments={[{ key: 'you', label: 'You' }, { key: 'community', label: 'Everyone' }]}
                  active={journalTab}
                  onChange={k => setJournalTabOverride(k)}
                />
              </View>
            )}
            {journalTab === 'you' ? renderJournalYou() : renderJournalCommunity()}
          </View>
        )}
        </View>
      </Animated.ScrollView>
      </Animated.View>

      {showFriendsSheet && visitors && (
        <FriendsVisitedSheet
          friends={visitors.friends}
          others={visitors.others ?? []}
          onClose={() => setShowFriendsSheet(false)}
        />
      )}

      {showVisitPicker && (
        <VisitPickerSheet
          visits={sortedVisits.map(v => ({ id: v.id, visited_date: v.visited_date!, title: v.title }))}
          onSelect={(visitId) => pushFromSheet(`/(modals)/log-visit?visitId=${visitId}` as never)}
          onClose={() => setShowVisitPicker(false)}
        />
      )}

      {/* ── Hero — absolute overlay (not a scrolling child), pinned at the
          top. Fixed heroMax height; all motion is transforms (see the
          heroTranslateY/heroStretchScale/heroImageCounterY interpolations
          above for the geometry and why layout must never animate here).
          The big title is bottom-anchored inside, so it rides the
          translating bottom edge exactly like it rode the old height
          shrink. */}
      <Animated.View
        style={[styles.hero, {
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5,
          height: heroMax, overflow: 'hidden', justifyContent: 'flex-start',
          backgroundColor: parkColor(park.park_code),
          transformOrigin: 'top',
          // heroParallaxY: a second, independent translateY (see its own
          // comment above) that shifts the hero up at the half peek and
          // eases back to 0 by full — composes additively with
          // heroTranslateY since both are plain translateY entries applied
          // before the scale.
          transform: [{ translateY: heroTranslateY }, { translateY: heroParallaxY }, { scale: heroStretchScale }],
        }]}
        // On the pushed page the hero takes no touches itself: a clear layer
        // at the top of the scroll content (heroTouch) does, so a vertical
        // drag over the photo scrolls the page (Dan, Dec 5). In the map's
        // sheet a vertical drag here moves the sheet instead, as before.
        pointerEvents={inSheet ? 'auto' : 'none'}
        {...(inSheet ? {
          ...heroPan.panHandlers,
          onTouchStart: () => holdHero(true),
          onTouchEnd: () => holdHero(false),
          onTouchCancel: () => holdHero(false),
        } : {})}
      >
        <Animated.View
          style={{
            height: heroMax, transformOrigin: 'top',
            transform: [{ translateY: heroImageCounterY }, { scale: heroImageScale }],
          }}
        >
          {/* The photo strip: the photo shown and the one either side, each
              box at its own place along the strip (heroV), slid by heroX. */}
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: heroX }] }]}>
            {heroSlots.map(({ v, url }) => (
              <ExpoImage
                key={v}
                source={{ uri: url }}
                style={{ position: 'absolute', top: 0, bottom: 0, left: v * heroBoxW, width: heroBoxW }}
                contentFit="cover"
                contentPosition="top"
                cachePolicy="memory-disk"
                // Default downscaling decodes the bitmap at container size,
                // so the pull-down stretch (up to 2x via heroStretchScale)
                // magnifies a screen-sized decode and reads as blur. Full-res
                // decode keeps the overscroll zoom sharp.
                allowDownscaling={false}
                onLoad={e => {
                  if (!heroLoaded) setHeroLoaded(true);
                  // Its real size, for the header icons' colors (headerLight).
                  const { width: w, height: h } = e.source;
                  setHeroSizes(prev => prev[url]?.w === w && prev[url]?.h === h ? prev : { ...prev, [url]: { w, h } });
                }}
              />
            ))}
          </Animated.View>
          {inSheet && heroImage && (
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              disabled={!nps?.images?.length}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${park.name} photos`}
              accessibilityHint="Opens them full screen"
              onPress={() => {
                // At half, a tap on the cover expands to full instead of
                // opening the lightbox straight away — matches every other
                // tap in the peeked area (see contentPan above); tap again
                // once full to actually open it.
                if (inSheet && !sheetFull) { snapSheetTo(0); return; }
                lightboxImages.length && openImageLightbox({ images: lightboxImages, initialIndex: totalImgs > 0 ? heroIdx : 0, onClose: () => {} });
              }}
            />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.78)', 'rgba(0,0,0,0.42)', 'transparent']}
            locations={[0, 0.35, 0.65]}
            start={{ x: 0, y: 1 }}
            end={{ x: 0, y: 0 }}
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none"
          />
        </Animated.View>

        {/* Readability blur for the frozen-title strip. Lives INSIDE the
            clipped hero box so it always covers exactly the visible cover —
            a screen-fixed band only matched the hero once locked, and
            mid-shrink showed a hard blurred/sharp seam across the image.
            Intensity ramps with scroll (blurAnim, set in the scroll
            listener): zero under the big title, max at the lock point.
            Animating `intensity` is safe where animating opacity is not —
            it drives the effect's own fraction rather than alpha-ing a
            UIVisualEffectView ancestor (which kills the effect, same
            failure as the "..." glass circle). */}
        <AnimatedBlurView
          // Late onset: nothing until ~60% of the collapse (attention is
          // still on the cover/big title), then ramps to max at the lock.
          intensity={blurAnim.interpolate({ inputRange: [0.6, 1], outputRange: [0, 10], extrapolate: 'clamp' })}
          tint="default"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Title — a SEPARATE box from the hero above, not a child of it. RN
          transforms apply to the whole subtree, so when this lived inside
          the hero it inherited heroStretchScale along with the image,
          ballooning the title up to 2x on pull-down overscroll. This box
          only ever translates (heroTitleTranslateY — shrink tracking while
          scrolling, or matching the image's overscroll growth from the
          bottom, never both at once), so the title stays the same distance
          from the image's bottom edge in both directions without ever
          scaling itself. */}
      {/* Only the park's name takes taps here (in the sheet), so the rest
          of the cover still opens the photos under it. */}
      <Animated.View
        pointerEvents={inSheet && !titleCollapsed ? 'box-none' : 'none'}
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 6,
          height: heroMax, transform: [{ translateY: heroTitleTranslateY }],
        }}
      >
        {/* Fades out (1 - barAnim) as the frozen title fades in — always
            mounted so the fade actually animates (same native-driver
            mid-flight-mount caveat as the frozen title). */}
        <Animated.View
          pointerEvents="box-none"
          style={[styles.heroContent, {
            position: 'absolute', left: 0, right: 0, bottom: 0,
            opacity: barAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          }]}
        >
          <View pointerEvents="none">
            <Text style={styles.heroDesignation} maxFontSizeMultiplier={sheetLarge ? 1.4 : undefined}>{stateName}</Text>
          </View>
          {/* In the sheet the name is a link (Dan, Dec 25): on iPad's side
              panel it opens the park's full page (it replaced an expand
              button that ran into the collapsed title); in the half sheet
              it opens the sheet full. */}
          {inSheet ? (
            // The cover's own drag handling on a parent of the link, so a
            // drag that starts on the name still moves the sheet or the
            // photos; a plain tap stays the link's.
            <View {...heroPan.panHandlers} style={{ alignSelf: 'flex-start' }}>
              <TouchableOpacity
                onPress={sidePanel ? openFullPage : () => snapSheetTo(0)}
                activeOpacity={0.7}
                accessibilityRole="header"
                accessibilityHint={sidePanel ? 'Opens the park’s full page' : 'Opens the sheet full'}
              >
                <Text style={styles.heroName} {...heroNameFit}>{park.name}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.heroName} accessibilityRole="header">{park.name}</Text>
          )}
          {/* Which photo is showing (v2.1 redesign): a short dash each, the
              current one long and white. Nine at most; past that the row
              slides with the current photo. */}
          {/* Drawn from the first frame (Dan, Dec 5: the row arriving with
              the photos pushed the title up a beat after the page opened).
              Until NPS's photos are in, the cover's dash shows alone (or the
              offline cache's count); the rest join it in the same row. */}
          {/* The dashes and the full-screen cue share one row under the
              name, so a long name never runs under the cue (Dan, Dec 11:
              Shenandoah National Park did). The row's negative margins keep
              the name where the dashes alone put it. */}
          {((nps === null ? cachedStripCount !== 0 : totalImgs > 1) || lightboxImages.length > 0) && (
            <View style={styles.heroFoot} pointerEvents="none">
              {(nps === null ? cachedStripCount !== 0 : totalImgs > 1) ? (() => {
                const count = nps === null ? Math.max(1, cachedStripCount ?? 1) : totalImgs;
                const idx = nps === null ? 0 : heroIdx;
                const shown = Math.min(count, 9);
                const start = Math.min(Math.max(idx - 4, 0), count - shown);
                return (
                  <View style={styles.heroDashes}>
                    {Array.from({ length: shown }, (_, i) => (
                      <View key={start + i} style={[styles.heroDash, start + i === idx && styles.heroDashOn]} />
                    ))}
                  </View>
                );
              })() : <View />}
              {/* A cue that the photo opens full screen (Dan, Dec 5); the
                  whole photo is the tap target. A plain dark circle, not
                  glass: this layer fades as the title collapses, and glass
                  under a fade renders no material. */}
              {lightboxImages.length > 0 && (
                <View style={styles.heroExpand} pointerEvents="none">
                  <Ionicons name="expand" size={16} color="#FFFBF1" />
                </View>
              )}
            </View>
          )}
        </Animated.View>
      </Animated.View>

      {/* Frozen title — text ONLY, nothing else animates in with it: no
          scrim, no second copy of the cover image (an earlier gradient
          scrim here read as a snippet of the photo sliding in over the big
          title). Readability over bright images comes from the text shadow
          on `frozenTitle` instead. ALWAYS mounted, fully driven by barAnim
          (opacity 0 at rest) — a view mounted mid-flight of a
          useNativeDriver animation doesn't attach to it and just pops in at
          the end value ("no entrance animation" bug). */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', top: headerBaseTop, left: 72, right: 72, height: 44, zIndex: 8, justifyContent: 'center',
          opacity: barAnim,
          // Plain slide-down + fade. Deliberately NOT the 3D flip
          // (perspective + rotateX) — a 3D-rotated layer's projected plane
          // sweeps far outside its own bounds mid-animation and iOS stops
          // honoring sibling zIndex on such layers, which made the back
          // button vanish for a beat every time this came in.
          // Second translateY entry composes additively with the first —
          // this is the half↔full header shift (see headerExtraTranslateY),
          // riding along on the same transform array since `top` can't
          // safely carry it here (barAnim above is native-driven).
          transform: [
            { translateY: barAnim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) },
            { translateY: headerExtraTranslateY },
          ],
        }}
      >
        {/* Abbreviation is decided up front from a character-width estimate,
            not measured: both onTextLayout probes tried here (visible
            one-liner, then a hidden unclamped copy) failed to report
            truncation reliably on device. Heavy 19pt glyphs average ~9.5pt,
            and the bar has SW - 144 to work with; erring slightly early
            just shows "Nat'l" a touch sooner, which is harmless. */}
        {/* The hero's name is the heading VoiceOver reads; this is its copy. */}
        <Text style={styles.frozenTitle} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {park.name.length > Math.floor((SW - 144) / 9.5)
            ? park.name.replace(/National/g, "Nat'l")
            : park.name}
        </Text>
      </Animated.View>

      {/* Edge-swipe-to-dismiss hot zone — see edgeSwipeBack above. Sibling
          of the back button below, not a child of it; both are fixed
          overlays positioned relative to this same outer screen. */}
      <View
        {...edgeSwipeBack.panHandlers}
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, zIndex: 9 }}
      />

      {/* Top-left button — fixed overlay, always visible, three roles: in
          the sheet, not yet full, it's an explicit tap-to-expand shortcut
          (chevron, rotated up), since dragging to full isn't the only way
          in now that we own the gesture code — cheap to offer once it's
          just a local snapSheetTo(0) rather than a navigation. Once full,
          it swaps to a genuinely different glyph (X, not a rotated
          chevron) and dismisses outright via dismissSheet — full screen
          has no visible map gap left to tap, so this is its only
          non-drag close affordance. On the plain pushed page it's the
          normal back-arrow, unrotated. */}
      {/* Outer node owns the absolute position + the half↔full transform
          offset; GrowTouchable moves to `relative` (matching the same
          override used everywhere else this style is reused below) since
          it can't safely take `top` itself — see headerExtraTranslateY. */}
      <Animated.View
        style={{
          position: 'absolute', left: 16, top: headerBaseTop, zIndex: 10,
          flexDirection: 'row', gap: 8,
          transform: [{ translateY: headerExtraTranslateY }],
        }}
      >
        <GlassButton
          style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
          onPress={() => inSheet
            ? (sheetFull ? dismissSheet() : snapSheetTo(0))
            : onDismiss?.()}
          accessibilityLabel={inSheet ? (sheetFull ? 'Close' : 'Expand') : 'Back'}
          hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)">
          {/* chevron-back (rotated up) for pushed-page-back and half-expand;
              a genuinely different glyph (close/X) once full — a rotated
              chevron reads as "collapse," not "dismiss," and full has no
              other role to disambiguate it from. Not
              'chevron-down'/'chevron-up': their stroke weight/metrics don't
              quite match 'chevron-back' in Ionicons and read as visibly
              off-center inside the round button. */}
          {inSheet && sheetFull ? (
            <Ionicons name="close" size={22} color={backInk} />
          ) : (
            <Ionicons
              name="chevron-back"
              size={22}
              color={backInk}
              style={!inSheet ? undefined : { transform: [{ rotate: '90deg' }] }}
            />
          )}
        </GlassButton>
      </Animated.View>

      {/* Expanded actions — full-size buttons shown over the cover photo.
          At the breakpoint they slide right into the "..." button's spot
          while fading, instead of blinking out. Always mounted (barAnim-
          driven) for the same native-driver mid-flight-mount reason as the
          titles; pointerEvents flips so the hidden set never eats taps. */}
      <Animated.View
        pointerEvents={titleCollapsed ? 'none' : 'auto'}
        style={{
          position: 'absolute', top: headerBaseTop, right: 16, zIndex: 10,
          flexDirection: 'row', gap: 8,
          transform: [{ translateY: headerExtraTranslateY }],
        }}
      >
        {(() => {
          // Row is [first, second, share], 44px buttons + 8px gaps (52px per
          // slot). On collapse the two left buttons travel right into the
          // share button's slot (+104 / +52), fading out as they arrive; the
          // share button stays put and crossfades into the "..." rendered on
          // top of the same spot. Reads as all three merging into one.
          const travel = (dist: number) => ({
            opacity: actionsAnim.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' as const }),
            transform: [{ translateX: actionsAnim.interpolate({ inputRange: [0, 1], outputRange: [0, dist] }) }],
          });
          // logVisitBtn lands in slot1 when visited, slot2 otherwise, so it
          // takes its slot's ink as a param.
          const logVisitBtn = (ink: string) => (
            <GlassButton
              style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
              onPress={() => pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never)}
              accessibilityLabel={parkStatus === 'visited' ? 'Log another visit' : 'Log a visit'}
              hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)">
              {/* Green once you've logged a visit here: dark green over a light
                  photo, mint over a dark one. */}
              <Ionicons
                name="checkmark-outline"
                size={25}
                color={parkStatus === 'visited' ? (ink === '#FFFBF1' ? '#7CD99B' : '#2F7A4A') : ink}
              />
            </GlassButton>
          );
          const secondBtn = parkStatus === 'visited' ? (
            <GlassButton
              style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
              onPress={handleEditVisitPress}
              accessibilityLabel="Edit visit"
              hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)">
              <Ionicons name="pencil-outline" size={19} color={slot2Ink} />
            </GlassButton>
          ) : logVisitBtn(slot2Ink);
          const firstBtn = parkStatus === 'visited' ? logVisitBtn(slot1Ink) : (
            <GlassButton
              style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
              onPress={toggleBucketList}
              disabled={bucketBusy}
              accessibilityLabel="Bucket list"
              accessibilityState={{ selected: onBucket, disabled: bucketBusy, busy: bucketBusy }}
              hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)">
              {bucketBusy ? (
                <ActivityIndicator size="small" color={slot1Ink} />
              ) : (
                <Ionicons name={onBucket ? 'bookmark' : 'bookmark-outline'} size={22} color={onBucket ? C.bucket : slot1Ink} />
              )}
            </GlassButton>
          );
          return (
            <>
              <Animated.View style={travel(104)}>{firstBtn}</Animated.View>
              <Animated.View style={travel(52)}>{secondBtn}</Animated.View>
              <Animated.View style={{ opacity: actionsAnim.interpolate({ inputRange: [0.55, 0.9], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
                <GlassButton
                  style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}
                  onPress={handleShare}
                  accessibilityLabel="Share"
                  hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)">
                  <Ionicons name="share-outline" size={22} color={slot3Ink} />
                </GlassButton>
              </Animated.View>
            </>
          );
        })()}
      </Animated.View>

      {/* Actions menu — the "..." the row above merges into. Sits UNDER the
          share button (zIndex 9 vs the row's 10) at the same spot, mounted
          only while collapsed: the share button's own late fade-out reveals
          it, which reads as the same crossfade as before. Deliberately NOT
          opacity-animated itself — a Liquid Glass view that mounts (or
          lives) inside an alpha-0 ancestor renders no glass material at all
          on device (UIKit disables the effect under alpha < 1), which is
          why this button had no circle while the back button did. */}
      {titleCollapsed && (
      <Animated.View
        style={{
          position: 'absolute', top: headerBaseTop, right: 16, zIndex: 9,
          transform: [{ translateY: headerExtraTranslateY }],
        }}
      >
        {/* Glass circle lives on this plain wrapper, not inside MenuView's
            child — MenuView wraps its trigger in its own native container
            for the context-menu interaction, which doesn't reliably respect
            the child's own overflow:hidden/borderRadius clipping, so the
            glass fill wasn't rendering as a circle. A sibling wrapper with
            the clipping is guaranteed to clip regardless of what MenuView
            does internally. */}
        <View style={[styles.backBtn, { position: 'relative', left: undefined, top: undefined }]}>
          <GlassIconBg onMedia fallbackColor="rgba(0,0,0,0.35)" />
          <MenuView
            onOpenMenu={() => setShowHeaderMenu(true)}
            onCloseMenu={() => setShowHeaderMenu(false)}
            onPressAction={({ nativeEvent }) => {
              switch (nativeEvent.event) {
                case 'log-visit':
                  pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never);
                  break;
                case 'edit-visit':
                  handleEditVisitPress();
                  break;
                case 'bucket':
                  toggleBucketList();
                  break;
                case 'share':
                  handleShare();
                  break;
              }
            }}
            actions={[
              // Explicit imageColor on every action: the menu lib's new-arch
              // bridge always forwards imageColor (0 when unset) and the
              // native side tints with it — color 0 is transparent, which
              // made these SF Symbols render invisible.
              { id: 'log-visit', title: parkStatus === 'visited' ? 'Log another visit' : 'Log a visit', image: 'checkmark.circle', imageColor: menuInk },
              ...(parkStatus === 'visited' ? [{ id: 'edit-visit', title: 'Edit visit', image: 'pencil', imageColor: menuInk }] : []),
              ...(parkStatus !== 'visited' ? [{
                id: 'bucket',
                title: onBucket ? 'Remove from bucket list' : 'Add to bucket list',
                image: onBucket ? 'bookmark.fill' : 'bookmark',
                imageColor: menuInk,
              }] : []),
              { id: 'share', title: 'Share', image: 'square.and.arrow.up', imageColor: menuInk },
            ]}
          >
            {/* Open-menu dim lives on the trigger, not the glass wrapper —
                alpha < 1 on a GlassView ancestor disables the material. */}
            <TouchableOpacity hitSlop={8} disabled={bucketBusy} accessibilityRole="button" accessibilityLabel="More" accessibilityHint="Log, share, and bucket list" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: showHeaderMenu ? 0.6 : 1 }}>
              {bucketBusy ? (
                <ActivityIndicator size="small" color={slot3Ink} />
              ) : (
                <Ionicons name="ellipsis-horizontal" size={22} color={slot3Ink} />
              )}
            </TouchableOpacity>
          </MenuView>
        </View>
      </Animated.View>
      )}

      {/* Pinned action bar — AllTrails-style: on the pushed page the tab bar
          hides (root-stack screen, see FloatingTabBar) and these Liquid
          Glass pills own the bottom edge, floating over the scrolling
          content. inSheet, the floating tab bar is still there underneath
          (this renders inline inside the map tab, not on a separate
          screen) — tabBarSpace clears it instead of just the safe-area
          inset, or these buttons would sit low enough to fight it. */}
      {/* v2.1 redesign: on the pushed page the bar sits 34pt above the bottom
          edge (20pt on iPhones without a home indicator), with 20pt side
          margins. Apple's tab bar can't be hidden in the map's sheet, so
          there it still clears it. */}
      <View
        // iPad's side column has no tab bar below it, so the bar sits at the
        // bottom as on the pushed page.
        style={[styles.actionOverlay, { paddingBottom: sidePanel ? 20 : inSheet ? tabBarSpace : (insets.bottom > 0 ? 34 : 20) }]}
        onLayout={(e) => setBottomOverlayHeight(e.nativeEvent.layout.height)}
      >
        {/* Readability fade behind the glass pills — bg-toned alpha ramp
            (same recipe as log-visit's footer fade; a literal black ramp
            reads smoky over the light theme). Literal stops per scheme:
            LinearGradient can't take DynamicColorIOS. A mid stop front-loads
            the opacity so the ramp is already dark by the button row instead
            of only opaque in the safe-area strip below it. */}
        <LinearGradient
          colors={isDark
            ? ['rgba(23,21,17,0)', 'rgba(23,21,17,0.97)']
            : ['rgba(242,235,219,0)', 'rgba(242,235,219,0.97)']}
          locations={[0, 0.62]}
          style={styles.actionFade}
          pointerEvents="none"
        />
        {/* v2.1 redesign: one pill and one 52pt circle, like the design.
            Visited parks get Edit last visit in the circle instead of the
            bookmark (a visited park can't go on the bucket list). This also
            retires the two half-width pills, which Liquid Glass on iOS 26
            wouldn't split evenly. */}
        <View style={styles.actionRow}>
          {parkStatus === 'visited' ? (
            <>
              <GlassButton
                style={styles.actionBtn}
                onPress={() => pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never)}
                onLayout={(e) => setActionBtnHeight(e.nativeEvent.layout.height)} radius={999} tintColor={C.primary} fallbackColor={C.primary}>
                <Ionicons name="checkmark" size={21} color="#FFFBF1" />
                <Text style={styles.actionBtnText}>Log another visit</Text>
              </GlassButton>
              <GlassButton
                style={styles.bucketCircle}
                onPress={() => { if (lastVisit) pushFromSheet(`/profile/journal/${lastVisit.id}` as never); }}
                hitSlop={4}
                accessibilityLabel="Edit last visit" radius={999}>
                <Ionicons name="pencil" size={20} color={C.primary} />
              </GlassButton>
            </>
          ) : (
            <>
              <GlassButton
                style={styles.actionBtn}
                onPress={() => pushFromSheet({ pathname: '/(modals)/log-visit', params: logVisitParams(park) } as never)}
                onLayout={(e) => setActionBtnHeight(e.nativeEvent.layout.height)} radius={999} tintColor={C.primary} fallbackColor={C.primary}>
                <Ionicons name="checkmark" size={21} color="#FFFBF1" />
                <Text style={styles.actionBtnText}>Log a visit</Text>
              </GlassButton>
              {/* Bucket toggle — icon-only glass circle, the AllTrails
                  "heart" slot. */}
              <GlassButton
                style={styles.bucketCircle}
                onPress={toggleBucketList}
                disabled={bucketBusy}
                accessibilityLabel="Bucket list"
                accessibilityState={{ selected: onBucket, disabled: bucketBusy, busy: bucketBusy }}
                hitSlop={4} radius={999} tintColor={onBucket ? colorStr(C.bucket) : undefined} fallbackColor={onBucket ? colorStr(C.bucket) : undefined}>
                {bucketBusy ? (
                  <ActivityIndicator size="small" color={onBucket ? C.onPrimary : C.bucket} />
                ) : (
                  <Ionicons
                    name={onBucket ? 'bookmark' : 'bookmark-outline'}
                    size={22}
                    color={onBucket ? C.onPrimary : C.bucket}
                  />
                )}
              </GlassButton>
            </>
          )}
        </View>
      </View>
      </Animated.View>
      </Animated.View>
    </View>
  );
}

// ── Stat cell ─────────────────────────────────────────────────────────────────

// Two to a row, each half the width.
/** value null: still loading, a short bar where the value goes. */
function StatCell({ label, value, valueColor, onPress }: {
  label: string; value: string | null; valueColor?: ColorValue; onPress?: () => void;
}) {
  const body = (
    <>
      <Text style={styles.statLabel}>{label}</Text>
      {value === null ? (
        // An invisible line of value text holds the exact height the value
        // will take, at any text size, so the card doesn't resize when it
        // arrives (Dan, Dec 19). The bar sits centered over it.
        <View style={styles.statValueLoadingWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.statValue, { opacity: 0 }]}>0</Text>
          <View style={styles.statValueLoading} />
        </View>
      ) : <Text style={[styles.statValue, valueColor ? { color: valueColor } : null]}>{value}</Text>}
    </>
  );
  if (onPress) {
    return (
      <TouchableOpacity style={styles.statCell} onPress={onPress} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`${label}, ${value ?? 'loading'}`}>
        {body}
      </TouchableOpacity>
    );
  }
  return <View style={styles.statCell} accessible accessibilityLabel={`${label}, ${value ?? 'loading'}`}>{body}</View>;
}

// ── Friends who've visited (mutuals) ─────────────────────────────────────────

const firstName = (p: { display_name: string | null; username: string | null }) =>
  (p.display_name ?? p.username ?? '').trim().split(/\s+/)[0];

/**
 * "Maya & Jon and 3 others have visited". Only friends are named; anyone
 * else counts as one of the others. With no friends: "4 ParkQuest members
 * have visited".
 */
function visitedLine(
  friends: { display_name: string | null; username: string | null }[],
  total: number,
): string {
  const named = friends.slice(0, 2).map(firstName).filter(Boolean);
  if (!named.length) return `${total} ParkQuest ${total === 1 ? 'member has' : 'members have'} visited`;
  const rest = total - named.length;
  const names = named.join(' & ');
  if (rest <= 0) return `${names} ${named.length === 1 ? 'has' : 'have'} visited`;
  return `${names} and ${rest} ${rest === 1 ? 'other' : 'others'} have visited`;
}

// v2.1 redesign: up to 3 overlapping faces (friends first), then a "+N" circle
// on top for everyone else. The server already leaves out private profiles,
// visits the viewer can't see and blocked users, so +N never counts them.
function FriendsVisitedRow({ friends, others, onPress }: {
  friends: ParkVisitorsSummary['friends'];
  others: ParkVisitorsSummary['friends'];
  onPress: () => void;
}) {
  const people = [...friends, ...others];
  const faces = people.slice(0, 3);
  const more = people.length - faces.length;
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.mutualsRow} activeOpacity={0.7} onPress={onPress}>
      <View style={styles.mutualsAvatars}>
        {faces.map((f, i) => (
          <Avatar
            key={f.clerk_user_id}
            url={f.avatar_url}
            name={f.display_name ?? f.username}
            size={26}
            style={{ ...styles.mutualsAvatar, marginLeft: i === 0 ? 0 : -7, zIndex: i + 1 }}
          />
        ))}
        {more > 0 && (
          <View style={[styles.mutualsAvatar, styles.mutualsMore, { marginLeft: faces.length ? -7 : 0, zIndex: faces.length + 1 }]}>
            <Text style={styles.mutualsMoreText} numberOfLines={1} adjustsFontSizeToFit>+{more}</Text>
          </View>
        )}
      </View>
      <Text style={styles.mutualsText} numberOfLines={3}>{visitedLine(friends, people.length)}</Text>
    </TouchableOpacity>
  );
}

// FriendsVisitedRow's shape while it loads: a face and a line, the same
// height as the real row (the hidden line of text sizes it at any text size).
function FriendsVisitedPlaceholder() {
  return (
    <View style={styles.mutualsRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.mutualsSkelFace} />
      <View style={styles.mutualsSkelTextWrap}>
        <Text style={[styles.mutualsText, { opacity: 0 }]} numberOfLines={1}>0</Text>
        <View style={styles.mutualsSkelLine} />
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  loadingWrap: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Hero
  hero: {
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  backBtn: {
    position: 'absolute',
    left: 16,
    // 44pt circle with ~24pt icons — the app-wide round icon button recipe
    // (AllTrails' header buttons; ~0.55 icon-to-circle fill ratio).
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroContent: {
    padding: 20,
    paddingBottom: 22,
  },
  // 34 tall (the cue's size) with the dashes centered, pulled up 3 and
  // back 15, so the dashes sit 12 under the name and 22 over the bottom,
  // as they did alone. That leaves the cue 7 over the photo's bottom edge;
  // it reaches 13 past the padding so it's 7 from the right edge too
  // (Dan, Dec 24).
  heroFoot: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    height: 34, marginTop: -3, marginBottom: -15, marginRight: -13,
  },
  heroExpand: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderWidth: 0.5, borderColor: 'rgba(255,251,241,0.35)',
    alignItems: 'center', justifyContent: 'center',
  },
  // Sentence case, as designed ("Utah"), not tracked capitals.
  heroDesignation: {
    fontSize: 15,
    fontWeight: '700',
    color: 'rgba(255,251,241,0.85)',
    marginBottom: 2,
  },
  heroDashes: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroDash: { width: 8, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,251,241,0.45)' },
  heroDashOn: { width: 22, backgroundColor: '#FFFBF1' },
  heroName: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFBF1',
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  frozenTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFBF1',
    letterSpacing: -0.3,
    lineHeight: 24,
    // Stands in for the scrim this bar used to have — keeps white text
    // readable over bright imagery without darkening the photo itself.
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },

  // Photo strip
  photoStrip: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    flexDirection: 'row',
  },
  // The live strip's box: the same outer size as photoStripItem (the
  // skeleton), with room inside for the hero photo's ring.
  stripRing: {
    width: STRIP_ITEM_W,
    height: 72,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  stripRingOn: { borderColor: C.ink },
  stripPhoto: {
    flex: 1,
    borderRadius: 9,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
  },
  stripPhotoOff: { opacity: 0.5 },
  photoStripItem: {
    width: STRIP_ITEM_W,
    height: 72,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
  },

  // Stats (+ friends who've visited, sharing this same card — see the
  // render site's comment)
  statsCard: {
    marginHorizontal: 16,
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
    // marginTop is NOT set here — it's conditional (0 or 12) at the render
    // site, based on whether the photo strip is present. See the comment
    // there for why.
    marginBottom: 12,
  },
  // Thin internal separator between the stat cells and the mutuals row —
  // edge-to-edge (no horizontal inset) since it's already inside
  // statsCard's own padding-free bounds, unlike the page-level `divider`.
  statsCardDivider: {
    height: 0.5,
    backgroundColor: C.hairline,
  },
  statsRow: {
    flexDirection: 'row',
  },
  statsRowDivider: {
    height: 0.5,
    backgroundColor: C.hairline,
    marginHorizontal: 14,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    // statsRow doesn't set alignItems, so its default 'stretch' makes every
    // cell match the row's tallest — usually State, which wraps to 2-3
    // lines for multi-state parks. Without this, the shorter cells (Status,
    // Visits) pack to the top of that shared height instead of sitting in
    // the middle of it, reading as misaligned.
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMute,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
    textAlign: 'center',
  },
  // Sized by the hidden line of statValue text inside it (see StatCell).
  statValueLoadingWrap: {
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValueLoading: {
    position: 'absolute',
    width: 28,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.hairline,
  },
  statDivider: {
    width: 0.5,
    backgroundColor: C.hairline,
    marginVertical: 10,
  },

  // Friends who've visited (mutuals) — plain content now, no card of its
  // own; it lives inside statsCard, below statsCardDivider.
  mutualsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  mutualsAvatars: {
    flexDirection: 'row',
  },
  mutualsAvatar: {
    borderWidth: 2,
    borderColor: C.surface,
  },
  mutualsMore: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surfaceAlt,
    paddingHorizontal: 2,
  },
  mutualsMoreText: {
    fontSize: 10,
    fontWeight: '700',
    color: C.inkSoft,
  },
  mutualsText: {
    flex: 1,
    fontSize: 13,
    color: C.inkSoft,
  },
  mutualsSkelFace: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.hairline,
  },
  mutualsSkelTextWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  mutualsSkelLine: {
    position: 'absolute',
    left: 0,
    width: 170,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.hairline,
  },

  // Actions
  // Transparent — the glass pills float directly over the scrolling
  // content, no bar surface behind them (AllTrails-style).
  actionOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
  },
  // The design's fade into the background: from 32pt above the bar to the
  // bottom edge, 130pt in all on the pushed page (taller in the map's sheet,
  // where the bar also clears the tab bar).
  actionFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -32,
    bottom: 0,
  },
  readingColumn: { width: '100%', maxWidth: READING_W, alignSelf: 'center' },
  heroTouch: { position: 'absolute', top: 0, left: 0, right: 0 },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    // The reading column's width on iPad; the full width (less 20pt a side) on phones.
    width: '100%',
    maxWidth: READING_W,
    alignSelf: 'center',
    paddingHorizontal: 20,
    // No bottom margin — the overlay's tabBarSpace padding already leaves
    // a 12pt gap above the floating pill; this was doubling it.
  },
  // Pill buttons — full stadium radius, 52pt tall, real Liquid Glass fills
  // (GlassIconBg with borderRadius 999).
  actionBtn: {
    // flexBasis: 0 + minWidth: 0, not just flex: 1 — RN's flex:1 alone
    // grows from each child's own CONTENT size rather than a shared zero
    // baseline, so two flex:1 siblings with different label lengths ("Log
    // another visit" vs "Edit last visit") settle at visibly different
    // widths instead of splitting the row evenly. flexBasis: 0 makes both
    // start from nothing and grow purely proportionally; minWidth: 0 backs
    // that up — a flex child's default minimum size is its content's own
    // intrinsic width, which can silently win over flexBasis for text this
    // long and reintroduce the same unevenness.
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52, paddingVertical: 6,
    borderRadius: 26,
    overflow: 'hidden',
  },
  actionBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: C.onPrimary,
  },
  actionBtnOutlineText: {
    fontSize: 15,
    fontWeight: '700',
  },
  // In-content outline button (visits section's "Log another visit") — not
  // part of the pinned glass bar.
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'transparent',
    borderRadius: 12,
    overflow: 'hidden',
    paddingVertical: 11,
    borderWidth: 1.5,
  },
  bucketCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  divider: {
    height: 0.5,
    backgroundColor: C.hairline,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 0,
  },

  // Section
  // Each section is its own card (v2.1 redesign, Dan, Dec 4), collapsing in
  // place. Clipped to its corners, so the weather strip ends at the card's
  // edge.
  section: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 18,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
    overflow: 'hidden',
  },
  // iPad 2-column posts grid — see renderJournalYou/renderJournalCommunity.
  // Half-width cells padded by 8 in a row pulled out by 8, so the gap
  // between the columns is 16, the same as the page's side padding.
  postsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  postsGridItem: {
    width: '50%',
    paddingHorizontal: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: C.ink,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  bodyText: {
    fontSize: 13.5,
    color: C.inkSoft,
    lineHeight: 20,
  },

  // Chip grid
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 100,
    backgroundColor: C.surface,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  chipMuted: {
    backgroundColor: C.surfaceAlt,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkSoft,
  },
  chipTextMuted: {
    color: C.inkMute,
    fontWeight: '500',
  },
  chipExpand: {
    backgroundColor: 'transparent',
  },
  chipExpandText: {
    fontSize: 13,
    fontWeight: '600',
  },

  // Hours
  hoursCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: C.hairline,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  hoursName: {
    fontSize: 13,
    fontWeight: '700',
    color: C.inkMute,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  hoursRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  hoursDay: {
    fontSize: 13,
    fontWeight: '500',
    color: C.inkSoft,
  },
  hoursVal: {
    fontSize: 13,
    color: C.inkMute,
    fontWeight: '400',
  },

  // Fees
  feeRow: {
    backgroundColor: C.surface,
    borderRadius: 10,
    padding: 12,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  feeName: {
    fontSize: 13,
    fontWeight: '700',
    color: C.ink,
  },
  feeCost: {
    fontSize: 13,
    fontWeight: '700',
  },
  feeDesc: {
    fontSize: 13,
    color: C.inkMute,
    lineHeight: 17,
    marginTop: 4,
  },

  // Links / contact
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  linkBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactText: {
    fontSize: 13,
    color: C.ink,
    flex: 1,
  },

  // Weather
  // v2.1 redesign forecast cards: day, emoji, the high in bold, the low, the
  // condition. Fixed width so the strip can snap card by card; the longest
  // day label ("Wednesday") still fits on one line.
  weatherCard: {
    width: WEATHER_CARD_W,
    backgroundColor: C.surfaceAlt,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: C.hairline,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
  },
  weatherDay: {
    fontSize: 13,
    fontWeight: '700',
    color: C.inkSoft,
    textAlign: 'center',
  },
  weatherEmoji: {
    fontSize: 30,
    lineHeight: 38,
  },
  weatherTemp: {
    fontSize: 19,
    fontWeight: '800',
    color: C.ink,
  },
  weatherLow: {
    fontSize: 12,
    color: C.inkMute,
  },
  weatherDesc: {
    fontSize: 12,
    lineHeight: 15,
    color: C.inkMute,
    textAlign: 'center',
  },

  // Journal
  journalEmpty: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 28,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  journalEmptyBtn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 13,
  },
  // Info / Community page switcher outer margin — the track/indicator
  // styling itself lives in the shared GlassScrubTabs component.
  // The same gap below as above, between the divider and the switcher
  // (Dan, Dec 5).
  // Open / Closed beside a collapsed section's arrow: small and quiet.
  sectionTag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, marginRight: 10 },
  sectionTagText: { fontSize: 12.5, fontWeight: '700' },
  pageTabWrap: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 14,
  },
  // You / Everyone segmented control, inside the Community page tab —
  // standard iOS look, light track + a bordered "surface" pill for
  // whichever side is active.
  // Content width, like the design (not full width).
  journalTabRow: {
    width: 230,
    marginBottom: 14,
  },
  visitCard: {
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: C.hairline,
    padding: 14,
  },
  visitDate: {
    fontSize: 13,
    fontWeight: '600',
    color: C.inkMute,
    letterSpacing: 0.2,
  },
  visitTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: C.ink,
    marginBottom: 4,
  },
  visitNotes: {
    fontSize: 13,
    color: C.inkSoft,
    lineHeight: 19,
  },
  visitPhoto: {
    width: 90,
    height: 70,
    borderRadius: 8,
  },

  // Attribution
  // The NPS/NWS disclaimer: exact copy, set off by a divider above it.
  attribution: {
    marginHorizontal: 16,
    marginTop: 6,
    paddingTop: 18,
    paddingBottom: 20,
    paddingHorizontal: 6,
    borderTopWidth: 0.5,
    borderTopColor: C.hairline,
  },
  attributionText: {
    fontSize: 13,
    color: C.inkMute,
    lineHeight: 18,
    textAlign: 'center',
  },
  attributionLink: {
    textDecorationLine: 'underline',
  },

  // Location mini-map
  miniMapContainer: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: C.hairline,
    height: 200,
  },
  miniMap: {
    flex: 1,
  },
  viewOnMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 11,
    backgroundColor: C.surface,
    borderRadius: 10,
    borderWidth: 0.5,
    borderColor: C.hairline,
  },
  viewOnMapBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
