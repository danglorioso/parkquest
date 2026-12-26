import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@clerk/clerk-expo';
import {
  INTERESTS, busyLevel, parkSuitsInterest, busyRanges, type BusyLevel, type Collection, type InterestId, type ParkVisitation,
} from '@parkquest/types';
import { STATIC as C, useColors } from '@/lib/palette';
import { activeInterests, cachedInterests, loadInterests } from '@/lib/interests';
import { cachedCollections, loadCollections } from '@/lib/collections';

// The park page's guide card (v2.1 redesign), on the Info tab:
// - "N% match · Big hikes": your interests this park suits, as a share of
//   all your interests (Dan, Dec 4: a rough %; parks have no tags, so suiting
//   comes from the interest collections). Left out when none match.
// - A line for where you stand with the park.
// - "When people visit": NPS visitor counts by month (Dan, Dec 4: busy
//   season for now; the curated "best time to go" score is in the backlog),
//   with this month outlined. Tap a month, or slide a finger along the
//   bars (Dan, Dec 13), for its visitor count; each new month ticks.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
// Each park's visitor counts, kept for the session: they change yearly.
const visitationCache = new Map<string, ParkVisitation>();
const LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BAR_MAX = 56;
const BAR_MIN = 6;
const LEVEL_OPACITY: Record<BusyLevel, number> = { busy: 1, shoulder: 0.5, quiet: 0.2 };

type Status = 'visited' | 'bucketList' | 'notVisited';

const LINES: Record<Status, string> = {
  visited: 'You stamped this one. Your visit, photos and journal are on the Community tab.',
  bucketList: "It's on your bucket list. Here's when it's busy, to help you pick a time.",
  notVisited: "Not stamped yet. Here's when it's busy, to help you pick a time.",
};

