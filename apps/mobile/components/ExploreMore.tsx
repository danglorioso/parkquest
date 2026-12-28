import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { monthPart, rankGreatNow, seasonWord, type DatePrecision, type GreatNow, type InterestId } from '@parkquest/types';
import { Avatar } from '@/components/Avatar';
import { TeamStar } from '@/components/AdminStar';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import type { ExplorePark } from '@/components/ExploreTop';
import { MONTHS, fmtDate } from '@/lib/dates';
import { activeInterests, cachedInterests, onInterestsChange } from '@/lib/interests';
import { useTaste } from '@/lib/taste';
import { statesLabel } from '@/lib/stateNames';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import { STATIC as C, useColors, useResolvedScheme } from '@/lib/palette';
import { EXPLORE_RAIL_PAD, EXPLORE_RAIL_W, useCardScale, useLargeText } from '@/lib/responsive';
import { useFormatTemp } from '@/lib/temperature';

// The bottom of Explore (v2.1 redesign; Dan, Dec 5), between Collections and
// All parks: your recent trips, what's trending in the community, and, while
// your passport is still thin, a nudge to add the trips from before
// ParkQuest. On a wide iPad (useExploreRail) the first three are a rail on
// the right instead, laid out like the web's (components/explore/ExploreRail):
// trips two across, Great in {month}, and Trending stacked. The nudge then
// stays in the main column (ExploreFillPassport).

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const H_PAD = 20;
const TRIP_W = 200;
const TREND_W = 290;
const GAP = 12;
const CREAM = '#FFFBF1';
// The passport nudge shows until you've logged this many parks.
const FILL_UNTIL = 10;
// Trending: the newest public posts, most liked and discussed first, with
// older ones counting for less (no hard cutoff: the community is still small).
const TREND_MAX = 6;
// In the iPad rail: four trips (two rows of two) and three posts, as on the web.
const RAIL_TRIPS = 4;
const RAIL_TRENDS = 3;
const RAIL_INNER = EXPLORE_RAIL_W - EXPLORE_RAIL_PAD.left - EXPLORE_RAIL_PAD.right;
const RAIL_TRIP_W = (RAIL_INNER - 10) / 2;

/** A post as /api/feed returns it (only what the card needs). Visit posts keep
 *  their words on the visit, so the card falls back to its highlight or title. */
interface FeedPost {
  id: number;
  clerk_user_id: string;
  park_code: string | null;
  park_name: string | null;
  caption: string | null;
  visit_highlight?: string | null;
  visit_title?: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  like_count: number;
  comment_count: number;
  created_at: string | null;
}
// "Zion National Park" → "Zion", "Abraham Lincoln Birthplace National
// Historical Park" → "Abraham Lincoln Birthplace", and so on (as on Your stats).
const shortPark = (name: string) => name.replace(
  /\s+National(\s+and\s+State)?\s+(Parks?|Historical Parks?|Historic Sites?|Monument|Preserve|Recreation Area|Seashore|Lakeshore|Memorial|Battlefield|River|Parkway)(\s+(&|and)\s+Preserve)?$/i, '');
const postText = (p: FeedPost) => (p.caption?.trim() || p.visit_highlight?.trim() || p.visit_title?.trim() || '');

/** A logged visit as /api/visits returns it (Explore keeps only a few fields in its own type). */
interface TripVisit {
  id?: number;
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
  visited_date_precision?: DatePrecision;
  /** Photo URLs (strings, as /api/visits returns them). */
  photos?: string[] | null;
  cover_photo?: string | null;
}

const loggedOf = (visits: TripVisit[]) => visits.filter(v => !v.is_bucket_list && v.visited_date);

export function ExploreMore({ parks, visits, rail = false }: {
  parks: ExplorePark[];
  visits: TripVisit[];
  /** The iPad rail: trips, Great in {month} and Trending only, laid out for a narrow column. */
  rail?: boolean;
}) {
  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  const logged = useMemo(() => loggedOf(visits), [visits]);
  const parkCount = useMemo(() => new Set(logged.map(v => v.park_code)).size, [logged]);

  return (
    <View style={rail ? styles.railWrap : styles.wrap}>
      <RecentTrips trips={logged} byCode={byCode} rail={rail} />
      <GreatNowSection visits={visits} byCode={byCode} rail={rail} />
      <Trending byCode={byCode} rail={rail} />
      {!rail && parkCount < FILL_UNTIL && <FillPassport />}
    </View>
  );
}

/** The passport nudge on its own, for the main column when Explore has its iPad rail. */
export function ExploreFillPassport({ visits }: { visits: TripVisit[] }) {
  const parkCount = useMemo(() => new Set(loggedOf(visits).map(v => v.park_code)).size, [visits]);
  if (parkCount >= FILL_UNTIL) return null;
  return <View style={styles.wrap}><FillPassport /></View>;
}

