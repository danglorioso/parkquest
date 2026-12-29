import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, TouchableOpacity, View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import { useContentWidth } from '@/lib/tabBar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { filterStamps, shortParkName, stampFilterOptions, type StampFilter } from '@parkquest/types';
import { StampFilterPills } from '@/components/StampFilterPills';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { EmptyState } from '@/components/EmptyState';
import {
  JournalEntryCard, JournalSkeletonCard, confirmDeleteJournalEntry, type JournalEntry,
} from '@/components/JournalEntryCard';
import { BadgesPanel, type BadgeCellData } from '@/components/BadgeCell';
import { GlassButton } from '@/components/GlassButton';
import { ParkFiltersSheet } from '@/components/ParkFiltersSheet';
import { STATIC as C, useColors } from '@/lib/palette';
import { YOU_COLUMN, useLargeText } from '@/lib/responsive';
import { PARK_TYPES } from '@/lib/parkTypes';
import { REGIONS, regionsOf } from '@/lib/regions';
import { fullStateName } from '@/lib/stateNames';
import { byLoggedDate, byVisitDate, type JournalSort } from '@/lib/journalSort';
import { WaitingVisits } from '@/components/WaitingVisits';

// The You page's Stamps · Journal · Badges switcher (v2.1 redesign). Plans
// joins it once it has its own session.

export type YouTab = 'stamps' | 'journal' | 'badges';

export interface YouStamp {
  park_code: string;
  name: string;
  states: string;
  visited_date: string;
  is_national_park: boolean;
}

type Visit = JournalEntry & { is_national_park?: boolean; designation?: string | null };

const H_PAD = 16;
const YEAR_COL = 54;
const YEAR_GAP = 12;
const STAMP = 70;
const JOURNAL_PREVIEW = 20;

// ── Journal search and filters ───────────────────────────────────────────────
// A search box and a Filters button over the journal (Dan, Dec 24), like
// Explore's All parks but only what tells visits apart: park type, year and
// region. Every entry is a visit, so there's no Show (status), and activities
// and topics describe parks, not visits.

const allTypeKeys = () => new Set(PARK_TYPES.map(t => t.key));
// The year as written, not through Date, which can turn Jan 1 into Dec 31.
const yearOf = (v: Visit) => (v.visited_date ?? '').slice(0, 4);
// An older API leaves designation out; those visits only match National Parks.
const typeOf = (v: Visit) => PARK_TYPES.find(t => t.match(v))?.key;

function matchesQuery(v: Visit, q: string) {
  return [
    v.park_name ?? v.park_code, v.park_code, fullStateName(v.states),
    v.title, v.notes, v.highlight, ...(v.companions ?? []),
  ].some(f => (f ?? '').toLowerCase().includes(q));
}

interface JournalFilterState {
  query: string;
  types: Set<string>;
  /** First and last year, both included; null is every year. */
  years: [number, number] | null;
  regions: string[];
}