export function ParkGuideCard({ parkCode, status, tags }: {
  parkCode: string; status: Status;
  /** The park's NPS activity and topic names, for the newer interests. */
  tags?: string[];
}) {
  const T = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [visitation, setVisitation] = useState<ParkVisitation | null>(() => visitationCache.get(parkCode) ?? null);
  const [interests, setInterests] = useState<InterestId[]>(() => activeInterests(cachedInterests()));
  const [collections, setCollections] = useState<Collection[] | null>(() => cachedCollections());
  // The month whose visitor count shows: none by default (Dan, Dec 5). A
  // tapped month stays until it's tapped again or the card is tapped off
  // it; a slide shows each month under the finger and, on release, goes
  // back to the tapped one or to none (Dan, Dec 18).
  const [picked, setPicked] = useState<number | null>(null);
  const pickedRef = useRef<number | null>(null);
  pickedRef.current = picked;
  const pinnedRef = useRef<number | null>(null);
  const scrubbingRef = useRef(false);
  const showMonth = (i: number | null) => { pickedRef.current = i; setPicked(i); };
  const barsWidth = useRef(0);

  useEffect(() => {
    let cancelled = false;
    if (!visitationCache.has(parkCode)) {
      fetch(`${BASE}/api/parks/${parkCode}/visitation`)
        .then(r => (r.ok ? r.json() as Promise<ParkVisitation> : null))
        .then(v => { if (v) visitationCache.set(parkCode, v); if (!cancelled) setVisitation(v); })
        .catch(() => {});
    }
    if (!collections) loadCollections().then(c => { if (!cancelled && c) setCollections(c); });
    getTokenRef.current().then(tok => {
      if (tok) loadInterests(tok).then(s => { if (!cancelled) setInterests(activeInterests(s)); });
    });
    return () => { cancelled = true; };
  // Once per park.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parkCode]);

  const match = useMemo(() => {
    if (!interests.length || !collections) return null;
    const bySlug = new Map(collections.map(c => [c.slug, new Set(c.park_codes)]));
    const tagSet = new Set((tags ?? []).map(t => t.toLowerCase()));
    const hits = interests.filter(id => parkSuitsInterest(id, parkCode, bySlug, tagSet));
    if (!hits.length) return null;
    return {
      pct: Math.round((hits.length / interests.length) * 100),
      labels: hits.slice(0, 2).map(id => INTERESTS.find(i => i.id === id)?.label ?? id).join(', '),
    };
    // `tags` is a new array on every render of the park page; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interests, collections, parkCode, tags?.join('|')]);

  const months = visitation?.months ?? null;
  const now = new Date().getMonth();
  const max = months ? Math.max(...months) : 0;
  const ranges = months ? busyRanges(months) : '';
  const nowLevel = months ? busyLevel(months, now) : null;
  // The month under a finger at x across the bars row.
  const monthAt = (x: number) =>
    barsWidth.current > 0 ? Math.min(11, Math.max(0, Math.floor((x / barsWidth.current) * 12))) : null;
  const scrubTo = (x: number) => {
    const i = monthAt(x);
    if (i == null || i === pickedRef.current) return;
    showMonth(i);
    Haptics.selectionAsync();
  };
  // Scrubbing: claims the drag only once it's clearly sideways, and lets the
  // page scroll when it's clearly up or down (same recipe as GlassScrubTabs).
  // Lifting the finger goes back to the tapped month, or to none.
  const scrub = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onStart(e => { scrubbingRef.current = true; scrubTo(e.x); })
    .onUpdate(e => scrubTo(e.x))
    // Only a slide that started puts the month back: a tap also ends this
    // gesture (as failed), and must keep the month it just picked.
    .onFinalize(() => {
      if (!scrubbingRef.current) return;
      scrubbingRef.current = false;
      showMonth(pinnedRef.current);
    });
  // A tap (no slide) pins that month, or unpins it if it's already pinned.
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd(e => {
      const i = monthAt(e.x);
      if (i == null) return;
      pinnedRef.current = pinnedRef.current === i ? null : i;
      showMonth(pinnedRef.current);
      Haptics.selectionAsync();
    });
  // A tap anywhere else on the card unpins the month. It waits for the
  // bars' own gestures to fail, and a finger that moves (scrolling the
  // page) isn't a tap.
  const cardTap = Gesture.Tap()
    .runOnJS(true)
    .enabled(picked != null)
    .maxDistance(10)
    .onEnd(() => { pinnedRef.current = null; showMonth(null); });
  scrub.blocksExternalGesture(cardTap);
  tap.blocksExternalGesture(cardTap);
  const barsGesture = Gesture.Exclusive(scrub, tap);
  // VoiceOver: the chart is one adjustable control; swipe up or down to move a month.
  const step = (d: 1 | -1) => {
    pinnedRef.current = Math.min(11, Math.max(0, (pickedRef.current ?? now) + d));
    showMonth(pinnedRef.current);
  };

  const yearsLine = visitation?.years.length
    ? (visitation.years.length > 1 ? `${visitation.years[0]}–${visitation.years[visitation.years.length - 1]}` : String(visitation.years[0]))
    : '';

  return (
    <GestureDetector gesture={cardTap}>
    <View style={styles.card}>
      {match && (
        <Text style={styles.match}>
          <Text style={[styles.pct, { color: T.primary }]}>{match.pct}%</Text>
          {'  '}match · {match.labels}
        </Text>
      )}
      <Text style={styles.line}>{LINES[status]}</Text>

      {months && (
        <View style={styles.chartBlock}>
          <View style={styles.chartHead}>
            <Text style={styles.chartTitle}>When people visit</Text>
            <Text style={[styles.busiest, { color: T.primary }]}>
              {ranges === 'all year' ? 'Busy all year' : `Busiest ${ranges}`}
            </Text>
          </View>
          <GestureDetector gesture={barsGesture}>
          <View
            style={styles.bars}
            onLayout={(e: LayoutChangeEvent) => { barsWidth.current = e.nativeEvent.layout.width; }}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Visitors by month"
            accessibilityValue={{ text: `${MONTHS[picked ?? now]}, about ${months[picked ?? now].toLocaleString()} visitors` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          >
            {months.map((v, i) => {
              const level = busyLevel(months, i);
              const h = Math.max(BAR_MIN, Math.round((v / max) * BAR_MAX));
              const isNow = i === now;
              const isPicked = i === picked;
              return (
                <View key={i} style={styles.barCol}>
                  <View style={styles.barSlot}>
                    <View style={[styles.bar, { height: h, opacity: LEVEL_OPACITY[level], backgroundColor: T.primary }]} />
                    {/* This month: an outline over the bar, so its shade still shows. */}
                    {isNow && <View style={[styles.barNow, { height: h, borderColor: T.accent }]} />}
                    {isPicked && <View style={[styles.barNow, { height: h, borderColor: C.ink }]} />}
                  </View>
                  <Text style={[styles.letter, isNow && { color: T.accent, fontWeight: '800' }, isPicked && { color: C.ink, fontWeight: '800' }]}>{LETTERS[i]}</Text>
                </View>
              );
            })}
          </View>
          </GestureDetector>
          {picked != null ? (
            <Text style={styles.nowLine}>
              <Text style={styles.pickedNum}>{months[picked].toLocaleString()}</Text>
              {' '}visitors in {MONTHS[picked]}, on average
            </Text>
          ) : (
            <Text style={styles.nowLine}>
              It&apos;s {nowLevel} season now.{ranges === 'all year' ? '' : ` Busiest ${ranges}.`} Tap or slide along the months for their visitors.
            </Text>
          )}
          <Text style={styles.source}>NPS visitor counts, {yearsLine} average</Text>
        </View>
      )}
    </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16, marginBottom: 12, padding: 16, gap: 10,
    borderRadius: 18, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  match: { fontSize: 15, color: C.inkSoft },
  pct: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  line: { fontSize: 16, lineHeight: 22, color: C.ink },
  chartBlock: { borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 12, marginTop: 2, gap: 10 },
  chartHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 12 },
  chartTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  busiest: { fontSize: 14, fontWeight: '700' },
  // Padded so the touch area reaches past the bars; the margin cancels it out.
  bars: { flexDirection: 'row', gap: 4, paddingVertical: 8, marginVertical: -8 },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barSlot: { height: BAR_MAX, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6 },
  barNow: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 6, borderWidth: 2 },
  letter: { fontSize: 11, fontWeight: '600', color: C.inkMute },
  nowLine: { fontSize: 14, color: C.inkSoft },
  pickedNum: { fontSize: 15, fontWeight: '800', color: C.ink },
  source: { fontSize: 12, color: C.inkMute },
});
