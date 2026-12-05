import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import type { DatePrecision } from '@parkquest/types';
import { Avatar } from '@/components/Avatar';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import type { ExplorePark } from '@/components/ExploreTop';
import { fmtDate } from '@/lib/dates';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import { STATIC as C, useColors } from '@/lib/palette';

// The bottom of Explore (v3 redesign; Dan, Dec 5), between Collections and
// All parks: your recent trips, what's trending in the community, and, while
// your passport is still thin, a nudge to add the trips from before
// ParkQuest.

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
  photos?: { url: string }[] | null;
  cover_photo?: { url: string } | null;
}

export function ExploreMore({ parks, visits }: { parks: ExplorePark[]; visits: TripVisit[] }) {
  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  const logged = useMemo(() => visits.filter(v => !v.is_bucket_list && v.visited_date), [visits]);
  const parkCount = useMemo(() => new Set(logged.map(v => v.park_code)).size, [logged]);

  return (
    <View style={styles.wrap}>
      <RecentTrips trips={logged} byCode={byCode} />
      <Trending byCode={byCode} />
      {parkCount < FILL_UNTIL && <FillPassport />}
    </View>
  );
}

function SectionHead({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  return (
    <View style={styles.head}>
      <Text style={styles.title}>{title}</Text>
      {link && (
        <TouchableOpacity onPress={onLink} hitSlop={10} activeOpacity={0.6}>
          <Text style={styles.headLink}>{link}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ── Your recent trips ─────────────────────────────────────────────────────────

function RecentTrips({ trips, byCode }: { trips: TripVisit[]; byCode: Map<string, ExplorePark> }) {
  const router = useRouter();
  const recent = useMemo(
    () => [...trips]
      .filter(v => v.id != null)
      .sort((a, b) => (b.visited_date ?? '').localeCompare(a.visited_date ?? ''))
      .slice(0, 8),
    [trips],
  );
  if (!recent.length) return null;

  return (
    <View style={styles.section}>
      <SectionHead
        title="Your recent trips"
        link="Journal"
        onLink={() => router.navigate({ pathname: '/profile', params: { tab: 'journal', at: String(Date.now()) } } as never)}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={TRIP_W + GAP}
        decelerationRate="fast"
        contentContainerStyle={styles.rail}
      >
        {recent.map(v => {
          const park = byCode.get(v.park_code);
          const photoCount = v.photos?.length ?? 0;
          const src = v.cover_photo?.url ?? v.photos?.[0]?.url ?? npsImage(park?.image_url ?? null);
          return (
            <TouchableOpacity
              key={v.id}
              style={styles.trip}
              activeOpacity={0.85}
              onPress={() => router.push(`/profile/journal/${v.id}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`${park ? shortPark(park.name) : v.park_code}, ${fmtDate(v.visited_date, v.visited_date_precision)}`}
            >
              <View style={[styles.tripPhoto, { backgroundColor: parkColor(v.park_code) }]}>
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
                <Text style={styles.tripName} numberOfLines={1}>{park ? shortPark(park.name) : v.park_code}</Text>
                <Text style={styles.tripDate} numberOfLines={1}>{fmtDate(v.visited_date, v.visited_date_precision)}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Trending in the community ─────────────────────────────────────────────────

function Trending({ byCode }: { byCode: Map<string, ExplorePark> }) {
  const router = useRouter();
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

  return (
    <View style={styles.section}>
      <SectionHead title="Trending in the community" link="Feed" onLink={() => router.navigate('/(tabs)/feed' as never)} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={TREND_W + GAP}
        decelerationRate="fast"
        contentContainerStyle={styles.rail}
      >
        {posts.map(p => {
          const park = p.park_code ? byCode.get(p.park_code) : undefined;
          const name = p.display_name || p.username || 'Explorer';
          const parkName = shortPark(park?.name ?? p.park_name ?? '');
          return (
            <TouchableOpacity
              key={p.id}
              style={styles.trend}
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
                    inkColor={C.ink as unknown as string}
                    idSuffix="trend"
                  />
                </View>
              )}
              <View style={styles.trendWho}>
                <Avatar url={p.avatar_url} name={name} size={32} />
                <Text style={styles.trendName} numberOfLines={1}>{name}</Text>
              </View>
              <Text style={styles.trendCaption} numberOfLines={2}>{postText(p)}</Text>
              <View style={styles.trendPark}>
                <Ionicons name="location-outline" size={15} color={C.visited} />
                <Text style={styles.trendParkName} numberOfLines={1}>{parkName}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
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
          <Ionicons name="add" size={22} color={CREAM} />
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
  headLink: { fontSize: 15, fontWeight: '700', color: C.visited },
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
  trendParkName: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: C.visited },

  fillWrap: { paddingHorizontal: H_PAD },
  fill: { borderRadius: 24, padding: 22, gap: 10, overflow: 'hidden' },
  fillKicker: { fontSize: 14, fontWeight: '600', color: 'rgba(255,251,241,0.72)' },
  fillTitle: { fontSize: 25, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, color: CREAM },
  fillBody: { fontSize: 16, lineHeight: 23, color: 'rgba(255,251,241,0.8)' },
  fillBtn: {
    marginTop: 8, height: 50, borderRadius: 25, paddingHorizontal: 22, alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  fillBtnText: { fontSize: 17, fontWeight: '700', color: CREAM },
});
