import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useContentWidth } from '@/lib/tabBar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { CustomStampGlyph } from '@parkquest/types';
import { GlassScrubTabs } from '@/components/GlassScrubTabs';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { EmptyState } from '@/components/EmptyState';
import {
  JournalEntryCard, JournalSkeletonCard, confirmDeleteJournalEntry, type JournalEntry,
} from '@/components/JournalEntryCard';
import { BadgesPanel, type BadgeCellData } from '@/components/BadgeCell';
import { STATIC as C, useColors } from '@/lib/palette';
import { YOU_COLUMN } from '@/lib/responsive';

// The You page's Stamps · Journal · Badges switcher (v3 redesign). Plans
// joins it once it has its own session.

export type YouTab = 'stamps' | 'journal' | 'badges';

export interface YouStamp {
  park_code: string;
  name: string;
  states: string;
  stamp_glyph: CustomStampGlyph | null;
  visited_date: string;
}

type Visit = JournalEntry & { is_national_park?: boolean; stamp_glyph?: CustomStampGlyph | null };

const H_PAD = 16;
const YEAR_COL = 54;
const YEAR_GAP = 12;
const STAMP = 70;
const JOURNAL_PREVIEW = 20;

// One stamp per National Park, from its first visit. Visits from an older API
// without is_national_park count as National Parks rather than vanishing.
export function stampsFromVisits(visits: Visit[]): YouStamp[] {
  const first = new Map<string, Visit>();
  for (const v of visits) {
    if (v.is_bucket_list || !v.visited_date || v.is_national_park === false) continue;
    const cur = first.get(v.park_code);
    if (!cur || v.visited_date.localeCompare(cur.visited_date ?? '') < 0) first.set(v.park_code, v);
  }
  return [...first.values()].map(v => ({
    park_code: v.park_code,
    name: v.park_name ?? v.park_code,
    states: v.states ?? '',
    stamp_glyph: v.stamp_glyph ?? null,
    visited_date: v.visited_date!,
  }));
}

// Up to five stamps a row in the iPad's wide right column, each at least this
// wide; three elsewhere.
const WIDE_CELL_MIN = 96;

function StampYears({ stamps, width, wide, onOpen }: {
  stamps: YouStamp[];
  width: number;
  wide: boolean;
  onOpen: (s: YouStamp) => void;
}) {
  const isDark = useColorScheme() === 'dark';
  const free = width - H_PAD * 2 - YEAR_COL - YEAR_GAP;
  const perRow = wide ? Math.max(3, Math.min(5, Math.floor(free / WIDE_CELL_MIN))) : 3;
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
        <View key={year} style={styles.yearRow}>
          <View style={styles.yearCol}>
            <Text style={styles.year}>{year}</Text>
            <Text style={styles.yearCount}>{list.length === 1 ? '1 park' : `${list.length} parks`}</Text>
          </View>
          <View style={styles.stampGrid}>
            {list.map(s => (
              <TouchableOpacity
                key={s.park_code}
                style={[styles.stampCell, { width: cellW }]}
                onPress={() => onOpen(s)}
                activeOpacity={0.7}
                accessibilityLabel={`${s.name} stamp`}
              >
                <ParkStamp
                  parkCode={s.park_code}
                  name={s.name}
                  states={s.states}
                  colorIdx={stampSeed(s.park_code)}
                  size={STAMP}
                  idSuffix="-you"
                  customGlyph={s.stamp_glyph}
                  dark={isDark}
                />
                <Text style={styles.stampName} numberOfLines={2}>{s.name}</Text>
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
  visits, visitsLoaded, badges, badgesLoaded, getToken, onChanged, onOpenStamp, onOpenBadge, wide = false,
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
  const entries = useMemo(
    () => visits
      .filter(v => !v.is_bucket_list && v.visited_date)
      .sort((a, b) => (b.visited_date ?? '').localeCompare(a.visited_date ?? '')),
    [visits],
  );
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
              subtitle="Log a visit to a National Park to get its stamp."
              action={{ label: 'Log a visit', onPress: () => router.push('/(modals)/log-visit' as never) }}
            />
          ) : (
            <StampYears stamps={stamps} width={width} wide={wide} onOpen={onOpenStamp} />
          )
        )}

        {tab === 'journal' && (
          !visitsLoaded ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2].map(i => <JournalSkeletonCard key={i} />)}
            </View>
          ) : entries.length === 0 ? (
            <EmptyState
              icon="journal-outline"
              title="No journal entries yet"
              subtitle="Each visit you log becomes an entry here."
              action={{ label: 'Log a visit', onPress: () => router.push('/(modals)/log-visit' as never) }}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {entries.slice(0, JOURNAL_PREVIEW).map(e => (
                <JournalEntryCard
                  key={e.id}
                  entry={e}
                  onPress={() => router.push(`/profile/journal/${e.id}` as never)}
                  onEdit={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(e.id) } } as never)}
                  onDelete={() => confirmDeleteJournalEntry(e, getToken, onChanged)}
                />
              ))}
              {/* The full journal has search, sort, years and the grid view. */}
              <TouchableOpacity
                style={styles.seeAll}
                onPress={() => router.push('/profile/journal' as never)}
                activeOpacity={0.6}
              >
                <Text style={[styles.seeAllText, { color: T.primary }]}>
                  {entries.length > JOURNAL_PREVIEW ? `See all ${entries.length} entries` : 'Search and sort entries'}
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

const styles = StyleSheet.create({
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
