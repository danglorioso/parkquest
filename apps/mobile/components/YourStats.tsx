import { useMemo, useRef, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { NATIONAL_PARK_COUNT, fmtMilesLong, shortParkName, type RankMetric, type StatRank, type StatsRanks } from '@parkquest/types';
import { useDistanceUnit } from '@/lib/distance';
import { useLargeText } from '@/lib/responsive';
import type { ParkDetail, VisitEntry } from '@/lib/api';
import { STATIC as C, useColors } from '@/lib/palette';
import { dayCount, fmtDate } from '@/lib/dates';
import { fullStateName } from '@/lib/stateNames';
import { MOST_VISITED } from '@/lib/mostVisited';

// Your stats (v2.1 redesign): the open passport's pages, under the cover
// (components/PassportBackdrop.tsx). Dan, Dec 11: tapping the card on You
// zooms the page away to show the whole passport again, as before the v2.1
// redesign, with these stats where its stamp grid used to be.
// Everything is worked out here from your visits and the park list: a few
// facts, parks by year and by month, how you rank on ParkQuest, highlights
// and regions. Ranks come from /api/stats/ranks (the caller fetches them),
// which never says how many explorers there are.

type StatsVisit = Pick<VisitEntry, 'park_code' | 'is_bucket_list' | 'visited_date' | 'end_date' | 'rating'>;
type StatsPark = Pick<ParkDetail, 'park_code' | 'name' | 'states' | 'latitude' | 'longitude' | 'is_national_park'>;

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BAR_MAX = 72;

const REGIONS: Record<string, string> = {
  AK: 'Alaska', HI: 'Hawaii & Pacific', AS: 'Hawaii & Pacific', GU: 'Hawaii & Pacific', MP: 'Hawaii & Pacific',
  WA: 'Pacific Northwest', OR: 'Pacific Northwest', ID: 'Pacific Northwest',
  CA: 'California & Nevada', NV: 'California & Nevada',
  AZ: 'Southwest', NM: 'Southwest', UT: 'Southwest', TX: 'Southwest', OK: 'Southwest',
  CO: 'Rockies', WY: 'Rockies', MT: 'Rockies',
  ND: 'Great Plains', SD: 'Great Plains', NE: 'Great Plains', KS: 'Great Plains',
  MN: 'Midwest', WI: 'Midwest', MI: 'Midwest', IA: 'Midwest', IL: 'Midwest', IN: 'Midwest', OH: 'Midwest', MO: 'Midwest',
  AR: 'South', LA: 'South', MS: 'South', AL: 'South', TN: 'South', KY: 'South', GA: 'South', FL: 'South',
  SC: 'South', NC: 'South', VA: 'South', WV: 'South',
  ME: 'Northeast', NH: 'Northeast', VT: 'Northeast', MA: 'Northeast', RI: 'Northeast', CT: 'Northeast',
  NY: 'Northeast', NJ: 'Northeast', PA: 'Northeast', DE: 'Northeast', MD: 'Northeast', DC: 'Northeast',
  VI: 'Caribbean', PR: 'Caribbean',
};

// What the Highlights and Regions cards show before any visits.
const EMPTY_HIGHLIGHTS = [
  { label: 'Most visited', value: 'Not yet' },
  { label: 'Longest trip', value: 'Not yet' },
];
const EMPTY_REGIONS: [string, number][] = [...new Set(Object.values(REGIONS))].sort().map(r => [r, 0]);


const RANK_LABELS: Record<RankMetric, string> = {
  parks: 'National Parks', areas: 'Park Areas', states: 'States',
  visits: 'Visits', days: 'Days in parks', badges: 'Badges',
};
const RANK_UNITS: Record<RankMetric, [string, string]> = {
  parks: ['national park', 'national parks'], areas: ['Park Area', 'Park Areas'], states: ['state', 'states'],
  visits: ['visit', 'visits'], days: ['day', 'days'], badges: ['badge', 'badges'],
};
const ORDINALS = ['', '1st', '2nd', '3rd'];

/** "Tied for 2nd", "Top 10%", or null when it isn't worth showing. */
function rankText(r: StatRank) {
  if (r.place) return `${r.tied ? 'Tied for ' : ''}${ORDINALS[r.place]}`;
  if (r.topPercent) return `Top ${r.topPercent}%`;
  return null;
}

type IconName = ComponentProps<typeof Ionicons>['name'];
/** One line of a facts list, with its icon in front, e.g. "That's 34 days in the parks." */
type Fact = { icon: IconName; text: string };

const SEASONS =['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Fall', 'Fall', 'Fall', 'Winter'];

function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** "Zion National Park" → "Zion", "… National Historical Park" → "…", etc. */
export const shortPark = shortParkName;

type TotalKey = 'parks' | 'areas' | 'states' | 'visits' | 'days';
const ALL_TOTALS: readonly TotalKey[] = ['parks', 'areas', 'states', 'visits'];
const LARGE_TOTALS: readonly TotalKey[] = ['parks', 'areas', 'days', 'visits', 'states'];

export function YourStats({ visits, parks, ranks, totals: askedTotals = ALL_TOTALS, paper = false }: {
  visits: StatsVisit[];
  parks: StatsPark[];
  ranks: StatsRanks | null;
  /** Which totals the strip on top shows, in this order; none, no strip. */
  totals?: readonly TotalKey[];
  /** On the open passport's printed pages: the cards let the print show
      through a little, like ink on the page. */
  paper?: boolean;
}) {
  const T = useColors();
  const distanceUnit = useDistanceUnit();
  // At the accessibility text sizes the page also says what the cover shows
  // small: your parks and areas, and your first and latest stamps.
  const large = useLargeText();
  const totals = large ? LARGE_TOTALS : askedTotals;
  const isDark = useColorScheme() === 'dark';
  // C.surface at 85%, just enough for the print to show at the edges.
  // Plain rgba: a dynamic color can't take an alpha.
  const paperBg = paper ? { backgroundColor: isDark ? 'rgba(32,29,23,0.85)' : 'rgba(255,251,241,0.85)' } : null;
  // C.hairline's own values, as plain rgba: on the open passport the
  // dynamic color drew no border at all, so the cards' edges, the strip's
  // divider and the row rules all went missing.
  const hair = isDark ? 'rgba(240,234,217,0.14)' : 'rgba(27,26,22,0.10)';
  const card = [styles.card, { borderColor: hair }, paperBg];
  const sepTop = { borderTopColor: hair };

  const stats = useMemo(() => {
    const byCode = new Map(parks.map(p => [p.park_code, p]));
    const dated = visits.filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));
    const parkCodes = new Set(dated.map(v => v.park_code));
    const npCodes = [...parkCodes].filter(c => byCode.get(c)?.is_national_park);
    const states = new Set<string>();
    parkCodes.forEach(c => (byCode.get(c)?.states ?? '').split(',').map(s => s.trim()).filter(Boolean).forEach(s => states.add(s)));

    // By year, every year from your first to now (the chart scrolls).
    const years = new Map<number, number>();
    const months = new Array(12).fill(0);
    dated.forEach(v => {
      const d = new Date(v.visited_date!);
      years.set(d.getFullYear(), (years.get(d.getFullYear()) ?? 0) + 1);
      months[d.getMonth()]++;
    });
    const yearList: { year: number; n: number }[] = [];
    if (dated.length) {
      const first = new Date(dated[0].visited_date!).getFullYear();
      const last = Math.max(new Date().getFullYear(), new Date(dated[dated.length - 1].visited_date!).getFullYear());
      for (let y = first; y <= last; y++) yearList.push({ year: y, n: years.get(y) ?? 0 });
    } else {
      // No visits yet: the last five years, empty, so the chart still shows.
      const now = new Date().getFullYear();
      for (let y = now - 4; y <= now; y++) yearList.push({ year: y, n: 0 });
    }
    const busiestMonth = months.some(n => n > 0) ? months.indexOf(Math.max(...months)) : -1;
    const seasonCounts: Record<string, number> = {};
    months.forEach((n, i) => { seasonCounts[SEASONS[i]] = (seasonCounts[SEASONS[i]] ?? 0) + n; });
    const favSeason = Object.entries(seasonCounts).sort((a, b) => b[1] - a[1])[0];

    // Highlights.
    const perPark = new Map<string, number>();
    dated.forEach(v => perPark.set(v.park_code, (perPark.get(v.park_code) ?? 0) + 1));
    const most = [...perPark.entries()].sort((a, b) => b[1] - a[1])[0];
    const longest = dated.map(v => ({ v, days: dayCount(v.visited_date, v.end_date) })).sort((a, b) => b.days - a.days)[0];
    const rated = dated.filter(v => v.rating);
    const avgRating = rated.length ? rated.reduce((s, v) => s + (v.rating ?? 0), 0) / rated.length : null;
    const nameOf = (code: string) => shortPark(byCode.get(code)?.name ?? code);

    // Regions.
    const regions = new Map<string, number>();
    parkCodes.forEach(c => {
      const st = (byCode.get(c)?.states ?? '').split(',')[0]?.trim();
      const r = REGIONS[st] ?? 'Elsewhere';
      regions.set(r, (regions.get(r) ?? 0) + 1);
    });

    // Fun facts.
    const located = [...parkCodes].map(c => byCode.get(c)).filter((p): p is StatsPark => !!p && !!p.latitude && !!p.longitude)
      .map(p => ({ code: p.park_code, lat: parseFloat(p.latitude!), lng: parseFloat(p.longitude!) }));
    let span: { miles: number; a: string; b: string } | null = null;
    for (let i = 0; i < located.length; i++) {
      for (let j = i + 1; j < located.length; j++) {
        const m = miles(located[i], located[j]);
        if (!span || m > span.miles) span = { miles: m, a: located[i].code, b: located[j].code };
      }
    }
    const topTen = MOST_VISITED.filter(c => parkCodes.has(c)).length;
    const totalDays = dated.reduce((s, v) => s + dayCount(v.visited_date, v.end_date), 0);
    const totalNP = parks.filter(p => p.is_national_park).length || NATIONAL_PARK_COUNT;

    const facts: Fact[] = [];
    if (span && span.miles > 50) facts.push({ icon: 'navigate-outline', text: `Your parks span ${fmtMilesLong(span.miles, distanceUnit)}, from ${nameOf(span.a)} to ${nameOf(span.b)}.` });
    if (topTen > 0) facts.push({ icon: 'people-outline', text: `You've seen ${topTen} of the 10 busiest national parks.` });
    if (totalDays > 1 && !totals.includes('days')) facts.push({ icon: 'sunny-outline', text: `That's ${totalDays} days in the parks.` });
    if (npCodes.length) facts.push({ icon: 'flag-outline', text: `You're ${Math.round((npCodes.length / totalNP) * 100)}% of the way to all ${totalNP}.` });

    return {
      totals: {
        parks: { label: 'Parks', value: `${npCodes.length}`, of: `/${totalNP}` },
        areas: { label: 'Areas', value: `${parkCodes.size}` },
        states: { label: 'States', value: `${states.size}` },
        visits: { label: 'Visits', value: `${dated.length}` },
        days: { label: 'Days in parks', value: `${totalDays}` },
      } as Record<TotalKey, { label: string; value: string; of?: string }>,
      yearList, months, busiestMonth, favSeason: favSeason && favSeason[1] > 0 ? favSeason[0] : null,
      highlights: dated.length === 0 ? EMPTY_HIGHLIGHTS : [
        ...(large ? [{ label: 'First stamp', value: `${nameOf(dated[0].park_code)}, ${fmtDate(dated[0].visited_date)}` }] : []),
        ...(large && dated.length > 1 ? [{ label: 'Latest', value: `${nameOf(dated[dated.length - 1].park_code)}, ${fmtDate(dated[dated.length - 1].visited_date)}` }] : []),
        ...(most && most[1] > 1 ? [{ label: 'Most visited', value: `${nameOf(most[0])}, ${most[1]} times` }] : []),
        ...(longest && longest.days > 1 ? [{ label: 'Longest trip', value: `${longest.days} days in ${nameOf(longest.v.park_code)}` }] : []),
        ...(avgRating ? [{ label: 'Average rating', value: `${avgRating.toFixed(1)} of 5` }] : []),
        ...(states.size ? [{ label: 'States', value: [...states].map(s => fullStateName(s)).sort().slice(0, 6).join(', ') + (states.size > 6 ? ` and ${states.size - 6} more` : '') }] : []),
      ],
      regions: regions.size ? [...regions.entries()].sort((a, b) => b[1] - a[1]) : EMPTY_REGIONS,
      facts,
      empty: dated.length === 0,
    };
  }, [visits, parks, distanceUnit, totals, large]);

  // ── On ParkQuest: ranks, firsts and your rarest stamp ──
  const shownRanks = (ranks?.ranks ?? []).filter(r => rankText(r));
  // Firsts and the rarest stamp: a line each with its icon, under the ranks.
  const rankFacts: Fact[] = [];
  if (ranks?.firstsCount) {
    const names = ranks.firsts.map(f => shortPark(f.name));
    const more = ranks.firstsCount - names.length;
    const list = more > 0
      ? `${names.join(', ')} and ${more} more`
      : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    rankFacts.push({ icon: 'trophy-outline', text: `You were the first on ParkQuest to stamp ${list}.` });
  }
  if (ranks?.rarest) {
    const { name, explorers } = ranks.rarest;
    rankFacts.push({
      icon: 'diamond-outline',
      text: `Your rarest stamp is ${shortPark(name)}. ${
        explorers <= 1 ? 'Only you have it.'
          : explorers === 2 ? 'You and one other explorer have it.'
          : `Only ${explorers} explorers have it.`}`,
    });
  }
  // One card (Dan, Dec 11): a row per rank, what it ranks on the left and
  // where you stand on the right, then the firsts and rarest stamp lines.
  const rankCard = ranks && (shownRanks.length > 0 || rankFacts.length > 0 || ranks.ranks.length > 0) ? (
    <View style={card}>
      <Text style={styles.cardTitle}>On ParkQuest</Text>
      {shownRanks.length > 0 ? (
        <View>
          {shownRanks.map((r, i) => {
            const [one, many] = RANK_UNITS[r.metric];
            return (
              <View key={r.metric} style={[styles.line, i > 0 && [styles.lineSep, sepTop]]}>
                <Text style={styles.lineLabel}>{RANK_LABELS[r.metric]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lineValue}>{rankText(r)}</Text>
                  {r.toNext ? (
                    <Text style={styles.rankNext}>{r.toNext} more {r.toNext === 1 ? one : many} to move up</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : ranks.ranks.length > 0 ? (
        <Text style={styles.cardFoot}>Log a few more parks to climb the ranks.</Text>
      ) : null}
      {rankFacts.length > 0 && (
        <View style={[styles.factList, (shownRanks.length > 0 || ranks.ranks.length > 0) && [styles.factListSep, sepTop]]}>
          {rankFacts.map(f => <FactLine key={f.icon} fact={f} color={T.primary} />)}
        </View>
      )}
    </View>
  ) : null;

  const monthMax = Math.max(1, ...stats.months);
  const regionMax = Math.max(1, ...stats.regions.map(r => r[1]));

  return (
      <View style={styles.column}>
        {totals.length > 0 && (
          <View style={[styles.strip, { borderColor: hair }, paperBg, large && styles.stripLarge]}>
            {totals.map(k => stats.totals[k]).map((t, i) => (
              <View key={t.label} style={large ? [styles.stripRow, i > 0 && [styles.lineSep, sepTop]] : [styles.stripCell, i > 0 && [styles.stripSep, { borderLeftColor: hair }]]}>
                <Text style={[styles.stripLabel, large && { flex: 1 }]} numberOfLines={large ? 2 : 1}>{t.label}</Text>
                <Text style={styles.stripValue}>
                  {t.value}{t.of ? <Text style={styles.stripOf}>{t.of}</Text> : null}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* With no visits yet, the cards still show, empty, under this line
            (tester, Dec 18: the page was a long blank scroll). */}
        {stats.empty && <Text style={styles.empty}>Log a visit and your stats start here.</Text>}
        {(
          <>
            {stats.facts.length > 0 && (
              <View style={[card, styles.factList]}>
                {stats.facts.map(f => <FactLine key={f.icon} fact={f} color={T.primary} />)}
              </View>
            )}

            <View style={card}>
              <Text style={styles.cardTitle}>Parks by year</Text>
              <YearBars years={stats.yearList} color={T.primary} />
            </View>

            <View style={card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>By month</Text>
                {stats.busiestMonth >= 0 && (
                  <Text style={[styles.cardNote, { color: T.primary }]}>Most in {MONTH_NAMES[stats.busiestMonth]}</Text>
                )}
              </View>
              <View style={styles.bars}>
                {stats.months.map((n, i) => (
                  <View key={i} style={styles.barCol}>
                    {/* Each month's count over its bar, as on By year (Dan, Dec 18). */}
                    <Text style={styles.barCount} numberOfLines={1}>{n || ''}</Text>
                    <View style={[styles.bar, { height: Math.max(4, (n / monthMax) * BAR_MAX), backgroundColor: n ? T.primary : C.surfaceAlt }]} />
                    <Text style={styles.barLabel}>{MONTH_LETTERS[i]}</Text>
                  </View>
                ))}
              </View>
              {stats.favSeason && <Text style={styles.cardFoot}>Your favorite season is {stats.favSeason.toLowerCase()}.</Text>}
            </View>

            {rankCard}

            <View style={card}>
              <Text style={styles.cardTitle}>Highlights</Text>
              {stats.highlights.map((h, i) => (
                <View key={h.label} style={[styles.line, i > 0 && [styles.lineSep, sepTop]]}>
                  <Text style={styles.lineLabel}>{h.label}</Text>
                  <Text style={styles.lineValue}>{h.value}</Text>
                </View>
              ))}
            </View>

            {stats.regions.length > 0 && (
              <View style={card}>
                <Text style={styles.cardTitle}>Regions</Text>
                {stats.regions.map(([name, n]) => (
                  <View key={name} style={styles.regionRow}>
                    <Text style={styles.regionName}>{name}</Text>
                    <View style={styles.regionTrack}>
                      <View style={[styles.regionFill, { width: `${(n / regionMax) * 100}%`, backgroundColor: T.primary }]} />
                    </View>
                    <Text style={styles.regionCount}>{n}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </View>
  );
}

/** A fact as a sentence with its icon in front. */
function FactLine({ fact, color }: { fact: Fact; color: string }) {
  return (
    <View style={styles.factRow}>
      <Ionicons name={fact.icon} size={20} color={color} />
      {/* The text in its own flex View: as a flex: 1 Text, iOS could drop
          its last line (Dan, Dec 18: the firsts lost "and 1 more."). */}
      <View style={styles.factBody}>
        <Text style={styles.fact}>{fact.text}</Text>
      </View>
    </View>
  );
}

const YEAR_GAP = 5;

// Parks by year: every year from your first, oldest on the left. When they
// don't fit, the chart scrolls sideways and opens on the latest years, with
// the earlier ones a swipe to the left. It runs to the card's edges, so
// bars slide under them instead of stopping short.
function YearBars({ years, color }: { years: { year: number; n: number }[]; color: string }) {
  const ref = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...years.map(y => y.n));
  const inner = width - 32;
  const col = Math.min(48, Math.max(30, (inner - YEAR_GAP * (years.length - 1)) / Math.max(1, years.length)));
  return (
    <View style={styles.yearScroller} onLayout={e => { const w = e.nativeEvent.layout.width; if (w !== width) setWidth(w); }}>
      {width > 0 && (
        <ScrollView
          ref={ref}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.yearContent, { minWidth: width }]}
          onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}
        >
          {years.map(y => (
            <View key={y.year} style={[styles.yearCol, { width: col }]}>
              <Text style={styles.barCount}>{y.n || ''}</Text>
              <View style={[styles.bar, { height: Math.max(4, (y.n / max) * BAR_MAX), backgroundColor: y.n ? color : C.surfaceAlt }]} />
              <Text style={styles.barLabel}>{`'${String(y.year).slice(2)}`}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 12 },
  // The totals sit centered in their cells (Dan, Dec 11), so a "28/65"
  // has room on both sides instead of running into the next divider.
  strip: {
    flexDirection: 'row', borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline, paddingVertical: 14, paddingHorizontal: 2,
  },
  // At the accessibility text sizes: a row each, name then number.
  stripLarge: { flexDirection: 'column', paddingVertical: 4, paddingHorizontal: 14 },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  stripCell: { flex: 1, paddingHorizontal: 4, gap: 3, alignItems: 'center' },
  stripSep: { borderLeftWidth: 0.5, borderLeftColor: C.hairline },
  stripLabel: { fontSize: 12.5, fontWeight: '600', color: C.inkMute },
  stripValue: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: C.ink },
  stripOf: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  empty: { fontSize: 16, color: C.inkMute, textAlign: 'center', paddingVertical: 8 },
  card: {
    borderRadius: 18, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 16, gap: 10,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  cardNote: { fontSize: 14, fontWeight: '700' },
  cardFoot: { fontSize: 14, color: C.inkSoft },
  // Facts: a sentence a line, each with its icon in front.
  factList: { gap: 12 },
  factListSep: { borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 12 },
  // The icon centered on the text however many lines it takes (Dan, Dec 18).
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  factBody: { flex: 1, minWidth: 0 },
  fact: { fontSize: 16, lineHeight: 22, color: C.ink },
  yearScroller: { marginHorizontal: -16, minHeight: BAR_MAX + 34 },
  yearContent: { paddingHorizontal: 16, gap: YEAR_GAP, alignItems: 'flex-end', justifyContent: 'center' },
  yearCol: { alignItems: 'center', gap: 4 },
  bars:{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 5, minHeight: BAR_MAX + 34 },
  barCol: { flex: 1, maxWidth: 48, alignItems: 'center', gap: 4 },
  barCount: { fontSize: 12, fontWeight: '700', color: C.inkSoft, minHeight: 15 },
  bar: { width: '100%', borderRadius: 6 },
  barLabel: { fontSize: 11, fontWeight: '600', color: C.inkMute },
  line: { flexDirection: 'row', gap: 12, paddingVertical: 10 },
  lineSep: { borderTopWidth: 0.5, borderTopColor: C.hairline },
  lineLabel: { width: 112, fontSize: 15, color: C.inkMute },
  lineValue: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  rankNext: { fontSize: 13, color: C.inkMute, marginTop: 2 },
  regionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Wide enough for Pacific Northwest; a longer name wraps instead of being cut off.
  regionName: { width: 148, fontSize: 15, color: C.ink },
  regionTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.surfaceAlt, overflow: 'hidden' },
  regionFill: { height: '100%', borderRadius: 4 },
  regionCount: { width: 26, textAlign: 'right', fontSize: 14, fontWeight: '700', color: C.ink },
});
