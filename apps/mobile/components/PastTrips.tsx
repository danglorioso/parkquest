import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { useLargeText } from '@/lib/responsive';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { STATIC as C, dyn, useColors } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { parkColor } from '@/lib/parkColors';
import { fmtDate } from '@/lib/dates';
import { fullStateName } from '@/lib/stateNames';
import { getDefaultVisibility, type DefaultVisibility } from '@/lib/settings';
import { showToast } from '@/lib/toast';
import { badgeOutcome, showMoment } from '@/lib/moments';
import { deleteDraft, getDrafts, onDraftsChanged, saveDraft as storeDraft, syncDrafts, type PastTripsDraftData } from '@/lib/drafts';
import { shortParkName, type DatePrecision } from '@parkquest/types';

// Add past trips (v2.1 redesign), the other mode of the Log a visit sheet:
// 1. "Where have you been?": a search field first (every Park Area), then
//    saved drafts, then every National Park you haven't logged to tick.
// 2. "Roughly when?": a year for each (a rough year is fine), or an exact
//    date from the calendar.
//    Who can see them is one choice for the whole batch, above the Stamp button.
// Then every park is stamped at once. These are old trips, so no posts are
// made. Parks you've already logged aren't offered: logging one again would
// overwrite its visit.
//
// A hook rather than a screen: the Log a visit sheet owns the header, the
// bottom buttons and the date sheet, and fills them in from what this returns.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const GRID_GAP = 8;

