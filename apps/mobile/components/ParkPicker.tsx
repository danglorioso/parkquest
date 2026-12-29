import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/lib/palette';
import { fullStateName, statesLabel } from '@/lib/stateNames';

// Log a visit's "Which park?" sheet (redone Dec 19): every park A to Z with
// a letter index down the right that you can touch or drag along, like
// Contacts, or search by name, state, or type.
//
// Why the old one was hard to use, and what this does instead:
// - The index was a PanResponder in a page sheet. RN's touch handler gives
//   way to any native gesture outside it, and the sheet's own drag (it
//   stretches even when it can't close) took over a vertical drag and
//   cancelled it. The index is now a gesture-handler Pan that starts on the
//   first touch, and a native gesture that starts first wins.
// - It read `locationY`, which RN measures from the letter under your
//   finger, not the index, so a drag kept landing near A. The Pan's `y` is
//   from the index's own top.
// - It jumped with SectionList.scrollToLocation, which fails for rows not
//   drawn yet (the failure was swallowed). Rows and headers now have fixed
//   heights, so every letter's offset is known and the list scrolls straight
//   there.
// - The search field no longer opens the keyboard by itself, so the whole
//   index is reachable; dragging the list puts the keyboard away.

export interface PickerPark {
  park_code: string;
  name: string;
  states: string;
  image_url?: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const HEADER_H = 28;
const ROW_H = 58;
const LIST_PAD_TOP = 4;

type Row =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'park'; key: string; park: PickerPark };

function letterOf(name: string) {
  const c = (name[0] ?? '#').toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
}

