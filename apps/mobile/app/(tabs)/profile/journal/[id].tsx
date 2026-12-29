import { DISTANCE_UNIT_WORD, fmtDistanceNumber, type DatePrecision } from '@parkquest/types';
import { useDistanceUnit } from '@/lib/distance';
import {
  Alert, Pressable, ScrollView, StyleSheet, TouchableOpacity, View,
  useColorScheme, useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { LinearGradient } from 'expo-linear-gradient';
import { openImageLightbox } from '@/lib/imageLightbox';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LoadFailed } from '@/components/LoadFailed';
import { Stack, useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { useTabBarSpace, useTopInset } from '@/lib/tabBar';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C, useColors, useThemedStyles, type Colors } from '@/lib/palette';
import { dayCount, fmtDate, fmtRange } from '@/lib/dates';
import { parkColor } from '@/lib/parkColors';
import { npsImage } from '@/lib/npsImage';
import { usePhotoInk } from '@/lib/photoInk';
import { loadPassportCache } from '@/lib/passportCache';
import { HikeStatsCard } from '@/components/HikeStatsCard';
import { Avatar } from '@/components/Avatar';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import type { CompanionUser } from '@/components/CompanionSearch';
import { VisitChips, VisitMeters, STAR } from '@/components/VisitStats';

const DANGER = '#C0392B';
const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

const VIS_LABELS: Record<string, string> = { private: 'Only you', friends: 'Friends', public: 'Public' };
const RETURN_ANSWERS: Record<string, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No' };

// ── Types ─────────────────────────────────────────────────────────────────────

interface JournalEntry {
  id: number;
  park_code: string;
  park_name: string | null;
  states: string | null;
  visited_date: string | null;
  end_date: string | null;
  visited_date_precision?: DatePrecision;
  is_bucket_list: boolean;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  weather_conditions: string[] | null;
  activities: string[] | null;
  companions: string[] | null;
  would_return: string | null;
  highlight: string | null;
  title: string | null;
  notes: string | null;
  photos: string[] | null;
  cover_photo: string | null;
  park_image_url?: string | null;
  visibility: string | null;
  created_at: string | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  elevation_gain_meters: number | null;
  route_polyline: string | null;
  external_source: string | null;
}

// The entry's own post, when it has one: its caption and how it's doing.
interface EntryPost {
  id: number;
  caption: string | null;
  like_count: number;
  comment_count: number;
  visibility: string;
}

// The park page's hero height (v2.1 redesign): 380 on phones, 30% of the
// screen's height (260 to 380) on iPad, so more of the entry shows at first.
const HERO_PHONE = 380;
const heroHeightFor = (winW: number, winH: number) =>
  winW < 600 ? HERO_PHONE : Math.round(Math.min(Math.max(winH * 0.3, 260), 380));
// The body's column on iPad, like a reading width.
const BODY_MAX = 680;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── Hero ──────────────────────────────────────────────────────────────────────

// The entry's photos, full width and swipeable, with the park page's photo
// dashes, and the park and title over the bottom (v2.1 redesign; Dan, Dec 5).
// Like the park page, the photo changes on its own every 5 seconds, and the
// strip under it shows every photo with the current one ringed: a tap on
// another shows it up top, a tap on the ringed one opens the photo viewer.
// No photos shows the park's own photo, as the journal list's card does,
// or the park's color when there's none.
const HERO_CYCLE_MS = 5000;
const THUMB_W = 110;
const THUMB_GAP = 8;

