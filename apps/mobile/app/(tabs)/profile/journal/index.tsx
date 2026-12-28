import {
  FlatList, Platform, ScrollView, StyleSheet,
  TextInput, TouchableOpacity, View, useColorScheme,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { useTabBarSpace } from '@/lib/tabBar';
import { GlassButton } from '@/components/GlassButton';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import {
  JournalEntryCard, JournalGridCard, JournalSkeletonCard, confirmDeleteJournalEntry, type JournalEntry,
} from '@/components/JournalEntryCard';
import { byLoggedDate, byVisitDate } from '@/lib/journalSort';
import { WaitingVisits } from '@/components/WaitingVisits';
import { onOutboxResult } from '@/lib/outbox';
import { loadPassportCache, savePassportCache } from '@/lib/passportCache';

export type { JournalEntry };

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

// ── Screen ────────────────────────────────────────────────────────────────────

export default function JournalScreen() {
  const { getToken, userId } = useAuth();
  const tabBarSpace = useTabBarSpace();
  const router = useRouter();
  const T = useColors();
  const { parkCode, parkName, sort } = useLocalSearchParams<{ parkCode?: string; parkName?: string; sort?: string }>();

  const [entries,    setEntries]    = useState<JournalEntry[]>([]);
  const [loading,    setLoading]    = useState(true);
  // The visits couldn't load and none were saved: not the same as having none.
  const [failed,     setFailed]     = useState(false);
  const [query,      setQuery]      = useState('');
  const [yearFilter, setYearFilter] = useState<number | null>(null);
  const [sortBy,     setSortBy]     = useState<'newest' | 'oldest' | 'logged' | 'rating'>(sort === 'logged' ? 'logged' : 'newest');
  const [viewMode,      setViewMode]      = useState<'grid' | 'list'>('list');
  const [showViewMenu,  setShowViewMenu]  = useState(false);
  const menuInk = useColorScheme() === 'dark' ? '#FFFBF1' : '#26231C';
  // Deep-linked from a stamp's "view your visits" — cleared locally so the
  // user can back out to the unfiltered journal without re-navigating.
  const [parkFilter, setParkFilter] = useState<string | null>(parkCode ?? null);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // Set once the server's visits are showing, so the saved ones can't replace them.
  const live = useRef(false);

  // The visits Explore and the You tab saved on the phone draw first, and
  // stay if there's no signal (lib/passportCache.ts).
  const load = useCallback(async () => {
    const show = (data: JournalEntry[]) => setEntries(data.filter(e => !e.is_bucket_list && e.visited_date));
    const saved = userId && !live.current ? (await loadPassportCache(userId))?.visits : null;
    if (Array.isArray(saved) && !live.current) { show(saved); setLoading(false); }
    let ok = false;
    try {
      const tok = await getTokenRef.current();
      const res = tok ? await fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } }) : null;
      if (res?.ok) {
        const data: JournalEntry[] = await res.json();
        live.current = true;
        ok = true;
        show(data);
        if (userId) savePassportCache(userId, { visits: data });
      }
    } catch { /* no signal: what's showing stays */ }
    setFailed(!ok && !live.current && !Array.isArray(saved));
    setLoading(false);
  }, [userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  // A visit that was waiting for signal has posted: its card goes, the entry comes.
  useEffect(() => onOutboxResult(r => { if (r.kind === 'posted') load(); }), [load]);

  const confirmDeleteEntry = useCallback((entry: JournalEntry) => {
    confirmDeleteJournalEntry(entry, () => getTokenRef.current(), () => {
      setEntries(list => list.filter(e => e.id !== entry.id));
    });
  }, []);

  const years = useMemo(() => {
    const s = new Set<number>();
    entries.forEach(e => { if (e.visited_date) s.add(new Date(e.visited_date).getFullYear()); });
    return Array.from(s).sort((a, b) => b - a);
  }, [entries]);

  const filtered = useMemo(() => {
    let list = entries;
    if (parkFilter) list = list.filter(e => e.park_code === parkFilter);
    if (yearFilter) list = list.filter(e => e.visited_date && new Date(e.visited_date).getFullYear() === yearFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(e =>
        (e.park_name ?? e.park_code).toLowerCase().includes(q) ||
        (e.title ?? '').toLowerCase().includes(q) ||
        (e.notes ?? '').toLowerCase().includes(q)
      );
    }
    if (sortBy === 'oldest')  return [...list].sort((a, b) => (a.visited_date ?? '').localeCompare(b.visited_date ?? ''));
    if (sortBy === 'rating')  return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    return [...list].sort(sortBy === 'logged' ? byLoggedDate : byVisitDate);
  }, [entries, query, yearFilter, sortBy, parkFilter]);

  const totalPhotos = useMemo(() => entries.reduce((n, e) => n + (e.photos?.length ?? 0), 0), [entries]);
  const SORT_LABELS: Record<typeof sortBy, string> = { newest: 'Newest visits first', oldest: 'Oldest visits first', logged: 'Date logged', rating: 'Top rated' };
  const SORT_LABELS_SHORT: Record<typeof sortBy, string> = { newest: 'Newest', oldest: 'Oldest', logged: 'Logged', rating: 'Top rated' };

  const ListHeader = (
    <View>
      {/* Page header */}
      <View style={styles.pageHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={styles.title}>Journal</Text>
          <MenuView
            onOpenMenu={() => setShowViewMenu(true)}
            onCloseMenu={() => setShowViewMenu(false)}
            onPressAction={({ nativeEvent }) => setViewMode(nativeEvent.event as 'grid' | 'list')}
            actions={[
              // Explicit imageColor: the menu lib's new-arch bridge tints
              // unset icons with color 0 (transparent) — see parks page.
              { id: 'grid', title: 'Grid', image: 'square.grid.2x2', imageColor: menuInk, state: viewMode === 'grid' ? 'on' : 'off' },
              { id: 'list', title: 'List', image: 'list.bullet', imageColor: menuInk, state: viewMode === 'list' ? 'on' : 'off' },
            ]}
          >
            <GlassButton
              hitSlop={8}
              accessibilityLabel={`View, ${viewMode === 'grid' ? 'grid' : 'list'}`}
              accessibilityHint="Choose grid or list"
              style={[styles.viewToggle, showViewMenu && { backgroundColor: T.primary + '14', borderColor: T.primary }]}>
              <Ionicons
                name={viewMode === 'grid' ? 'grid-outline' : 'list-outline'}
                size={20}
                color={showViewMenu ? T.primary : C.inkSoft}
              />
            </GlassButton>
          </MenuView>
        </View>
        {!loading && !failed && (
          <Text style={styles.subtitle}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{entries.length}</Text>
            {' '}{entries.length === 1 ? 'visit' : 'visits'}
            {totalPhotos > 0 ? <> · <Text style={{ fontWeight: '700', color: C.ink }}>{totalPhotos}</Text> {totalPhotos === 1 ? 'photo' : 'photos'}</> : null}
            {years.length > 0 ? <> · spanning <Text style={{ fontWeight: '700', color: C.ink }}>{years.length}</Text> {years.length === 1 ? 'year' : 'years'}</> : null}
          </Text>
        )}
      </View>

      {/* Park filter chip — deep-linked from a stamp's "view your visits" */}
      {parkFilter && (
        <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => setParkFilter(null)}
            style={[styles.yearPill, { alignSelf: 'flex-start', backgroundColor: T.primary, borderColor: T.primary, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
          >
            <Text style={[styles.yearPillText, styles.yearPillTextOn]} numberOfLines={1}>
              {parkName ?? 'This park'} only
            </Text>
            <Ionicons name="close-circle" size={14} color={C.onPrimary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Filter bar: search + sort */}
      {(entries.length > 0 || query) && (
        <View style={styles.filterBar}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={14} color={C.inkMute} />
            <TextInput
              value={query} onChangeText={setQuery}
              placeholder="Search parks, titles, notes…" placeholderTextColor={C.inkMute}
              style={styles.searchInput} autoCorrect={false} autoCapitalize="none"
              clearButtonMode="while-editing"
            />
          </View>
          <MenuView
            onPressAction={({ nativeEvent }) => setSortBy(nativeEvent.event as typeof sortBy)}
            actions={(['newest', 'oldest', 'logged', 'rating'] as const).map(s => ({
              id: s, title: SORT_LABELS[s], state: sortBy === s ? 'on' : 'off',
            }))}
          >
            <GlassButton style={styles.sortBtn} radius={11} fallbackColor={colorStr(C.surface)}>
              <Ionicons name="swap-vertical-outline" size={14} color={C.inkSoft} />
              <Text style={styles.sortBtnText} numberOfLines={1}>{SORT_LABELS_SHORT[sortBy]}</Text>
            </GlassButton>
          </MenuView>
        </View>
      )}

      {/* Year pills */}
      {years.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearRow}>
          {[null, ...years].map(y => (
            <TouchableOpacity accessibilityRole="button"
              key={y ?? 'all'} onPress={() => setYearFilter(y)}
              style={[styles.yearPill, yearFilter === y && { backgroundColor: T.primary, borderColor: T.primary }]}
            >
              <Text style={[styles.yearPillText, yearFilter === y && styles.yearPillTextOn]}>
                {y ?? 'All'}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Visits stamped with no signal, until they post (lib/outbox.ts). */}
      <WaitingVisits style={{ marginHorizontal: 16, marginBottom: 12 }} />

      {/* Loading skeletons */}
      {loading && (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          {Array.from({ length: 5 }).map((_, i) => <JournalSkeletonCard key={i} />)}
        </View>
      )}

      {/* Empty state */}
      {!loading && filtered.length === 0 && (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons name="journal-outline" size={22} color={C.inkMute} />
          </View>
          <Text style={styles.emptyTitle}>
            {failed ? 'Can’t load your visits' : entries.length === 0 ? 'No visits yet' : 'No matching visits'}
          </Text>
          <Text style={styles.emptySub}>
            {failed
              ? 'They’ll be here once you’re back online.'
              : entries.length === 0
              ? 'Log a visit to get started.'
              : 'Try adjusting your search or filters.'}
          </Text>
        </View>
      )}

      {/* Section gap before list */}
      {!loading && filtered.length > 0 && <View style={{ height: 12 }} />}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <FlatList
        // FlatList requires a remount when numColumns changes — key does that.
        key={viewMode}
        data={loading ? [] : filtered}
        numColumns={viewMode === 'grid' ? 2 : 1}
        columnWrapperStyle={viewMode === 'grid' ? { paddingHorizontal: 16, gap: 10 } : undefined}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) =>
          viewMode === 'grid' ? (
            <View style={{ flex: 1, marginBottom: 10 }}>
              <JournalGridCard
                showLogged={sortBy === 'logged'}
                entry={item}
                onPress={() => router.push(`/profile/journal/${item.id}` as never)}
                onEdit={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(item.id) } } as never)}
                onDelete={() => confirmDeleteEntry(item)}
              />
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, marginBottom: 16 }}>
              <JournalEntryCard
                showLogged={sortBy === 'logged'}
                entry={item}
                onPress={() => router.push(`/profile/journal/${item.id}` as never)}
                onEdit={() => router.push({ pathname: '/(modals)/log-visit', params: { visitId: String(item.id) } } as never)}
                onDelete={() => confirmDeleteEntry(item)}
              />
            </View>
          )
        }
        ListHeaderComponent={ListHeader}
        contentContainerStyle={{ paddingBottom: tabBarSpace + 16 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  pageHeader: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 16 },
  title:      { fontSize: 32, fontWeight: '800', color: C.ink, letterSpacing: -0.7 },
  subtitle:   { fontSize: 13.5, color: C.inkMute, marginTop: 6 },
  // 44pt, the app-wide round icon button size (matches the parks page's own
  // grid/list toggle).
  viewToggle: {
    width: 44, height: 44, borderRadius: 22, overflow: 'hidden',
    borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },

  filterBar:  { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 18 },
  searchBox:  {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.surface, borderRadius: 11,
    paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: C.ink, padding: 0 },
  sortBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderRadius: 11, overflow: 'hidden',
    paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    borderWidth: 0.5, borderColor: C.hairline,
  },
  sortBtnText: { fontSize: 13, fontWeight: '600', color: C.inkSoft },

  yearRow: { paddingHorizontal: 16, paddingBottom: 10, gap: 6 },
  yearPill: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  yearPillText:   { fontSize: 13, fontWeight: '700', color: C.inkSoft, letterSpacing: 0.4 },
  yearPillTextOn: { color: C.onPrimary },

  emptyWrap:  { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyIcon:  {
    width: 52, height: 52, borderRadius: 16,
    backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  emptySub:   { fontSize: 13, color: C.inkMute, textAlign: 'center', maxWidth: 260, lineHeight: 18 },
});