function SectionHead({ title, link, onLink, rail }: { title: string; link?: string; onLink?: () => void; rail?: boolean }) {
  const { primary } = useColors();
  return (
    <View style={[styles.head, rail && styles.railPad0]}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {link && (
        <TouchableOpacity accessibilityRole="button" onPress={onLink} hitSlop={10} activeOpacity={0.6}>
          <Text style={[styles.headLink, { color: primary }]}>{link}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Your recent trips ─────────────────────────────────────────────────────────

function RecentTrips({ trips, byCode, rail }: { trips: TripVisit[]; byCode: Map<string, ExplorePark>; rail: boolean }) {
  const router = useRouter();
  const tripW = TRIP_W * useCardScale();
  const large = useLargeText();
  const recent = useMemo(
    () => [...trips]
      .filter(v => v.id != null)
      .sort((a, b) => (b.visited_date ?? '').localeCompare(a.visited_date ?? ''))
      .slice(0, rail ? RAIL_TRIPS : 8),
    [trips, rail],
  );
  if (!recent.length) return null;

  const cards = recent.map(v => {
    const park = byCode.get(v.park_code);
    const photoCount = v.photos?.length ?? 0;
    // Your own photo first (the cover, else the first), then the park's.
    const src = v.cover_photo ?? v.photos?.[0] ?? npsImage(park?.image_url ?? null);
    return (
      <TouchableOpacity
        key={v.id}
        style={[styles.trip, { width: rail ? RAIL_TRIP_W : tripW }]}
        activeOpacity={0.85}
        onPress={() => router.push(`/profile/journal/${v.id}` as never)}
        accessibilityRole="button"
        accessibilityLabel={`${park ? shortPark(park.name) : v.park_code}, ${fmtDate(v.visited_date, v.visited_date_precision)}`}
      >
        <View style={[styles.tripPhoto, rail && styles.railTripPhoto, { backgroundColor: parkColor(v.park_code) }]}>
          {src ? (
            <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
          ) : null}
          {photoCount > 0 && (
            <View style={styles.photoChip}>
              <Ionicons name="image-outline" size={12} color={CREAM} />
              <Text style={styles.photoChipText}>{photoCount}</Text>
            </View>
          )}
        </View>
        <View style={styles.tripBody}>
          <Text style={styles.tripName} numberOfLines={large ? 2 : 1}>{park ? shortPark(park.name) : v.park_code}</Text>
          <Text style={styles.tripDate} numberOfLines={1}>{fmtDate(v.visited_date, v.visited_date_precision)}</Text>
        </View>
      </TouchableOpacity>
    );
  });

  return (
    <View style={styles.section}>
      <SectionHead
        title="Your recent trips"
        link="Journal"
        rail={rail}
        onLink={() => router.navigate({ pathname: '/profile', params: { tab: 'journal', at: String(Date.now()) } } as never)}
      />
      {rail ? (
        <View style={styles.railTrips}>{cards}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={tripW + GAP}
          decelerationRate="fast"
          contentContainerStyle={styles.rail}
        >
          {cards}
        </ScrollView>
      )}
    </View>
  );
}

// ── Great in early / mid / late {month} ───────────────────────────────────────
// Ranked by rankGreatNow (packages/types/src/greatNow.ts, shared with the web).

let greatCache: GreatNow | null = null;

function GreatNowSection({ visits, byCode, rail }: { visits: TripVisit[]; byCode: Map<string, ExplorePark>; rail: boolean }) {
  const router = useRouter();
  const fmtTemp = useFormatTemp();
  const { accent } = useColors();
  const [data, setData] = useState<GreatNow | null>(greatCache);
  const [interests, setInterests] = useState<InterestId[]>(() => activeInterests(cachedInterests()));
  const taste = useTaste(visits);

  useEffect(() => onInterestsChange(() => setInterests(activeInterests(cachedInterests()))), []);
  useEffect(() => {
    if (greatCache) return;
    let alive = true;
    fetch(`${BASE}/api/parks/great-now`)
      .then(r => (r.ok ? r.json() as Promise<GreatNow> : null))
      .then(d => { if (d) { greatCache = d; if (alive) setData(d); } })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const picks = useMemo(
    () => (data ? rankGreatNow(data.parks.filter(p => byCode.has(p.park_code)), interests, taste) : []),
    [data, byCode, interests, taste],
  );
  const large = useLargeText();
  if (picks.length < 2) return null;

  const now = new Date();
  const part = monthPart(now);

  return (
    <View style={styles.section}>
      <View style={[styles.head, rail && styles.railPad0]}>
        <Text accessibilityRole="header" style={styles.title}>Great in {part} {MONTHS[now.getMonth()]}</Text>
        <Text style={styles.headNote}>This week</Text>
      </View>
      <View style={[styles.greatCard, rail && styles.railPad0]}>
        {picks.map((g, i) => {
          const park = byCode.get(g.park_code)!;
          const state = statesLabel(park.states, 16);
          const sub = [seasonWord(g.crowd), state].filter(Boolean).join(' · ');
          return (
            <TouchableOpacity
              key={g.park_code}
              style={[styles.greatRow, i > 0 && styles.greatSep]}
              activeOpacity={0.7}
              onPress={() => router.push(`/park/${g.park_code}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`${shortPark(park.name)}, ${sub}, highs around ${fmtTemp(g.high)}, lows around ${fmtTemp(g.low)}`}
            >
              <View style={[styles.greatThumb, rail && styles.railGreatThumb, { backgroundColor: parkColor(g.park_code) }]}>
                {park.image_url ? (
                  <Image source={{ uri: npsImage(park.image_url) }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.greatName} numberOfLines={large ? 3 : 1}>{shortPark(park.name)}</Text>
                <Text style={styles.greatSub} numberOfLines={large ? 2 : 1}>{sub}</Text>
                {/* Under the name at the larger text sizes, so the name has the row. */}
                {large && <Text style={[styles.greatTemps, { color: accent }]}>{fmtTemp(g.high)} / {fmtTemp(g.low)}</Text>}
              </View>
              {!large && <Text style={[styles.greatTemps, { color: accent }]}>{fmtTemp(g.high)} / {fmtTemp(g.low)}</Text>}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ── Trending in the community ─────────────────────────────────────────────────

function Trending({ byCode, rail }: { byCode: Map<string, ExplorePark>; rail: boolean }) {
  const { primary } = useColors();
  const router = useRouter();
  // SVG can't take a dynamic color, so the faint stamp gets the ink as a hex.
  const stampInk = useResolvedScheme() === 'dark' ? '#F0EAD9' : '#1B1A16';
  const { getToken, userId } = useAuth();
  // Clerk's getToken changes identity every render: a ref, never a dependency.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [posts, setPosts] = useState<FeedPost[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) { if (alive) setPosts([]); return; }
        const res = await fetch(`${BASE}/api/feed?limit=50&offset=0`, { headers: { Authorization: `Bearer ${tok}` } });
        const all = res.ok ? await res.json() as FeedPost[] : [];
        const score = (p: FeedPost) => {
          const days = p.created_at ? (Date.now() - new Date(p.created_at).getTime()) / 86400000 : 30;
          return (1 + p.like_count * 2 + p.comment_count * 3) / Math.pow(Math.max(0, days) + 2, 0.8);
        };
        const ranked = all
          .filter(p => p.park_code && postText(p) && p.clerk_user_id !== userId)
          .sort((a, b) => score(b) - score(a))
          .slice(0, TREND_MAX);
        if (alive) setPosts(ranked);
      } catch {
        if (alive) setPosts([]);
      }
    })();
    return () => { alive = false; };
  }, [userId]);

  if (!posts || posts.length < 2) return null;

  const cards = (rail ? posts.slice(0, RAIL_TRENDS) : posts).map(p => {
    const park = p.park_code ? byCode.get(p.park_code) : undefined;
    const name = p.display_name || p.username || 'Explorer';
    const parkName = shortPark(park?.name ?? p.park_name ?? '');
    return (
      <TouchableOpacity
        key={p.id}
        style={[styles.trend, rail && styles.railTrend]}
        activeOpacity={0.85}
        onPress={() => router.push(`/p/${p.id}` as never)}
        accessibilityRole="button"
        accessibilityLabel={`${name} at ${parkName}: ${postText(p)}`}
      >
        {/* The park's stamp, faint, behind the post. */}
        {park && (
          <View style={styles.trendStamp} pointerEvents="none">
            <ParkStamp
              parkCode={park.park_code}
              name={park.name}
              states={park.states}
              colorIdx={stampSeed(park.park_code)}
              size={150}
              inkColor={stampInk}
              idSuffix="trend"
            />
          </View>
        )}
        <View style={styles.trendWho}>
          <Avatar url={p.avatar_url} name={name} size={32} />
          <Text style={[styles.trendName, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
          <TeamStar id={p.clerk_user_id} username={p.username} size={13} />
        </View>
        <Text style={[styles.trendCaption, rail && styles.railTrendCaption]} numberOfLines={2}>{postText(p)}</Text>
        <View style={styles.trendPark}>
          <Ionicons name="location-outline" size={15} color={primary} />
          <Text style={[styles.trendParkName, { color: primary }]} numberOfLines={1}>{parkName}</Text>
        </View>
      </TouchableOpacity>
    );
  });

  return (
    <View style={styles.section}>
      <SectionHead title="Trending in the community" link="Feed" rail={rail} onLink={() => router.navigate('/(tabs)/feed' as never)} />
      {rail ? (
        <View style={styles.railTrends}>{cards}</View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={TREND_W + GAP}
          decelerationRate="fast"
          contentContainerStyle={styles.rail}
        >
          {cards}
        </ScrollView>
      )}
    </View>
  );
}

// ── Fill in your passport ─────────────────────────────────────────────────────

function FillPassport() {
  const router = useRouter();
  const { accent } = useColors();
  return (
    <View style={styles.fillWrap}>
      <LinearGradient colors={['#2B4A39', '#17281F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill}>
        <Text style={styles.fillKicker}>Fill in your passport</Text>
        <Text style={styles.fillTitle}>Been to parks before ParkQuest?</Text>
        <Text style={styles.fillBody}>
          Family road trips and stops on the way somewhere else all count. Tick them off in about 30 seconds.
        </Text>
        <TouchableOpacity
          style={[styles.fillBtn, { backgroundColor: accent }]}
          activeOpacity={0.85}
          onPress={() => router.push('/(modals)/log-visit' as never)}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={22} color={CREAM} style={styles.fillBtnIcon} />
          <Text style={styles.fillBtnText}>Add past trips</Text>
        </TouchableOpacity>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 26, gap: 26 },
  section: { gap: 10 },
  head: { paddingHorizontal: H_PAD, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  headLink: { fontSize: 15, fontWeight: '700' },
  headNote: { fontSize: 15, color: C.inkMute },
  rail: { paddingHorizontal: H_PAD, gap: GAP, paddingBottom: 2 },

  trip: {
    width: TRIP_W, borderRadius: 20, overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  tripPhoto: { height: 124 },
  photoChip: {
    position: 'absolute', left: 10, bottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  photoChipText: { fontSize: 13, fontWeight: '700', color: CREAM },
  tripBody: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 1 },
  tripName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2, color: C.ink },
  tripDate: { fontSize: 14, color: C.inkMute },

  trend: {
    width: TREND_W, borderRadius: 20, overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 16, gap: 10,
  },
  trendStamp: { position: 'absolute', right: -34, top: -30, opacity: 0.07, transform: [{ rotate: '-12deg' }] },
  trendWho: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trendName: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: C.ink },
  trendCaption: { fontSize: 15, lineHeight: 21, color: C.inkSoft, minHeight: 42 },
  trendPark: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  trendParkName: { flexShrink: 1, fontSize: 15, fontWeight: '700' },

  // The iPad rail (ExploreMore rail): its column has its own padding.
  railWrap: { gap: 26 },
  railPad0: { paddingHorizontal: 0, marginHorizontal: 0 },
  railTrips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  railTripPhoto: { height: 92 },
  railTrends: { gap: 10 },
  railTrend: { width: 'auto', padding: 14, gap: 8 },
  railTrendCaption: { fontSize: 14, lineHeight: 19, minHeight: 0 },
  railGreatThumb: { width: 46, height: 46, borderRadius: 12 },

  greatCard: {
    marginHorizontal: H_PAD, borderRadius: 20, overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  greatRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  greatSep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  greatThumb: { width: 56, height: 56, borderRadius: 14, overflow: 'hidden' },
  greatName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: C.ink },
  greatSub: { fontSize: 14, color: C.inkMute, marginTop: 1 },
  greatTemps: { fontSize: 16, fontWeight: '800' },

  fillWrap: { paddingHorizontal: H_PAD },
  fill: { borderRadius: 24, padding: 22, gap: 10, overflow: 'hidden' },
  fillKicker: { fontSize: 14, fontWeight: '600', color: 'rgba(255,251,241,0.72)' },
  fillTitle: { fontSize: 25, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, color: CREAM },
  fillBody: { fontSize: 16, lineHeight: 23, color: 'rgba(255,251,241,0.8)' },
  // The plus's ink sits 22 from the left, as the text's end does from the
  // right, and 6 from the text (Dan, Dec 11). Its glyph has about 3.5 of
  // empty box on each side, which the margin and gap take back.
  fillBtn: {
    marginTop: 8, minHeight: 50, paddingVertical: 6, borderRadius: 25, paddingHorizontal: 22, alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 2,
  },
  fillBtnIcon: { marginLeft: -3.5 },
  fillBtnText: { fontSize: 17, fontWeight: '700', color: CREAM },
});