function JournalHero({ photos, cover, parkPhoto, color, park, title, height, width, onPark, onPhoto }: {
  photos: string[]; cover: string | null; parkPhoto: string | null; color: string; park: string; title: string;
  height: number; width: number; onPark: () => void;
  /** The photo showing now, for the buttons over it. */
  onPhoto: (url: string | null) => void;
}) {
  const s = useThemedStyles(makeStyles);
  const start = Math.max(0, cover ? photos.indexOf(cover) : 0);
  const [idx, setIdx] = useState(start);
  const idxRef = useRef(start);
  idxRef.current = idx;
  const heroRef = useRef<ScrollView>(null);
  const stripRef = useRef<ScrollView>(null);
  const [stripW, setStripW] = useState(0);
  // Bumped on every swipe or strip tap, so the timer restarts and never
  // moves the photo right after you picked one.
  const [epoch, setEpoch] = useState(0);
  const n = photos.length;
  const shown = photos[idx] ?? parkPhoto;
  useEffect(() => { onPhoto(shown); }, [shown, onPhoto]);
  const open = (i: number) => openImageLightbox({ images: photos.map(url => ({ url })), initialIndex: i, onClose: () => {} });

  // Swiping past either end carries on around (Dan, Dec 27). A copy of the
  // last photo sits before the first, and of the first after the last;
  // landing on a copy jumps, unseen, to the real one. So photo i is page i + 1.
  const wraps = n > 1;
  const lead = wraps ? 1 : 0;
  const pages = wraps ? [photos[n - 1], ...photos, photos[0]] : photos;

  const show = useCallback((i: number) => {
    heroRef.current?.scrollTo({ x: (i + lead) * width, y: 0, animated: true });
    setIdx((i + n) % n);
  }, [width, lead, n]);

  // iOS calls this after a swipe and after show()'s own scroll.
  const onSettle = (x: number) => {
    if (!wraps) return;
    const page = Math.round(x / width);
    const i = (page - 1 + n) % n;
    if (page !== i + 1) heroRef.current?.scrollTo({ x: (i + 1) * width, y: 0, animated: false });
    setIdx(i);
  };

  useEffect(() => {
    if (n < 2) return;
    const tid = setInterval(() => show(idxRef.current + 1), HERO_CYCLE_MS);
    return () => clearInterval(tid);
  }, [n, show, epoch]);

  // Keep the shown photo in view in the strip, centered where it can be.
  useEffect(() => {
    if (!stripW || n < 2) return;
    const contentW = 16 * 2 + n * THUMB_W + (n - 1) * THUMB_GAP;
    const center = 16 + idx * (THUMB_W + THUMB_GAP) + THUMB_W / 2;
    stripRef.current?.scrollTo({ x: Math.max(0, Math.min(center - stripW / 2, contentW - stripW)), animated: true });
  }, [idx, stripW, n]);

  return (
    <View>
      <View style={{ height, backgroundColor: color }}>
        {n === 0 && parkPhoto && (
          <Image
            source={{ uri: parkPhoto }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            accessible={false}
          />
        )}
        {n > 0 && (
          <ScrollView
            ref={heroRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (start + lead) * width, y: 0 }}
            onScrollBeginDrag={() => setEpoch(e => e + 1)}
            onMomentumScrollEnd={e => onSettle(e.nativeEvent.contentOffset.x)}
          >
            {pages.map((uri, page) => {
              const i = (page - lead + n) % n;
              const copy = page !== i + lead;
              return (
              <Pressable
                key={page}
                onPress={() => open(i)}
                accessible={!copy}
                accessibilityElementsHidden={copy}
                importantForAccessibility={copy ? 'no-hide-descendants' : 'auto'}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Photo ${i + 1} of ${n}`}
              >
                <Image source={{ uri }} style={{ width, height }} contentFit="cover" cachePolicy="memory-disk" />
              </Pressable>
              );
            })}
          </ScrollView>
        )}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.72)']}
          locations={[0, 0.45, 1]}
          style={s.heroFade}
          pointerEvents="none"
        />
        <View style={s.heroText} pointerEvents="box-none">
          <TouchableOpacity onPress={onPark} activeOpacity={0.7} style={{ alignSelf: 'flex-start' }} accessibilityRole="link">
            <Text style={s.heroPark}>{park} ›</Text>
          </TouchableOpacity>
          <Text style={s.heroTitle} numberOfLines={3}>{title}</Text>
          {n > 1 && (
            <View style={s.heroDashes} pointerEvents="none">
              {photos.slice(0, 9).map((_, i) => <View key={i} style={[s.heroDash, i === Math.min(idx, 8) && s.heroDashOn]} />)}
            </View>
          )}
        </View>
      </View>

      {n > 1 && (
        <ScrollView
          ref={stripRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.thumbStrip}
          onLayout={e => setStripW(e.nativeEvent.layout.width)}
        >
          {photos.map((uri, i) => {
            const on = i === idx;
            return (
              <TouchableOpacity
                key={i}
                onPress={() => { if (on) open(i); else { show(i); setEpoch(e => e + 1); } }}
                activeOpacity={0.85}
                style={[s.thumbRing, on && s.thumbRingOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Photo ${i + 1} of ${n}`}
              >
                <View style={[s.thumbPhoto, { backgroundColor: color }, !on && s.thumbPhotoOff]}>
                  <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

// ── Pieces ────────────────────────────────────────────────────────────────────

// A Strava-style strip: big numbers on one left edge, plain labels under.
function StatStrip({ items }: { items: { value: string; label: string; star?: boolean }[] }) {
  const s = useThemedStyles(makeStyles);
  if (items.length === 0) return null;
  return (
    <View style={s.strip}>
      {items.map(it => (
        <View key={it.label} style={s.stripCell}>
          <View style={s.stripValueRow}>
            {it.star && <Ionicons name="star" size={17} color={STAR} />}
            <Text style={s.stripValue} numberOfLines={1}>{it.value}</Text>
          </View>
          <Text style={s.stripLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

// One of the park page's section cards.
function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.section}>
      <View style={s.sectionHead}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>
        {aside ? <Text style={s.sectionAside}>{aside}</Text> : null}
      </View>
      {children}
    </View>
  );
}

// A labelled line inside a section: the label above, what was logged under.
function Fact({ label, children, first }: { label: string; children: React.ReactNode; first?: boolean }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={[s.fact, !first && s.factSep]}>
      <Text style={s.factLabel}>{label}</Text>
      {children}
    </View>
  );
}

// A tappable row: the park, the post.
function LinkRow({ children, onPress, label }: { children: React.ReactNode; onPress: () => void; label: string }) {
  const s = useThemedStyles(makeStyles);
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={s.linkRow} accessibilityRole="link" accessibilityLabel={label}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>{children}</View>
      <Ionicons name="chevron-forward" size={18} color={C.inkMute} />
    </TouchableOpacity>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function JournalEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getToken, userId } = useAuth();
  const tabBarSpace = useTabBarSpace();
  // Under the status bar.
  const topInset = useTopInset();
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const T = useColors();
  const distanceUnit = useDistanceUnit();
  const isDark = useColorScheme() === 'dark';
  const { width: winW, height: winH } = useWindowDimensions();
  const heroH = heroHeightFor(winW, winH) + topInset;
  const bodyPad = Math.max(0, (winW - BODY_MAX) / 2);

  // The buttons over the photo: dark icons on a bright part of it, light on a
  // dark one, each on its own (lib/photoInk).
  const [heroPhoto, setHeroPhoto] = useState<string | null>(null);
  const [backInk, editInk, logInk] = usePhotoInk(
    heroPhoto,
    { width: winW, height: heroH },
    [38, winW - 90, winW - 38].map(x => ({ x, y: topInset + 30 })),
  );

  const [entry,   setEntry]   = useState<JournalEntry | null>(null);
  // undefined until known; null when the entry has no post.
  const [post,    setPost]    = useState<EntryPost | null | undefined>(undefined);
  const [people,  setPeople]  = useState<CompanionUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [token,   setToken]   = useState('');
  // The server answered and this visit isn't there; otherwise a missing entry
  // just couldn't be loaded, for example with no signal.
  const [gone,    setGone]    = useState(false);

  // getToken is unstable across renders — dep arrays containing it loop forever
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // Set once the server has answered, so the saved visit can't replace it.
  const live = useRef(false);

  // The visit saved on the phone draws first, and stays if there's no signal
  // (lib/passportCache.ts).
  const load = useCallback(async () => {
    const saved = userId && !live.current
      ? (await loadPassportCache(userId))?.visits?.find((e: JournalEntry) => String(e.id) === String(id))
      : null;
    if (saved && !live.current) { setEntry(saved); setLoading(false); }
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      setToken(tok);
      const res = await fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } });
      if (!res.ok) return;
      const all: JournalEntry[] = await res.json();
      live.current = true;
      const found = all.find(e => String(e.id) === String(id));
      setGone(!found);
      if (!found) { setEntry(null); return; }
      setEntry(found);
      const headers = { Authorization: `Bearer ${tok}` };
      // Its post, if it's been shared as one: the caption, likes and comments.
      fetch(`${BASE}/api/visits/${found.id}`, { headers })
        .then(r => (r.ok ? r.json() : null))
        .then(async (v: { post_id?: number | null } | null) => {
          if (!v?.post_id) { setPost(v && v.post_id === null ? null : undefined); return; }
          const p = await fetch(`${BASE}/api/posts/${v.post_id}`, { headers }).then(r => (r.ok ? r.json() : null));
          setPost(p ? {
            id: v.post_id, caption: p.caption ?? null,
            like_count: Number(p.like_count ?? 0), comment_count: Number(p.comment_count ?? 0),
            visibility: p.visibility ?? found.visibility ?? 'private',
          } : undefined);
        })
        .catch(() => {});
      // Companions come back as bare clerk_user_ids.
      if (found.companions?.length) {
        fetch(`${BASE}/api/users?ids=${found.companions.join(',')}`, { headers })
          .then(r => (r.ok ? r.json() : []))
          .then((objs: CompanionUser[]) => setPeople(objs))
          .catch(() => {});
      } else {
        setPeople([]);
      }
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [id, userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  function editEntry() {
    if (!entry) return;
    router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(entry.id) } } as never);
  }

  function confirmDelete() {
    if (!entry) return;
    Alert.alert(
      'Delete visit',
      `Delete your ${entry.park_name ?? entry.park_code} visit? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            const res = await fetch(
              `${BASE}/api/visits?park_code=${encodeURIComponent(entry.park_code)}`,
              { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
            ).catch(() => null);
            if (res?.ok) router.back();
            else Alert.alert('Delete failed', 'Could not delete this visit.');
          },
        },
      ],
    );
  }

  const backButton = (
    <GlassButton
      style={[s.floatBtn, { top: topInset + 8, left: 16 }]}
      onPress={() => router.back()}
      hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Back">
      <Ionicons name="chevron-back" size={22} color={backInk} />
    </GlassButton>
  );

  if (loading) {
    // Shaped like the entry (no header, the hero at the top), so the photo
    // lands where its placeholder was (Dan, Dec 11).
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 10 }]}>{backButton}</View>
        <View style={{ height: heroH, backgroundColor: C.surfaceAlt }} />
        <View style={{ gap: 14, paddingTop: 22, paddingHorizontal: 20 + bodyPad }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={{ height: 20, backgroundColor: C.surfaceAlt, borderRadius: 6, width: `${70 + i * 8}%` as any }} />
          ))}
        </View>
      </SafeAreaView>
    );
  }

  if (!entry && !gone) {
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 10 }]}>{backButton}</View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <LoadFailed what="this visit" onRetry={() => { setLoading(true); load(); }} />
        </View>
      </SafeAreaView>
    );
  }

  if (!entry) {
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <Stack.Screen options={{ title: 'Not found', headerShown: true }} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Ionicons name="journal-outline" size={40} color={C.inkMute} />
          <Text style={{ fontSize: 16, color: C.inkMute }}>Visit not found</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.back()} style={s.ctaBtn}>
            <Text style={s.ctaBtnText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const precision = entry.visited_date_precision ?? 'day';
  const photos = entry.photos ?? [];
  const days = entry.visited_date && precision === 'day' ? dayCount(entry.visited_date, entry.end_date) : 0;
  const parkName = entry.park_name ?? entry.park_code;
  const title = entry.title || fmtDate(entry.visited_date, precision);
  const visKey = (post?.visibility ?? entry.visibility ?? 'private').toLowerCase();
  const hasHike = !!entry.external_source && entry.distance_meters != null;

  // Under the photo: when, how long, and who can see it. The date is already
  // the title when the trip has no name.
  const metaLine = [
    entry.title ? fmtRange(entry.visited_date, entry.end_date, precision) : null,
    days > 1 ? plural(days, 'day') : null,
    VIS_LABELS[visKey] ?? visKey,
  ].filter(Boolean).join(' · ');

  const r = entry.rating;
  const stats = [
    ...(r ? [{ value: r % 1 === 0 ? r.toFixed(0) : r.toFixed(1), label: 'Rating', star: true }] : []),
    ...(days > 0 ? [{ value: String(days), label: days === 1 ? 'Day' : 'Days' }] : []),
    ...(hasHike ? [{ value: fmtDistanceNumber(entry.distance_meters!, distanceUnit), label: DISTANCE_UNIT_WORD[distanceUnit] }] : []),
    ...(photos.length > 0 ? [{ value: String(photos.length), label: photos.length === 1 ? 'Photo' : 'Photos' }] : []),
  ];

  // The shared visit pieces read the feed's field names.
  const weatherOnly = { visit_weather: entry.weather_conditions };
  const activitiesOnly = { visit_activities: entry.activities };
  const meters = { visit_crowd: entry.crowd, visit_difficulty: entry.difficulty };
  const tripFacts: { label: string; node: React.ReactNode }[] = [
    ...(entry.weather_conditions?.length ? [{ label: 'Weather', node: <VisitChips visit={weatherOnly} inset={16} /> }] : []),
    ...(entry.activities?.length ? [{ label: 'Activities', node: <VisitChips visit={activitiesOnly} inset={16} /> }] : []),
    ...(entry.crowd || entry.difficulty ? [{ label: 'How it was', node: <VisitMeters visit={meters} /> }] : []),
    ...(entry.would_return ? [{
      label: 'Would go back',
      node: <Text style={s.factValue}>{RETURN_ANSWERS[entry.would_return] ?? entry.would_return}</Text>,
    }] : []),
  ];

  const loggedOn = entry.created_at ? fmtDate(entry.created_at) : null;
  const postLine = post
    ? [VIS_LABELS[post.visibility] ?? post.visibility, plural(post.like_count, 'like'), plural(post.comment_count, 'comment')].join(' · ')
    : null;
  const cell = Math.floor((Math.min(winW, BODY_MAX) - 32 - 32 - 12) / 3);

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Back, edit and log another visit: the park page's glass buttons. */}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 10 }]}>
        {backButton}
        <GlassButton
          style={[s.floatBtn, { top: topInset + 8, right: 68 }]}
          onPress={editEntry}
          hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Edit">
          <Ionicons name="pencil-outline" size={19} color={editInk} />
        </GlassButton>
        <GlassButton
          style={[s.floatBtn, { top: topInset + 8, right: 16 }]}
          onPress={() => router.push({
            pathname: '/(modals)/log-visit',
            params: { parkCode: entry.park_code, parkName: entry.park_name ?? '', parkStates: entry.states ?? '' },
          } as never)}
          hitSlop={8} onMedia fallbackColor="rgba(0,0,0,0.35)" accessibilityLabel="Log another visit">
          <Ionicons name="checkmark-outline" size={22} color={logInk} />
        </GlassButton>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: tabBarSpace + 16 }}>
        <JournalHero
          key={winW}
          photos={photos}
          cover={entry.cover_photo}
          parkPhoto={npsImage(entry.park_image_url) ?? null}
          color={parkColor(entry.park_code)}
          park={parkName}
          title={title}
          height={heroH}
          width={winW}
          onPhoto={setHeroPhoto}
          onPark={() => router.push(`/park/${entry.park_code}` as never)}
        />

        <View style={[s.body, { paddingHorizontal: bodyPad }]}>
          {/* The park's stamp, big and faint, tilted and cropped by the
              screen's right edge, behind the words (first child = bottom of
              the stack). One ink, like the feed card's watermark. */}
          <View style={[s.watermark, { opacity: isDark ? 0.16 : 0.1 }]} pointerEvents="none">
            <ParkStamp
              parkCode={entry.park_code}
              name={parkName}
              states={entry.states ?? ''}
              colorIdx={stampSeed(entry.park_code)}
              size={210}
              rotated={false}
              inkColor={isDark ? '#F2EBDB' : '#1F3D2E'}
              idSuffix="-entry-wm"
              dark={isDark}
            />
          </View>
          <View style={s.lead}>
            <Text style={s.meta}>{metaLine}</Text>
            {post?.caption ? <Text style={s.caption}>{post.caption}</Text> : null}
            <StatStrip items={stats} />
            {entry.highlight ? (
              <View style={s.quote}>
                <Text style={s.quoteLabel}>Highlight</Text>
                <Text style={s.quoteText}>{entry.highlight}</Text>
              </View>
            ) : null}
          </View>

          {entry.notes ? (
            <Section title="Notes">
              <Text style={s.notes}>{entry.notes}</Text>
            </Section>
          ) : null}

          {tripFacts.length > 0 && (
            <Section title="The trip">
              {tripFacts.map((f, i) => (
                <Fact key={f.label} label={f.label} first={i === 0}>{f.node}</Fact>
              ))}
            </Section>
          )}

          {people.length > 0 && (
            <Section title="Who came along">
              {people.map((p, i) => (
                <TouchableOpacity
                  key={p.clerk_user_id}
                  onPress={() => router.push(`/user/${p.clerk_user_id}` as never)}
                  activeOpacity={0.7}
                  style={[s.person, i > 0 && s.factSep]}
                  accessibilityRole="link"
                >
                  <Avatar url={p.avatar_url} name={p.display_name ?? p.username} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.personName} numberOfLines={1}>{p.display_name ?? p.username}</Text>
                    <Text style={s.personHandle} numberOfLines={1}>@{p.username}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.inkMute} />
                </TouchableOpacity>
              ))}
            </Section>
          )}

          {hasHike ? (
            <View style={s.block}>
              <HikeStatsCard
                distanceMeters={entry.distance_meters}
                durationSeconds={entry.duration_seconds}
                elevationGainMeters={entry.elevation_gain_meters}
                routePolyline={entry.route_polyline}
              />
            </View>
          ) : null}

          {photos.length > 1 && (
            <Section title="Photos" aside={String(photos.length)}>
              <View style={s.grid}>
                {photos.map((uri, i) => (
                  <Pressable
                    key={uri + i}
                    onPress={() => openImageLightbox({ images: photos.map(url => ({ url })), initialIndex: i, onClose: () => {} })}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Photo ${i + 1} of ${photos.length}`}
                  >
                    <Image source={{ uri }} style={[s.gridPhoto, { width: cell, height: cell }]} contentFit="cover" cachePolicy="memory-disk" />
                  </Pressable>
                ))}
              </View>
            </Section>
          )}

          {/* Its post, or a way to share a stamp that has none (onboarding,
              Add past trips) as a full post in the log-visit editor. */}
          {post ? (
            <View style={s.section}>
              <LinkRow onPress={() => router.push(`/p/${post.id}` as never)} label="Open the post">
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.rowTitle}>Your post</Text>
                  <Text style={s.rowSub}>{postLine}</Text>
                </View>
              </LinkRow>
            </View>
          ) : post === null ? (
            <TouchableOpacity accessibilityRole="button"
              onPress={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(entry.id), share: '1' } } as never)}
              style={[s.sharePill, { backgroundColor: T.primary }]}
              activeOpacity={0.85}
            >
              <Ionicons name="paper-plane-outline" size={17} color="#FFFBF1" />
              <Text style={s.sharePillText}>Share as a post</Text>
            </TouchableOpacity>
          ) : null}

          <View style={s.section}>
            <LinkRow onPress={() => router.push(`/park/${entry.park_code}` as never)} label={`Open ${parkName}`}>
              <ParkStamp
                parkCode={entry.park_code}
                name={parkName}
                states={entry.states ?? ''}
                colorIdx={stampSeed(entry.park_code)}
                size={56}
                idSuffix="-entry"
                dark={isDark}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.rowTitle} numberOfLines={2}>{parkName}</Text>
                {entry.states ? <Text style={s.rowSub} numberOfLines={1}>{entry.states}</Text> : null}
              </View>
            </LinkRow>
          </View>

          <View style={s.footer}>
            <TouchableOpacity accessibilityRole="button" onPress={editEntry} style={s.footerBtn} activeOpacity={0.6}>
              <Text style={[s.footerText, { color: T.primary }]}>Edit visit</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={confirmDelete} style={s.footerBtn} activeOpacity={0.6}>
              <Text style={[s.footerText, { color: DANGER }]}>Delete visit</Text>
            </TouchableOpacity>
          </View>
          {loggedOn ? <Text style={s.logged}>Logged {loggedOn}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const makeStyles = (T: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  // Hero
  heroFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  heroText: { position: 'absolute', left: 20, right: 20, bottom: 20, gap: 4 },
  heroPark: { fontSize: 15, fontWeight: '700', color: 'rgba(255,251,241,0.88)' },
  heroTitle: {
    fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 34, color: '#FFFBF1',
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8,
  },
  heroDashes: { flexDirection: 'row', gap: 5, marginTop: 8 },
  heroDash: { width: 14, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,251,241,0.45)' },
  heroDashOn: { width: 26, backgroundColor: '#FFFBF1' },
  // The photo strip under the hero: park/[id]'s stripRing recipe.
  thumbStrip: { paddingHorizontal: 16, paddingTop: 12, gap: THUMB_GAP, flexDirection: 'row' },
  thumbRing: { width: THUMB_W, height: 72, borderRadius: 13, borderWidth: 2, borderColor: 'transparent', padding: 2 },
  thumbRingOn: { borderColor: C.ink },
  thumbPhoto: { flex: 1, borderRadius: 9, borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden' },
  thumbPhotoOff: { opacity: 0.5 },
  // Floating header — 44pt circle recipe shared with park/[id]'s backBtn.
  floatBtn: {
    position: 'absolute',
    width: 44, height: 44, borderRadius: 22, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },

  // Body
  body: { paddingTop: 16 },
  watermark: { position: 'absolute', top: -4, right: -48, transform: [{ rotate: '-14deg' }] },
  lead: { paddingHorizontal: 20, gap: 14, marginBottom: 18 },
  meta: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  caption: { fontSize: 17, lineHeight: 24, color: C.ink },
  strip: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 12, paddingVertical: 2 },
  stripCell: { gap: 2 },
  stripValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 30 },
  stripValue: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, color: C.ink, fontVariant: ['tabular-nums'] },
  stripLabel: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  // The highlight as a pull quote on one left edge.
  quote: { borderLeftWidth: 3, borderLeftColor: T.accent, paddingLeft: 14, paddingVertical: 2, gap: 4 },
  quoteLabel: { fontSize: 13, fontWeight: '700', color: C.inkMute },
  quoteText: { fontSize: 19, lineHeight: 26, fontWeight: '600', fontStyle: 'italic', color: C.ink },

  // The park page's section cards (v2.1 redesign).
  section: {
    marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 16, paddingVertical: 16,
    borderRadius: 18, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline, overflow: 'hidden',
  },
  sectionHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sectionAside: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  block: { marginHorizontal: 16, marginBottom: 12 },
  notes: { fontSize: 16, lineHeight: 24, color: C.ink },
  fact: { gap: 8, paddingVertical: 12 },
  factSep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  factLabel: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  factValue: { fontSize: 16, fontWeight: '600', color: C.ink },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  personName: { fontSize: 16, fontWeight: '700', color: C.ink },
  personHandle: { fontSize: 14, color: C.inkMute },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gridPhoto: { borderRadius: 10, backgroundColor: C.surfaceAlt },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: -4 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  rowSub: { fontSize: 14, color: C.inkMute },
  sharePill: {
    marginHorizontal: 16, marginBottom: 12, minHeight: 52, paddingVertical: 6, borderRadius: 26,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  sharePillText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 },
  footerBtn: { paddingVertical: 10 },
  footerText: { fontSize: 16, fontWeight: '700' },
  logged: { paddingHorizontal: 20, paddingTop: 4, fontSize: 13, color: C.inkMute },

  ctaBtn: { backgroundColor: T.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: 'center' },
  ctaBtnText: { fontSize: 16, fontWeight: '700', color: C.onPrimary, letterSpacing: -0.1 },
});
