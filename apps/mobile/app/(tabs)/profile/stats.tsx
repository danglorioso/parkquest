import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@clerk/clerk-expo';
import type { RankMetric, StatRank, StatsRanks } from '@parkquest/types';
import { getParks, getStatsRanks, getVisits, type ParkDetail, type VisitEntry } from '@/lib/api';
import { STATIC as C, useColors } from '@/lib/palette';
import { dayCount, fmtDate } from '@/lib/dates';
import { fullStateName } from '@/lib/stateNames';
import { useTabBarSpace } from '@/lib/tabBar';
import { YOU_COLUMN } from '@/lib/responsive';
import { MOST_VISITED } from '@/lib/mostVisited';

// Your stats (v3 redesign; Dan, Dec 5): what tapping the passport card on You
// opens, in place of the expanded passport (its stamps already sit on You).
// Everything is worked out here from your visits and the park list: totals,
// parks by year and by month, highlights, regions and a few fun facts. How
// you rank among explorers comes from /api/stats/ranks, which never says how
// many explorers there are.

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


const RANK_LABELS: Record<RankMetric, string> = {
  parks: 'National Parks', areas: 'Park Areas', states: 'States',
  visits: 'Visits', days: 'Days in parks', badges: 'Badges',
};
const ORDINALS = ['', '1st', '2nd', '3rd'];

/** "Tied for 2nd", "Top 10%", or null when it isn't worth showing. */
function rankText(r: StatRank) {
  if (r.place) return `${r.tied ? 'Tied for ' : ''}${ORDINALS[r.place]}`;
  if (r.topPercent) return `Top ${r.topPercent}%`;
  return null;
}

type IconName = ComponentProps<typeof Ionicons>['name'];
/** A number with a few words under it, e.g. "34" / "days in the parks". */
type Fact = { icon: IconName; value: string; label: string };

const SEASONS =['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Fall', 'Fall', 'Fall', 'Winter'];

function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// "Zion National Park" → "Zion", "… National Historical Park" → "…", etc.
const shortPark = (name: string) => name.replace(
  /\s+National(\s+and\s+State)?\s+(Parks?|Historical Parks?|Historic Sites?|Monument|Preserve|Recreation Area|Seashore|Lakeshore|Memorial|Battlefield|River|Parkway)(\s+(&|and)\s+Preserve)?$/i, '');