export function ParkPickerSheet({ visible, parks, selected, onClose, onPick }: {
  visible: boolean;
  parks: PickerPark[];
  selected: string;
  onClose: () => void;
  onPick: (code: string) => void;
}) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const listRef = useRef<FlatList<Row>>(null);
  const railH = useRef(0);
  const lastLetter = useRef<string | null>(null);

  const words = useMemo(() => q.trim().toLowerCase().split(/\s+/).filter(Boolean), [q]);
  const searching = words.length > 0;

  // The rows, each one's offset, and where each letter starts.
  const { rows, offsets, letterRow, sticky } = useMemo(() => {
    // Every word has to match the name, a state (code or full name), or the
    // designation: "utah monument", "grand", "wy" (v2.1 redesign).
    const hit = (searching
      ? parks.filter(p => {
          const states = p.states.split(',').map(st => st.trim());
          const hay = [p.name, ...states, ...states.map(st => fullStateName(st)), p.designation ?? ''].join(' ').toLowerCase();
          return words.every(w => hay.includes(w));
        })
      : parks.slice()
    ).sort((a, b) => a.name.localeCompare(b.name));

    // Searching: National Parks, then Park Areas. Otherwise A to Z.
    const groups: { title: string; parks: PickerPark[] }[] = [];
    if (searching) {
      const np = hit.filter(p => p.is_national_park);
      const areas = hit.filter(p => !p.is_national_park);
      if (np.length) groups.push({ title: `National Parks (${np.length})`, parks: np });
      if (areas.length) groups.push({ title: `Park Areas (${areas.length})`, parks: areas });
    } else {
      for (const p of hit) {
        const l = letterOf(p.name);
        const last = groups[groups.length - 1];
        if (last?.title === l) last.parks.push(p);
        else groups.push({ title: l, parks: [p] });
      }
    }

    const rows: Row[] = [];
    const offsets: number[] = [];
    const letterRow = new Map<string, number>();
    const sticky: number[] = [];
    let y = LIST_PAD_TOP;
    for (const g of groups) {
      letterRow.set(g.title, rows.length);
      sticky.push(rows.length);
      offsets.push(y); y += HEADER_H;
      rows.push({ kind: 'header', key: `h-${g.title}`, title: g.title });
      for (const p of g.parks) {
        offsets.push(y); y += ROW_H;
        rows.push({ kind: 'park', key: p.park_code, park: p });
      }
    }
    return { rows, offsets, letterRow, sticky };
  }, [parks, words, searching]);

  const showRail = !searching && sticky.length > 1;

  // Opens on the park already picked, just under its letter.
  const startY = useMemo(() => {
    const i = rows.findIndex(r => r.kind === 'park' && r.park.park_code === selected);
    return i > 0 ? Math.max(0, offsets[i] - HEADER_H) : 0;
  // Only when the sheet opens, not on every search.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const jumpTo = useCallback((letter: string) => {
    // A letter with no parks goes to the next one that has some, then the last.
    let i = letterRow.get(letter);
    if (i == null) {
      const next = AZ.slice(AZ.indexOf(letter)).find(l => letterRow.has(l));
      i = next ? letterRow.get(next) : sticky[sticky.length - 1];
    }
    if (i == null) return;
    listRef.current?.scrollToOffset({ offset: offsets[i] - LIST_PAD_TOP, animated: false });
  }, [letterRow, offsets, sticky]);

  // One buzz per letter, as the finger crosses it.
  const pickAt = useCallback((y: number) => {
    if (railH.current <= 0) return;
    const letter = AZ[Math.min(AZ.length - 1, Math.max(0, Math.floor((y / railH.current) * AZ.length)))];
    if (letter === lastLetter.current) return;
    lastLetter.current = letter;
    setActiveLetter(letter);
    Haptics.selectionAsync();
    jumpTo(letter);
  }, [jumpTo]);

  const rail = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin(e => pickAt(e.y))
    .onUpdate(e => pickAt(e.y))
    .onFinalize(() => { lastLetter.current = null; setActiveLetter(null); }),
  [pickAt]);

  const close = () => { onClose(); setQ(''); };
  const letters = useMemo(() => new Set(letterRow.keys()), [letterRow]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {/* A modal is its own native root, so gestures need their own root view here. */}
      <GestureHandlerRootView style={[styles.container, { backgroundColor: C.surface, paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
        <View style={[styles.header, { borderBottomColor: C.hairline }]}>
          <TouchableOpacity accessibilityRole="button" onPress={close} hitSlop={8}>
            <Text style={{ fontSize: 17, color: C.inkMute }}>Cancel</Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>Which park?</Text>
          <View style={{ width: 64 }} />
        </View>

        <View style={[styles.search, { backgroundColor: C.surfaceAlt, borderColor: C.hairline }]}>
          <Ionicons name="search" size={15} color={C.inkMute} />
          <TextInput
            value={q} onChangeText={setQ} placeholder="Search by name, state, or type"
            placeholderTextColor={C.inkMute} style={{ flex: 1, fontSize: 15, color: C.ink }}
            autoCorrect={false} returnKeyType="search" clearButtonMode="never"
          />
          {q.length > 0 && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={17} color={C.inkMute} />
            </TouchableOpacity>
          )}
        </View>

        <View style={{ flex: 1, flexDirection: 'row' }}>
          <FlatList
            ref={listRef}
            data={rows}
            keyExtractor={r => r.key}
            stickyHeaderIndices={sticky}
            getItemLayout={(_, index) => ({
              length: rows[index]?.kind === 'header' ? HEADER_H : ROW_H,
              offset: offsets[index] ?? 0,
              index,
            })}
            contentOffset={{ x: 0, y: startY }}
            initialNumToRender={24}
            windowSize={11}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingTop: LIST_PAD_TOP, paddingBottom: 20 }}
            ListEmptyComponent={searching ? (
              <Text style={{ textAlign: 'center', marginTop: 40, fontSize: 15, color: C.inkMute }}>Nothing matches “{q.trim()}”.</Text>
            ) : null}
            renderItem={({ item }) => {
              if (item.kind === 'header') {
                return (
                  <View style={[styles.sectionHeader, { backgroundColor: C.surface }]}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: C.inkMute }}>{item.title}</Text>
                  </View>
                );
              }
              const p = item.park;
              const on = selected === p.park_code;
              const state2 = p.states.split(',')[0].trim().slice(0, 2).toUpperCase();
              const area = !p.is_national_park && p.designation;
              return (
                <TouchableOpacity
                  onPress={() => { onPick(p.park_code); close(); }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.row, { backgroundColor: on ? C.surfaceAlt : 'transparent', marginRight: showRail ? 0 : 10 }]}
                >
                  <View style={[styles.badge, { backgroundColor: C.primary }]}>
                    <Text style={{ color: C.onPrimary, fontWeight: '800', fontSize: 13 }}>{state2}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontWeight: '700', fontSize: 14.5, color: C.ink }} numberOfLines={1}>{p.name}</Text>
                    <Text style={{ fontSize: 13, color: C.inkMute }} numberOfLines={1}>
                      {statesLabel(p.states, area ? 18 : 34)}{area ? ` · ${p.designation}` : ''}
                    </Text>
                  </View>
                  {on && <Ionicons name="checkmark" size={17} color={C.primary} />}
                </TouchableOpacity>
              );
            }}
          />

          {showRail && (
            <GestureDetector gesture={rail}>
              <View
                style={styles.rail}
                onLayout={e => { railH.current = e.nativeEvent.layout.height; }}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="Jump to letter"
                accessibilityValue={{ text: activeLetter ?? 'A' }}
              >
                {/* Letters can't take the touch, so the drag is always the index's own. */}
                <View pointerEvents="none" style={styles.railLetters}>
                  {AZ.map(letter => (
                    <Text
                      key={letter}
                      style={[styles.railLetter, {
                        color: C.primary,
                        opacity: activeLetter === letter ? 1 : letters.has(letter) ? 0.7 : 0.25,
                        fontWeight: activeLetter === letter ? '800' : '700',
                        transform: [{ scale: activeLetter === letter ? 1.35 : 1 }],
                      }]}
                    >
                      {letter}
                    </Text>
                  ))}
                </View>
              </View>
            </GestureDetector>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 0.5,
  },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    margin: 12, borderRadius: 12, padding: 10, borderWidth: 0.5,
  },
  sectionHeader: { height: HEADER_H, justifyContent: 'center', paddingHorizontal: 24 },
  row: {
    height: ROW_H, flexDirection: 'row', alignItems: 'center', gap: 11,
    marginLeft: 10, paddingHorizontal: 10, borderRadius: 10,
  },
  badge: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // A wide strip, full height, so a touch anywhere down the right edge
  // lands on a letter: (y / height) * 26.
  rail: { width: 30, paddingVertical: 4 },
  railLetters: { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
  railLetter: { fontSize: 11, lineHeight: 13 },
});