const NO_FILTERS = (): JournalFilterState => ({ query: '', types: allTypeKeys(), years: null, regions: [] });
const yearsLabel = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}–${b}`);

function filterJournal(entries: Visit[], f: JournalFilterState): Visit[] {
  const q = f.query.trim().toLowerCase();
  const allTypes = f.types.size === PARK_TYPES.length;
  return entries.filter(v => {
    if (!allTypes) { const k = typeOf(v); if (!k || !f.types.has(k)) return false; }
    if (f.years) { const y = Number(yearOf(v)); if (!(y >= f.years[0] && y <= f.years[1])) return false; }
    if (f.regions.length && !regionsOf(v.states).some(r => f.regions.includes(r))) return false;
    return !q || matchesQuery(v, q);
  });
}

function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { primary } = useColors();
  return (
    <View style={[styles.activeChip, { borderColor: primary }]}>
      <Text style={[styles.activeChipText, { color: primary }]} numberOfLines={1}>{label}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onRemove} hitSlop={6} accessibilityLabel={`Remove ${label}`}>
        <Ionicons name="close" size={11} color={primary} />
      </TouchableOpacity>
    </View>
  );
}

const SORTS: { id: JournalSort; title: string }[] = [
  { id: 'visited', title: 'Visit date' },
  { id: 'logged', title: 'Date logged' },
];

function JournalFilterBar({ entries, filters, onChange, sort, onSort, onSearchFocus }: {
  entries: Visit[];
  filters: JournalFilterState;
  onChange: (f: JournalFilterState) => void;
  sort: JournalSort;
  onSort: (s: JournalSort) => void;
  /** The search box got focus; its top on screen, so the page can scroll it up. */
  onSearchFocus?: (windowY: number) => void;
}) {
  const { primary, accent } = useColors();
  const rowRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const { types, years, regions } = filters;
  const set = (patch: Partial<JournalFilterState>) => onChange({ ...filters, ...patch });

  const typeCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of entries) { const k = typeOf(e); if (k) c[k] = (c[k] ?? 0) + 1; }
    return c;
  }, [entries]);
  // The year line runs from the first visit's year to the last's.
  const yearSpan = useMemo(() => {
    const counts: Record<number, number> = {};
    let min = Infinity, max = -Infinity;
    for (const e of entries) {
      const y = Number(yearOf(e));
      if (!y) continue;
      counts[y] = (counts[y] ?? 0) + 1;
      min = Math.min(min, y); max = Math.max(max, y);
    }
    return Number.isFinite(min) ? { min, max, counts } : undefined;
  }, [entries]);
  const regionCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of entries) for (const r of regionsOf(e.states)) c[r] = (c[r] ?? 0) + 1;
    return c;
  }, [entries]);
  // Only regions you've been to, plus any still picked.
  const regionList = REGIONS.map(r => r.label).filter(l => regionCounts[l] || regions.includes(l));

  const allTypes = types.size === PARK_TYPES.length;
  const typeLabel = types.size === 0
    ? 'No park types'
    : types.size === 1
      ? (PARK_TYPES.find(t => types.has(t.key))?.label ?? '1 park type')
      : `${types.size} park types`;
  const activeCount = (allTypes ? 0 : 1) + (years ? 1 : 0) + regions.length;
  const hasFilter = activeCount > 0;
  const reset = () => onChange({ ...NO_FILTERS(), query: filters.query });

  return (
    <View style={styles.journalBar}>
      <View style={styles.journalBarRow} ref={rowRef} collapsable={false}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={C.inkMute} />
          <TextInput
            value={filters.query}
            onChangeText={query => set({ query })}
            placeholder="Search your visits"
            placeholderTextColor={C.inkMute}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onFocus={() => rowRef.current?.measureInWindow((_x, y) => onSearchFocus?.(y))}
            clearButtonMode="while-editing"
            accessibilityLabel="Search your visits"
          />
        </View>
        <MenuView
          title="Sort by"
          onPressAction={({ nativeEvent }) => onSort(nativeEvent.event as JournalSort)}
          actions={SORTS.map(s => ({ ...s, state: sort === s.id ? 'on' as const : 'off' as const }))}
        >
          <GlassButton
            style={styles.filterPill}
            radius={FILTER_PILL_H / 2}
            accessibilityRole="button"
            accessibilityLabel={`Sort, ${sort === 'logged' ? 'date logged' : 'visit date'}`}
            accessibilityHint="Choose visit date or date logged"
          >
            <View style={styles.filterIcon}>
              <Ionicons name="swap-vertical-outline" size={19} color={C.inkSoft} />
            </View>
          </GlassButton>
        </MenuView>
        {/* The Filters button, as on Explore's All parks: tinted with a
            count while any filter is on. */}
        <GlassButton
          style={[styles.filterPill, hasFilter && { backgroundColor: primary, borderColor: primary }]}
          radius={FILTER_PILL_H / 2}
          tintColor={hasFilter ? primary : undefined}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={hasFilter ? `Filters, ${activeCount} on` : 'Filters'}
        >
          <View style={styles.filterIcon}>
            <Ionicons name="options-outline" size={19} color={hasFilter ? C.onPrimary : C.inkSoft} />
          </View>
          {hasFilter && (
            <View style={styles.filterBadge}>
              <Text style={[styles.filterBadgeText, { color: primary }]}>{activeCount}</Text>
            </View>
          )}
        </GlassButton>
      </View>

      {/* What's on, each removable here without opening the sheet. */}
      {hasFilter && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 8 }}
          contentContainerStyle={{ gap: 6, paddingHorizontal: 2, alignItems: 'center' }}
        >
          {!allTypes && <ActiveChip label={typeLabel} onRemove={() => set({ types: allTypeKeys() })} />}
          {years && <ActiveChip label={yearsLabel(years)} onRemove={() => set({ years: null })} />}
          {regions.map(r => (
            <ActiveChip key={r} label={r} onRemove={() => set({ regions: regions.filter(x => x !== r) })} />
          ))}
          <TouchableOpacity onPress={reset} activeOpacity={0.7} style={styles.pillReset} accessibilityRole="button">
            <Text style={[styles.pillResetText, { color: accent }]}>Reset</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {open && (
        <ParkFiltersSheet
          onClose={() => setOpen(false)}
          showParkTypes
          enabledParkTypes={types}
          parkTypeCounts={typeCounts}
          onToggleParkType={k => {
            const next = new Set(types);
            if (next.has(k)) next.delete(k); else next.add(k);
            set({ types: next });
          }}
          onToggleAllParkTypes={() => set({ types: allTypes ? new Set() : allTypeKeys() })}
          yearSpan={yearSpan}
          yearRange={years}
          onYearRange={r => set({ years: r })}
          regions={regionList}
          regionCounts={regionCounts}
          pickedRegions={regions}
          onToggleRegion={r => set({ regions: regions.includes(r) ? regions.filter(x => x !== r) : [...regions, r] })}
          onClearRegions={() => set({ regions: [] })}
          hasFilter={hasFilter}
          onReset={reset}
        />
      )}
    </View>
  );
}

// One stamp per park, from its first visit. Visits from an older API
// without is_national_park count as National Parks rather than vanishing.
export function stampsFromVisits(visits: Visit[]): YouStamp[] {
  const first = new Map<string, Visit>();
  for (const v of visits) {
    if (v.is_bucket_list || !v.visited_date) continue;
    const cur = first.get(v.park_code);
    if (!cur || v.visited_date.localeCompare(cur.visited_date ?? '') < 0) first.set(v.park_code, v);
  }
  return [...first.values()].map(v => ({
    park_code: v.park_code,
    name: v.park_name ?? v.park_code,
    states: v.states ?? '',
    visited_date: v.visited_date!,
    is_national_park: v.is_national_park !== false,
  }));
}

// Up to five stamps a row in the iPad's wide right column, each at least this
// wide; three elsewhere.
const WIDE_CELL_MIN = 96;

function StampYears({ stamps, width, wide, mixed, onOpen }: {
  stamps: YouStamp[];
  /** Both kinds are showing: the other areas' names go quiet, so the National Parks stand out. */
  mixed: boolean;
  width: number;
  wide: boolean;
  onOpen: (s: YouStamp) => void;
}) {
  const isDark = useColorScheme() === 'dark';
  // At the accessibility text sizes the year goes above its stamps (a 54pt
  // column split "2026" in two), two to a row so their names fit.
  const large = useLargeText();
  const free = width - H_PAD * 2 - (large ? 0 : YEAR_COL + YEAR_GAP);
  const perRow = large ? 2 : wide ? Math.max(3, Math.min(5, Math.floor(free / WIDE_CELL_MIN))) : 3;
  const cellW = (free - 6 * (perRow - 1)) / perRow;

  // Newest year first; within a year, in the order they were stamped.
  const years = useMemo(() => {
    const byYear = new Map<number, YouStamp[]>();
    for (const s of stamps) {
      const y = new Date(s.visited_date).getFullYear();
      byYear.set(y, [...(byYear.get(y) ?? []), s]);
    }
    return [...byYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, list]) => ({
        year,
        stamps: list.sort((a, b) => a.visited_date.localeCompare(b.visited_date)),
      }));
  }, [stamps]);

  return (
    <View>
      {years.map(({ year, stamps: list }) => (
        <View key={year} style={[styles.yearRow, large && styles.yearRowStacked]}>
          <View style={[styles.yearCol, large && styles.yearColStacked]}>
            <Text style={styles.year} accessibilityRole="header">{year}</Text>
            <Text style={styles.yearCount}>{list.length === 1 ? '1 park' : `${list.length} parks`}</Text>
          </View>
          <View style={styles.stampGrid}>
            {list.map(s => (
              <TouchableOpacity accessibilityRole="button"
                key={s.park_code}
                style={[styles.stampCell, { width: cellW }]}
                onPress={() => onOpen(s)}
                activeOpacity={0.7}
                accessibilityLabel={`${s.name} stamp, ${new Date(s.visited_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`}
              >
                <ParkStamp
                  parkCode={s.park_code}
                  name={s.name}
                  states={s.states}
                  colorIdx={stampSeed(s.park_code)}
                  size={STAMP}
                  idSuffix="-you"
                  dark={isDark}
                />
                <Text style={[styles.stampName, mixed && !s.is_national_park && styles.stampNameQuiet]} numberOfLines={large ? 3 : 2}>{shortParkName(s.name)}</Text>
                <Text style={styles.stampDate}>
                  {new Date(s.visited_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function StampsSkeleton() {
  return (
    <View style={styles.yearRow}>
      <View style={styles.yearCol}>
        <View style={[styles.skel, { width: 44, height: 18 }]} />
        <View style={[styles.skel, { width: 34, height: 10, marginTop: 5 }]} />
      </View>
      <View style={[styles.stampGrid, { justifyContent: 'space-around' }]}>
        {[0, 1, 2].map(i => (
          <View key={i} style={{ alignItems: 'center', gap: 6 }}>
            <View style={[styles.skel, { width: STAMP - 8, height: STAMP - 8, borderRadius: STAMP }]} />
            <View style={[styles.skel, { width: 56, height: 9 }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function YouTabs({
  visits, visitsLoaded, badges, badgesLoaded, getToken, onChanged, onOpenStamp, onOpenBadge, onSearchFocus, wide = false,
}: {
  visits: Visit[];
  visitsLoaded: boolean;
  badges: BadgeCellData[];
  badgesLoaded: boolean;
  getToken: () => Promise<string | null>;
  /** Something changed (an entry was deleted): reload the page's data. */
  onChanged: () => void;
  onOpenStamp: (stamp: YouStamp) => void;
  onOpenBadge: (badge: BadgeCellData) => void;
  /** The journal's search box got focus, at this top on screen. */
  onSearchFocus?: (windowY: number) => void;
  /** iPad's two-column You: the right column's whole width (from useContentWidth), not the centered You column. */
  wide?: boolean;
}) {
  const router = useRouter();
  const T = useColors();
  // The You column's width on iPad, or the right column's.
  const contentW = useContentWidth();
  const width = wide ? contentW : Math.min(contentW, YOU_COLUMN);
  const [tab, setTab] = useState<YouTab>('stamps');
  // Other screens can open a tab, e.g. Explore's "Journal" link: /profile with
  // tab=journal and a fresh `at`, so asking twice still switches.
  const { tab: askedTab, at } = useLocalSearchParams<{ tab?: string; at?: string }>();
  useEffect(() => {
    if (askedTab === 'stamps' || askedTab === 'journal' || askedTab === 'badges') setTab(askedTab);
  }, [askedTab, at]);

  const stamps = useMemo(() => stampsFromVisits(visits), [visits]);
  const [pickedStamps, setPickedStamps] = useState<StampFilter>('all');
  // Back to All if there's nothing left to pick between.
  const stampFilter = stampFilterOptions(stamps) ? pickedStamps : 'all';
  const mixedStamps = stampFilter === 'all' && stampFilterOptions(stamps) !== null;
  const shownStamps = useMemo(() => filterStamps(stamps, stampFilter), [stamps, stampFilter]);
  const [journalSort, setJournalSort] = useState<JournalSort>('visited');
  const entries = useMemo(
    () => visits
      .filter(v => !v.is_bucket_list && v.visited_date)
      .sort(journalSort === 'logged' ? byLoggedDate : byVisitDate),
    [visits, journalSort],
  );
  const [journalFilters, setJournalFilters] = useState<JournalFilterState>(NO_FILTERS);
  const shownEntries = useMemo(() => filterJournal(entries, journalFilters), [entries, journalFilters]);
  const journalFiltered = journalFilters.query.trim() !== '' || journalFilters.types.size !== PARK_TYPES.length
    || journalFilters.years !== null || journalFilters.regions.length > 0;
  // A search or filter can match more than the preview: show them 20 at a time.
  const [journalMax, setJournalMax] = useState(JOURNAL_PREVIEW);
  useEffect(() => { setJournalMax(JOURNAL_PREVIEW); }, [journalFilters, journalSort]);
  const panelW = width - H_PAD * 2;
  const skelW = (panelW - 16) / 3;

  return (
    <View style={styles.wrap}>
      <GlassScrubTabs
        segments={[
          { key: 'stamps', label: 'Stamps' },
          { key: 'journal', label: 'Journal' },
          { key: 'badges', label: 'Badges' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <View style={styles.panel}>
        {tab === 'stamps' && (
          !visitsLoaded ? (
            <StampsSkeleton />
          ) : stamps.length === 0 ? (
            <EmptyState
              icon="book-outline"
              title="No stamps yet"
              subtitle="Every park you visit gets a stamp here."
              action={{ label: 'Log a visit', onPress: () => router.push('/(modals)/log-visit' as never) }}
            />
          ) : (
            <>
              <StampFilterPills stamps={stamps} value={stampFilter} onChange={setPickedStamps} />
              <StampYears stamps={shownStamps} width={width} wide={wide} mixed={mixedStamps} onOpen={onOpenStamp} />
            </>
          )
        )}

        {/* Visits stamped with no signal, until they post (lib/outbox.ts). */}
        {tab === 'journal' && <WaitingVisits style={{ marginBottom: 16 }} />}
        {tab === 'journal' && (
          !visitsLoaded ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2].map(i => <JournalSkeletonCard key={i} />)}
            </View>
          ) : entries.length === 0 ? (
            <EmptyState
              icon="journal-outline"
              title="No visits yet"
              subtitle="Each visit you log shows up here."
              action={{ label: 'Log a visit', onPress: () => router.push('/(modals)/log-visit' as never) }}
            />
          ) : (
            <View style={{ gap: 16 }}>
              <JournalFilterBar
                entries={entries}
                filters={journalFilters}
                onChange={setJournalFilters}
                sort={journalSort}
                onSort={setJournalSort}
                onSearchFocus={onSearchFocus}
              />
              {shownEntries.length === 0 && (
                <EmptyState
                  icon="search-outline"
                  title="No visits match"
                  subtitle="Try another search, or other filters."
                  action={{ label: 'Clear search and filters', onPress: () => setJournalFilters(NO_FILTERS()) }}
                />
              )}
              {shownEntries.slice(0, journalFiltered ? journalMax : JOURNAL_PREVIEW).map(e => (
                <JournalEntryCard
                  key={e.id}
                  entry={e}
                  showLogged={journalSort === 'logged'}
                  onPress={() => router.push(`/profile/journal/${e.id}` as never)}
                  onEdit={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(e.id) } } as never)}
                  onDelete={() => confirmDeleteJournalEntry(e, getToken, onChanged)}
                />
              ))}
              {journalFiltered && shownEntries.length > journalMax && (
                <TouchableOpacity
                  style={styles.seeAll}
                  onPress={() => setJournalMax(m => m + JOURNAL_PREVIEW)}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                >
                  <Text style={[styles.seeAllText, { color: T.primary }]}>
                    {`Show ${Math.min(JOURNAL_PREVIEW, shownEntries.length - journalMax)} more`}
                  </Text>
                  <Ionicons name="chevron-down" size={15} color={T.primary} />
                </TouchableOpacity>
              )}
              {/* The full journal has more sorts, the grid view and every visit. */}
              <TouchableOpacity accessibilityRole="button"
                style={styles.seeAll}
                onPress={() => router.push({ pathname: '/profile/journal', params: journalSort === 'logged' ? { sort: 'logged' } : {} } as never)}
                activeOpacity={0.6}
              >
                <Text style={[styles.seeAllText, { color: T.primary }]}>
                  {entries.length > JOURNAL_PREVIEW ? `See all ${entries.length} visits` : 'Sort and browse visits'}
                </Text>
                <Ionicons name="chevron-forward" size={15} color={T.primary} />
              </TouchableOpacity>
            </View>
          )
        )}

        {tab === 'badges' && (
          !badgesLoaded ? (
            <View style={styles.badgeGrid}>
              {[0, 1, 2].map(i => (
                <View key={i} style={{ width: skelW, alignItems: 'center', gap: 8 }}>
                  <View style={[styles.skel, { width: 84, height: 84, borderRadius: 42 }]} />
                  <View style={[styles.skel, { width: 60, height: 10 }]} />
                </View>
              ))}
            </View>
          ) : badges.length === 0 ? (
            <EmptyState icon="ribbon-outline" title="No badges yet" subtitle="Explore parks to earn your first badge." />
          ) : (
            <BadgesPanel badges={badges} width={panelW} onOpen={onOpenBadge} />
          )
        )}
      </View>
    </View>
  );
}

const FILTER_LINE = 19;
const FILTER_PILL_V = 9;
const FILTER_PILL_H = FILTER_LINE + FILTER_PILL_V * 2;

const styles = StyleSheet.create({
  journalBar: {},
  journalBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // As tall as the Filters button beside it.
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    height: FILTER_PILL_H, borderRadius: FILTER_PILL_H / 2,
    paddingHorizontal: 14,
    backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, padding: 0 },
  // The Filters button: Explore's All parks pill, icon only.
  filterPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 9, paddingVertical: FILTER_PILL_V,
    borderRadius: FILTER_PILL_H / 2,
    backgroundColor: C.surface,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  filterIcon: { height: FILTER_LINE, width: 19, alignItems: 'center', justifyContent: 'center' },
  filterBadge: {
    minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center',
  },
  filterBadgeText: { fontSize: 13, fontWeight: '800' },
  activeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderWidth: 0.5, borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  activeChipText: { fontSize: 13, fontWeight: '600', maxWidth: 160 },
  pillReset: { paddingHorizontal: 10, paddingVertical: 6 },
  pillResetText: { fontSize: 13, fontWeight: '600' },
  wrap: {
    paddingHorizontal: H_PAD,
    paddingTop: 16,
  },
  panel: {
    paddingTop: 14,
  },
  yearRow: {
    flexDirection: 'row',
    gap: YEAR_GAP,
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: C.hairline,
  },
  yearCol: {
    width: YEAR_COL,
    paddingTop: 6,
  },
  yearRowStacked: { flexDirection: 'column' },
  yearColStacked: { width: undefined, paddingTop: 0, flexDirection: 'row', alignItems: 'baseline', columnGap: 10, flexWrap: 'wrap' },
  year: {
    fontSize: 19,
    fontWeight: '800',
    color: C.ink,
  },
  yearCount: {
    fontSize: 11,
    color: C.inkMute,
  },
  stampGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 12,
  },
  stampCell: {
    alignItems: 'center',
    gap: 4,
  },
  stampName: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 13,
    textAlign: 'center',
    color: C.ink,
  },
  stampNameQuiet: { fontWeight: '500', color: C.inkMute },
  stampDate: {
    fontSize: 10,
    color: C.inkMute,
  },
  badgeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 10,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '700',
  },
  skel: {
    backgroundColor: C.surfaceAlt,
    borderRadius: 5,
  },
});