export default function StatsScreen() {
  const T = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const tabBarSpace = useTabBarSpace();
  const [visits, setVisits] = useState<VisitEntry[] | null>(null);
  const [parks, setParks] = useState<ParkDetail[] | null>(null);
  const [ranks, setRanks] = useState<StatsRanks | null>(null);

  useEffect(() => {
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) return;
      // Ranks load on their own; the page doesn't wait for them.
      getStatsRanks(tok).then(setRanks).catch(() => {});
      const [v, p] = await Promise.allSettled([getVisits(tok), getParks(tok)]);
      setVisits(v.status === 'fulfilled' ? v.value : []);
      setParks(p.status === 'fulfilled' ? p.value : []);
    })();
  }, []);

  const stats = useMemo(() => {
    if (!visits || !parks) return null;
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
    const located = [...parkCodes].map(c => byCode.get(c)).filter((p): p is ParkDetail => !!p && !!p.latitude && !!p.longitude)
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
    const totalNP = parks.filter(p => p.is_national_park).length || 64;

    const facts: Fact[] = [];
    if (span && span.miles > 50) facts.push({ icon: 'navigate-outline', value: Math.round(span.miles).toLocaleString(), label: `miles from ${nameOf(span.a)} to ${nameOf(span.b)}` });
    if (topTen > 0) facts.push({ icon: 'people-outline', value: `${topTen} of 10`, label: 'busiest National Parks' });
    if (totalDays > 1) facts.push({ icon: 'sunny-outline', value: `${totalDays}`, label: 'days in the parks' });
    if (npCodes.length) facts.push({ icon: 'flag-outline', value: `${Math.round((npCodes.length / totalNP) * 100)}%`, label: `of the way to all ${totalNP}` });

    return {
      totals: [
        { label: 'Parks', value: `${npCodes.length}`, of: `/${totalNP}` },
        { label: 'Areas', value: `${parkCodes.size}` },
        { label: 'States', value: `${states.size}` },
        { label: 'Visits', value: `${dated.length}` },
      ],
      yearList, months, busiestMonth, favSeason: favSeason && favSeason[1] > 0 ? favSeason[0] : null,
      highlights: [
        ...(dated[0] ? [{ label: 'First stamp', value: `${nameOf(dated[0].park_code)}, ${fmtDate(dated[0].visited_date)}` }] : []),
        ...(dated.length > 1 ? [{ label: 'Latest', value: `${nameOf(dated[dated.length - 1].park_code)}, ${fmtDate(dated[dated.length - 1].visited_date)}` }] : []),
        ...(most && most[1] > 1 ? [{ label: 'Most visited', value: `${nameOf(most[0])}, ${most[1]} times` }] : []),
        ...(longest && longest.days > 1 ? [{ label: 'Longest trip', value: `${longest.days} days in ${nameOf(longest.v.park_code)}` }] : []),
        ...(avgRating ? [{ label: 'Average rating', value: `${avgRating.toFixed(1)} of 5` }] : []),
        ...(states.size ? [{ label: 'States', value: [...states].map(s => fullStateName(s)).sort().slice(0, 6).join(', ') + (states.size > 6 ? ` and ${states.size - 6} more` : '') }] : []),
      ],
      regions: [...regions.entries()].sort((a, b) => b[1] - a[1]),
      facts,
      empty: dated.length === 0,
    };
  }, [visits, parks]);

  if (!stats) {
    return <View style={styles.center}><ActivityIndicator color={C.inkMute} /></View>;
  }

  // ── On ParkQuest: ranks, firsts and your rarest stamp ──
  const shownRanks = (ranks?.ranks ?? []).filter(r => rankText(r));
  // Firsts and the rarest stamp: a title and a line each, under the ranks.
  const rankFacts: { icon: IconName; title: string; text: string }[] = [];
  if (ranks?.firstsCount) {
    const names = ranks.firsts.map(f => shortPark(f.name));
    const more = ranks.firstsCount - names.length;
    const list = more > 0
      ? `${names.join(', ')} and ${more} more`
      : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    rankFacts.push({ icon: 'trophy-outline', title: 'First on ParkQuest to stamp', text: list });
  }
  if (ranks?.rarest) {
    const { name, explorers } = ranks.rarest;
    rankFacts.push({
      icon: 'diamond-outline',
      title: 'Your rarest stamp',
      text: `${shortPark(name)}. ${
        explorers <= 1 ? 'Only you have it.'
          : explorers === 2 ? 'You and one other explorer have it.'
          : `Only ${explorers} explorers have it.`}`,
    });
  }
  // Two columns of tiles: the rank big and centered, what it ranks under it.
  const rankSection = ranks && (shownRanks.length > 0 || rankFacts.length > 0 || ranks.ranks.length > 0) ? (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>On ParkQuest</Text>
      {shownRanks.length > 0 ? (
        <View style={styles.grid}>
          {shownRanks.map(r => (
            <View key={r.metric} style={[styles.tile, styles.rankTile]}>
              <Text style={[styles.rankBig, { color: T.primary }]} numberOfLines={1} adjustsFontSizeToFit>{rankText(r)}</Text>
              <Text style={styles.rankLabel} numberOfLines={1}>{RANK_LABELS[r.metric]}</Text>
              {r.toNext ? <Text style={styles.rankNext}>{r.toNext} more to move up</Text> : null}
            </View>
          ))}
        </View>
      ) : ranks.ranks.length > 0 ? (
        <Text style={styles.cardFoot}>Log a few more parks to climb the ranks.</Text>
      ) : null}
      {rankFacts.map(f => (
        <View key={f.icon} style={[styles.tile, styles.wideTile]}>
          <Ionicons name={f.icon} size={20} color={T.primary} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.wideTitle}>{f.title}</Text>
            <Text style={styles.wideText}>{f.text}</Text>
          </View>
        </View>
      ))}
    </View>
  ) : null;

  const monthMax = Math.max(1, ...stats.months);
  const regionMax = Math.max(1, ...stats.regions.map(r => r[1]));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace + 24 }]}>
      <View style={styles.column}>
        <View style={styles.strip}>
          {stats.totals.map((t, i) => (
            <View key={t.label} style={[styles.stripCell, i > 0 && styles.stripSep]}>
              <Text style={styles.stripLabel} numberOfLines={1}>{t.label}</Text>
              <Text style={styles.stripValue}>
                {t.value}{t.of ? <Text style={styles.stripOf}>{t.of}</Text> : null}
              </Text>
            </View>
          ))}
        </View>

        {stats.empty ? (
          <Text style={styles.empty}>Log a visit and your stats start here.</Text>
        ) : (
          <>
            {stats.facts.length > 0 && (
              <View style={styles.grid}>
                {stats.facts.map(f => (
                  <View key={f.icon} style={styles.tile}>
                    <Ionicons name={f.icon} size={20} color={T.primary} style={{ marginBottom: 6 }} />
                    <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{f.value}</Text>
                    <Text style={styles.tileLabel}>{f.label}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Parks by year</Text>
              <YearBars years={stats.yearList} color={T.primary} />
            </View>

            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>By month</Text>
                {stats.busiestMonth >= 0 && (
                  <Text style={[styles.cardNote, { color: T.primary }]}>Most in {MONTH_NAMES[stats.busiestMonth]}</Text>
                )}
              </View>
              <View style={styles.bars}>
                {stats.months.map((n, i) => (
                  <View key={i} style={styles.barCol}>
                    <View style={[styles.bar, { height: Math.max(4, (n / monthMax) * BAR_MAX), backgroundColor: n ? T.primary : C.surfaceAlt }]} />
                    <Text style={styles.barLabel}>{MONTH_LETTERS[i]}</Text>
                  </View>
                ))}
              </View>
              {stats.favSeason && <Text style={styles.cardFoot}>Your favorite season is {stats.favSeason.toLowerCase()}.</Text>}
            </View>

            {rankSection}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Highlights</Text>
              {stats.highlights.map((h, i) => (
                <View key={h.label} style={[styles.line, i > 0 && styles.lineSep]}>
                  <Text style={styles.lineLabel}>{h.label}</Text>
                  <Text style={styles.lineValue}>{h.value}</Text>
                </View>
              ))}
            </View>

            {stats.regions.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Regions</Text>
                {stats.regions.map(([name, n]) => (
                  <View key={name} style={styles.regionRow}>
                    <Text style={styles.regionName} numberOfLines={1}>{name}</Text>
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
    </ScrollView>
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
  screen: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  content: { paddingTop: 12 },
  column: { width: '100%', maxWidth: YOU_COLUMN, alignSelf: 'center', paddingHorizontal: 16, gap: 12 },
  // Every block's text starts 16 in from its edge (Dan, Dec 11): the strip's
  // 6 plus a cell's 10, the tiles' and cards' own 16.
  strip: {
    flexDirection: 'row', borderRadius: 18, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline, paddingVertical: 14, paddingHorizontal: 6,
  },
  stripCell: { flex: 1, paddingHorizontal: 10, gap: 3 },
  stripSep: { borderLeftWidth: 0.5, borderLeftColor: C.hairline },
  stripLabel: { fontSize: 12.5, fontWeight: '600', color: C.inkMute },
  stripValue: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: C.ink },
  stripOf: { fontSize: 13, fontWeight: '600', color: C.inkMute },
  empty: { fontSize: 16, color: C.inkMute, textAlign: 'center', paddingVertical: 40 },
  card: {
    borderRadius: 18, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 16, gap: 10,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  cardNote: { fontSize: 14, fontWeight: '700' },
  cardFoot: { fontSize: 14, color: C.inkSoft },
  // Tiles, two to a row; an odd one out takes the whole row.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1, flexBasis: '40%', borderRadius: 16, backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline, paddingVertical: 14, paddingHorizontal: 16,
  },
  tileValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  tileLabel: { fontSize: 14, lineHeight: 18, color: C.inkSoft, marginTop: 1 },
  section: { gap: 10, marginTop: 6 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: C.ink, paddingHorizontal: 2 },
  rankTile: { alignItems: 'center', paddingVertical: 18, paddingHorizontal: 10 },
  rankBig: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center' },
  rankLabel: { fontSize: 15, fontWeight: '600', color: C.ink, marginTop: 2, textAlign: 'center' },
  wideTile: { flexBasis: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  wideTitle: { fontSize: 14, color: C.inkMute },
  wideText: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: C.ink },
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
  rankNext: { fontSize: 13, color: C.inkMute, marginTop: 3, textAlign: 'center' },
  regionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  regionName: { width: 132, fontSize: 15, color: C.ink },
  regionTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.surfaceAlt, overflow: 'hidden' },
  regionFill: { height: '100%', borderRadius: 4 },
  regionCount: { width: 26, textAlign: 'right', fontSize: 14, fontWeight: '700', color: C.ink },
});