export interface PastPark {
  park_code: string;
  name: string;
  states: string;
  image_url: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

/** A year ("2023"), or a date from the calendar (an exact day, or month and year). */
export type PastDate = { kind: 'year'; year: number } | { kind: 'date'; date: string; exact: boolean };

interface PastDraft {
  id: string;
  savedAt: string;
  picked: string[];
  dates: Record<string, PastDate>;
  visibility?: DefaultVisibility;
}

// Drafts belong to the signed-in account and are kept on the server, in one
// list with Log one visit's (lib/drafts.ts, design v2.1.1 §2.1.1.2).
async function loadPastDrafts(): Promise<PastDraft[]> {
  return (await getDrafts('past_trips')).map(d => {
    const data = d.draft as Partial<PastTripsDraftData>;
    return { id: d.id, savedAt: d.saved_at, picked: data.picked ?? [], dates: data.dates ?? {}, visibility: data.visibility };
  });
}

const shortPark = shortParkName;
const newId = () => `past-${Date.now().toString(36)}`;

function draftAge(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

const VISIBILITY: { v: DefaultVisibility; label: string; icon: 'lock-closed' | 'people' | 'globe' }[] = [
  { v: 'private', label: 'Private', icon: 'lock-closed' },
  { v: 'friends', label: 'Friends', icon: 'people' },
  { v: 'public', label: 'Public', icon: 'globe' },
];

export function usePastTrips({ parks, getToken, onOpenDate, onDone }: {
  parks: PastPark[];
  getToken: () => Promise<string | null>;
  /** Opens the sheet's date picker for one park, on a day, a month, or just a year; `onPick` gets what's chosen. */
  onOpenDate: (park: PastPark, value: Date, precision: DatePrecision, onPick: (d: Date, precision: DatePrecision) => void) => void;
  /** Called after the parks are stamped. */
  onDone: () => void;
}) {
  const T = useColors();
  const { width } = useWindowDimensions();
  const largeText = useLargeText();
  const [step, setStep] = useState<1 | 2>(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [dates, setDates] = useState<Record<string, PastDate>>({});
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<PastDraft[]>([]);
  const [saving, setSaving] = useState(false);
  // Who can see the trips: your default from Settings until you pick here.
  const [defaultVis, setDefaultVis] = useState<DefaultVisibility | null>(null);
  const [pickedVis, setPickedVis] = useState<DefaultVisibility | undefined>();
  const visibility = pickedVis ?? defaultVis;
  const draftId = useRef(newId());
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  useEffect(() => {
    getDefaultVisibility().then(setDefaultVis);
    loadPastDrafts().then(setDrafts);
    syncDrafts();
    const stopWatching = onDraftsChanged(() => { loadPastDrafts().then(setDrafts); });
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) return;
      try {
        const res = await fetch(`${BASE}/api/visits`, { headers: { Authorization: `Bearer ${tok}` } });
        if (!res.ok) return;
        const rows: { park_code: string; is_bucket_list: boolean; visited_date: string | null }[] = await res.json();
        setVisited(new Set(rows.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)));
      } catch { /* the grid just shows every park */ }
    })();
    return stopWatching;
  }, []);

  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  // National Parks you haven't logged, plus any other Park Area you added from search.
  const grid = useMemo(() => {
    const extra = picked.map(c => byCode.get(c)).filter((p): p is PastPark => !!p && !p.is_national_park);
    const nps = parks
      .filter(p => p.is_national_park && !visited.has(p.park_code))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [...extra, ...nps];
  }, [parks, picked, byCode, visited]);

  // The search field at the top (Dan, Dec 4): every Park Area, not just the
  // National Parks. Each word has to match the name, a state or the type.
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return parks
      .filter(p => {
        if (visited.has(p.park_code)) return false;
        const codes = p.states.split(',').map(x => x.trim());
        const hay = [p.name, p.states, ...codes.map(fullStateName), p.designation ?? ''].join(' ').toLowerCase();
        return words.every(w => hay.includes(w));
      })
      .sort((a, b) => Number(!!b.is_national_park) - Number(!!a.is_national_park) || a.name.localeCompare(b.name))
      .slice(0, 60);
  }, [query, parks, visited]);
  const tiles = results ?? grid;

  const toggle = (code: string) => {
    Haptics.selectionAsync();
    setPicked(prev => (prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]));
  };

  const dirty = picked.length > 0;

  const saveDraft = useCallback(async () => {
    if (!picked.length) return;
    await storeDraft({
      id: draftId.current, kind: 'past_trips', park_name: null, edit_visit_id: null, edit_post_id: null,
      draft: { picked, dates, visibility: pickedVis } satisfies PastTripsDraftData,
    });
  }, [picked, dates, pickedVis]);

  const discardDraft = useCallback(async () => {
    await deleteDraft(draftId.current);
  }, []);

  const restore = (d: PastDraft) => {
    const keep = d.picked.filter(c => !visited.has(c) && byCode.has(c));
    setPicked(keep);
    setDates(Object.fromEntries(Object.entries(d.dates).filter(([c]) => keep.includes(c))));
    setPickedVis(d.visibility);
    draftId.current = d.id;
    setStep(1);
    showToast('Draft restored');
  };

  const removeDraft = async (d: PastDraft) => {
    setDrafts(prev => prev.filter(x => x.id !== d.id));
    await deleteDraft(d.id);
  };

  const allDated = picked.length > 0 && picked.every(c => dates[c]) && visibility !== null;

  const stamp = async () => {
    if (!allDated || saving) return;
    setSaving(true);
    const tok = await getTokenRef.current();
    if (!tok) { setSaving(false); return; }
    const failed: string[] = [];
    for (const code of picked) {
      const d = dates[code];
      const body = d.kind === 'year'
        ? { visited_date: new Date(d.year, 0, 1, 12).toISOString(), visited_date_exact: false, visited_date_precision: 'year' }
        : { visited_date: d.date, visited_date_exact: d.exact };
      try {
        const res = await fetch(`${BASE}/api/visits`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ park_code: code, visibility, ...body }),
        });
        if (!res.ok) failed.push(code);
      } catch {
        failed.push(code);
      }
    }
    // Badge awards are worked out on this fetch.
    const outcome = await badgeOutcome(tok);
    setSaving(false);
    if (failed.length) {
      setPicked(failed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast(`Couldn't stamp ${failed.length} ${failed.length === 1 ? 'park' : 'parks'}. Try again.`, 'error');
      return;
    }
    await discardDraft();
    onDone();
    // The Stamped moment: every park lands on the page in turn. They were all
    // unlogged, so each National Park is a new tick.
    const done = picked.map(c => byCode.get(c)).filter((p): p is PastPark => !!p);
    const only = done.length === 1 ? dates[done[0].park_code] : undefined;
    showMoment({
      kind: 'stamped',
      parks: done.map(p => ({
        park_code: p.park_code, name: p.name, states: p.states,
        is_national_park: p.is_national_park,
      })),
      date: only
        ? only.kind === 'year'
          ? { iso: new Date(only.year, 0, 1, 12).toISOString(), precision: 'year' }
          : { iso: only.date, precision: only.exact ? 'day' : 'month' }
        : undefined,
      npVisited: outcome.npVisited,
      npTotal: outcome.npTotal,
      newNp: done.filter(p => p.is_national_park).length,
      badges: outcome.badges,
    });
  };

  const thisYear = new Date().getFullYear();
  const years = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3];
  // Three across the grid's own width: on iPad the sheet is much narrower than
  // the screen, and sizing from the screen left two tiles and a gap. Two
  // across at the accessibility text sizes, so park names keep whole words.
  const [gridW, setGridW] = useState(0);
  const cols = largeText ? 2 : 3;
  const tileW = Math.floor(((gridW || Math.min(width, 700) - 40) - GRID_GAP * (cols - 1)) / cols);

  const content = step === 1 ? (
    <View style={{ gap: 14 }}>
      <View style={styles.search}>
        <Ionicons name="search" size={16} color={C.inkMute} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search parks, monuments, states"
          placeholderTextColor={C.inkMute}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={styles.searchInput}
          accessibilityLabel="Search parks"
        />
      </View>
      {drafts.filter(d => d.id !== draftId.current).length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Saved drafts ({drafts.filter(d => d.id !== draftId.current).length})</Text>
            <Text style={styles.cardHint}>Pick up where you left off</Text>
          </View>
          {drafts.filter(d => d.id !== draftId.current).map(d => (
            <View key={d.id} style={styles.draftRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.draftName} numberOfLines={1}>
                  {d.picked.slice(0, 2).map(c => shortPark(byCode.get(c)?.name ?? c)).join(', ')}
                  {d.picked.length > 2 ? ` +${d.picked.length - 2}` : ''}
                </Text>
                <Text style={styles.draftAge}>{draftAge(d.savedAt)}</Text>
              </View>
              <TouchableOpacity accessibilityRole="button" onPress={() => restore(d)} style={[styles.restoreBtn, { backgroundColor: T.primary }]} activeOpacity={0.8}>
                <Text style={styles.restoreText}>Restore</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => removeDraft(d)} hitSlop={8} accessibilityLabel="Delete draft">
                <Ionicons name="trash-outline" size={17} color={C.inkMute} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={styles.gridHead}>
        <Text style={styles.gridTitle}>{results ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}` : 'Tap every park you\'ve been to'}</Text>
        {picked.length > 0 && <Text style={styles.gridCount}>{picked.length} selected</Text>}
      </View>
      <View style={styles.grid} onLayout={e => setGridW(e.nativeEvent.layout.width)}>
        {tiles.map(p => {
          const on = picked.includes(p.park_code);
          const img = npsImage(p.image_url);
          return (
            <TouchableOpacity
              key={p.park_code}
              onPress={() => toggle(p.park_code)}
              activeOpacity={0.85}
              style={[styles.tile, { width: tileW, height: tileW * 1.1, backgroundColor: parkColor(p.park_code) }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={p.name}
            >
              {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
              <LinearGradient colors={['transparent', 'rgba(0,0,0,0.6)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
              {on && <View style={styles.ring} pointerEvents="none" />}
              <View style={[styles.check, on && styles.checkOn]}>
                {on && <Ionicons name="checkmark" size={14} color="#FFFBF1" />}
              </View>
              <Text style={styles.tileName} numberOfLines={largeText ? 3 : 2}>{shortPark(p.name)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {results && results.length === 0 && (
        <Text style={styles.searchNote}>No parks match. Parks already in your passport aren&apos;t listed.</Text>
      )}
      {!results && (
        <Text style={styles.searchNote}>Monuments, historic sites and every other Park Area are in the search above.</Text>
      )}
    </View>
  ) : (
    <View style={{ gap: 12 }}>
      <Text style={styles.whenIntro}>A rough year is fine. Tap a year, or pick the exact date on the calendar.</Text>
      {picked.map(code => {
        const p = byCode.get(code);
        if (!p) return null;
        const d = dates[code];
        // Opens on what's picked. With nothing picked, a day starts at today,
        // and Earlier at the year before the chips'.
        const pickDate = (precision: DatePrecision) => {
          const before = years[years.length - 1] - 1;
          const year = d?.kind === 'year' ? (precision === 'year' ? Math.min(d.year, before) : d.year) : precision === 'year' ? before : null;
          const value = d?.kind === 'date' ? new Date(d.date)
            // The middle of the year, or today if that's still to come.
            : year != null ? new Date(Math.min(new Date(year, 5, 1).getTime(), Date.now())) : new Date();
          onOpenDate(p, value, precision, (date, picked) => setDates(prev => ({
            ...prev,
            [code]: picked === 'year'
              ? { kind: 'year', year: date.getFullYear() }
              : { kind: 'date', date: date.toISOString(), exact: picked === 'day' },
          })));
        };
        return (
          <View key={code} style={styles.whenCard}>
            <View style={styles.whenHead}>
              <View style={[styles.whenDot, { backgroundColor: parkColor(code) }]} />
              <Text style={styles.whenName} numberOfLines={1}>{shortPark(p.name)}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => pickDate('day')} style={styles.exactBtn} activeOpacity={0.7}>
                <Ionicons name="calendar-outline" size={14} color={T.primary} />
                <Text style={[styles.exactText, { color: T.primary }]}>Exact date</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.chips}>
              {years.map(y => {
                const on = d?.kind === 'year' && d.year === y;
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={y}
                    onPress={() => setDates(prev => ({ ...prev, [code]: { kind: 'year', year: y } }))}
                    style={[styles.chip, on && { backgroundColor: T.primary, borderColor: T.primary }]}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.chipText, on && { color: '#FFFBF1' }]}>{y}</Text>
                  </TouchableOpacity>
                );
              })}
              {d?.kind === 'date' || (d?.kind === 'year' && !years.includes(d.year)) ? (
                <TouchableOpacity accessibilityRole="button" onPress={() => pickDate(d.kind === 'year' ? 'year' : d.exact ? 'day' : 'month')} style={[styles.chip, { backgroundColor: T.primary, borderColor: T.primary }]} activeOpacity={0.8}>
                  <Text style={[styles.chipText, { color: '#FFFBF1' }]}>
                    {d.kind === 'date' ? fmtDate(d.date, d.exact ? 'day' : 'month') : String(d.year)}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity accessibilityRole="button" onPress={() => pickDate('year')} style={styles.chip} activeOpacity={0.8}>
                  <Text style={styles.chipText}>Earlier</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );

  const confirmDiscardStep = () => {
    if (step === 2) setStep(1);
  };

  const footer = step === 1 ? (
    <TouchableOpacity accessibilityRole="button"
      onPress={() => picked.length && setStep(2)}
      disabled={!picked.length}
      style={[styles.primary, { backgroundColor: picked.length ? T.primary : C.surfaceAlt }]}
      activeOpacity={0.85}
    >
      <Text style={[styles.primaryText, !picked.length && { color: C.inkMute }]}>
        {picked.length ? `Next · ${picked.length} ${picked.length === 1 ? 'park' : 'parks'}` : 'Pick at least one'}
      </Text>
      {picked.length > 0 && <Ionicons name="chevron-forward" size={18} color="#FFFBF1" />}
    </TouchableOpacity>
  ) : (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <Text style={styles.gridTitle}>{picked.length === 1 ? 'Who can see this trip?' : 'Who can see these trips?'}</Text>
        <View style={styles.visRow} accessibilityRole="radiogroup">
          {VISIBILITY.map(o => {
            const on = visibility === o.v;
            return (
              <TouchableOpacity
                key={o.v}
                onPress={() => { Haptics.selectionAsync(); setPickedVis(o.v); }}
                style={[styles.visBtn, largeText && { flexBasis: 'auto' }, on && { backgroundColor: T.primary, borderColor: T.primary }]}
                activeOpacity={0.8}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={o.label}
              >
                <Ionicons name={o.icon} size={15} color={on ? '#FFFBF1' : C.inkSoft} />
                <Text style={[styles.chipText, on && { color: '#FFFBF1' }]} numberOfLines={1}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity accessibilityRole="button" onPress={confirmDiscardStep} style={styles.back} activeOpacity={0.8}>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          onPress={stamp}
          disabled={!allDated || saving}
          style={[styles.primary, { flex: 1, backgroundColor: allDated ? T.primary : C.surfaceAlt }]}
          activeOpacity={0.85}
        >
          <Ionicons name="checkmark" size={18} color={allDated ? '#FFFBF1' : C.inkMute} />
          <Text style={[styles.primaryText, !allDated && { color: C.inkMute }]} numberOfLines={1}>
            {saving ? 'Stamping…' : allDated ? `Stamp ${picked.length} into my passport` : 'Pick a year for each park'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  /** The close prompt for this mode: Save draft / Discard / Keep editing. */
  const promptClose = (close: () => void) => {
    if (!dirty) { close(); return; }
    Alert.alert('Save as draft?', 'Pick up where you left off next time.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { discardDraft(); close(); } },
      { text: 'Save draft', onPress: () => { saveDraft(); close(); } },
    ]);
  };

  return {
    step,
    kicker: `Add past trips · Step ${step} of 2`,
    title: step === 1 ? 'Where have you been?' : 'Roughly when?',
    dirty,
    content,
    footer,
    saveDraft,
    promptClose,
  };
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14, paddingVertical: 12, gap: 10,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: C.ink },
  cardHint: { fontSize: 12, color: C.inkMute },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  draftName: { fontSize: 14, fontWeight: '600', color: C.ink },
  draftAge: { fontSize: 12, color: C.inkMute },
  restoreBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  restoreText: { fontSize: 13, fontWeight: '700', color: '#FFFBF1' },
  gridHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  gridTitle: { fontSize: 13, fontWeight: '700', color: C.inkMute },
  gridCount: { fontSize: 13, color: C.inkMute },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  tile: {
    borderRadius: 14, overflow: 'hidden', justifyContent: 'flex-end', padding: 10,
  },
  // The selected ring, drawn over the photo so unselected tiles have no rim.
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 14, borderWidth: 3, borderColor: C.visited,
  },
  check: {
    position: 'absolute', top: 7, right: 7,
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: 'rgba(255,251,241,0.85)',
    alignItems: 'center', justifyContent: 'center',
  },
  checkOn: { backgroundColor: C.visited, borderColor: C.visited },
  tileName: { fontSize: 12.5, fontWeight: '800', color: '#FFFBF1', lineHeight: 15 },
  searchNote: { fontSize: 13, lineHeight: 18, color: C.inkMute, textAlign: 'center', paddingHorizontal: 10 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 22, paddingHorizontal: 14,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, padding: 0 },
  whenIntro: { fontSize: 14, lineHeight: 20, color: C.inkSoft },
  whenCard: {
    borderRadius: 16, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    padding: 12, gap: 10,
  },
  whenHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whenDot: { width: 28, height: 28, borderRadius: 8 },
  whenName: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  exactBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  exactText: { fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100,
    borderWidth: 0.5, borderColor: C.hairline, backgroundColor: dyn('#F7F0DE', '#28241C'),
  },
  chipText: { fontSize: 13, fontWeight: '700', color: C.inkSoft },
  // Three across; at large text sizes they wrap instead of cutting words.
  visRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  visBtn: {
    flexGrow: 1, flexBasis: '30%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 40, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20,
    borderWidth: 0.5, borderColor: C.hairline, backgroundColor: C.surface,
  },
  primary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 52, paddingVertical: 6, borderRadius: 26, alignSelf: 'stretch', paddingHorizontal: 16,
  },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
  back: {
    minHeight: 52, paddingVertical: 6, borderRadius: 26, paddingHorizontal: 22,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  backText: { fontSize: 15, fontWeight: '700', color: C.ink },
});
