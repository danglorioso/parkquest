import { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View, useColorScheme, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  answerFavorite, favoriteAnswersLeft, favoriteToCompare, shortParkName, startFavoriteSearch,
  type FavoritePark, type FavoritePlace,
} from '@parkquest/types';
import { Modal } from '@/components/Modal';
import { Text } from '@/components/Text';
import { GlassButton } from '@/components/GlassButton';
import { ParkStamp, stampSeed } from '@/components/ParkStamp';
import { npsImage } from '@/lib/npsImage';
import { STATIC as C, useColors } from '@/lib/palette';
import { parkColor } from '@/lib/parkColors';
import { statesLabel } from '@/lib/stateNames';

// This or that (2.2): places one park in your favorites by comparing it with
// ones already there, two at a time, with your own photos where you have them.
// Always optional: the list can be put in order by hand too.
export function FavoritePicks({ park, ranked, photoOf, onPlace, onClose }: {
  park: FavoritePark;
  /** The list to place it in, without it. */
  ranked: FavoritePark[];
  photoOf: (park: FavoritePark) => string | null;
  onPlace: (place: FavoritePlace) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <Picks park={park} ranked={ranked} photoOf={photoOf} onPlace={onPlace} onClose={onClose} />
      </SafeAreaProvider>
    </Modal>
  );
}

function Picks({ park, ranked: current, photoOf, onPlace, onClose }: Parameters<typeof FavoritePicks>[0]) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { primary } = useColors();
  const isDark = useColorScheme() === 'dark';
  // The list as it was at the start: saving the answer changes the page's copy.
  const [ranked] = useState(current);
  // Every step so far, so Undo can go back one.
  const [steps, setSteps] = useState(() => [startFavoriteSearch(ranked.length)]);
  const search = steps[steps.length - 1];
  const mid = favoriteToCompare(search);
  const other = mid === null ? null : ranked[mid];
  const left = favoriteAnswersLeft(search);

  const answer = (a: 'new' | 'ranked' | 'close') => {
    Haptics.selectionAsync().catch(() => {});
    const next = answerFavorite(search, a);
    setSteps(s => [...s, next]);
    if (favoriteToCompare(next) !== null) return;
    onPlace(next.lo > 0 ? { after: ranked[next.lo - 1].park_code } : { before: ranked[0].park_code });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // The new park isn't always on the same side, so people read both.
  const pair = useMemo(() => {
    if (!other) return [];
    const two = [{ p: park, a: 'new' as const }, { p: other, a: 'ranked' as const }];
    return steps.length % 2 ? two : two.reverse();
  }, [park, other, steps.length]);
  const sideBySide = width > height;

  return (
    <View style={[st.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]} onAccessibilityEscape={onClose}>
      <View style={st.bar}>
        <GlassButton style={st.close} onPress={onClose} accessibilityLabel="Close">
          <Ionicons name="close" size={20} color={C.ink} />
        </GlassButton>
      </View>

      {other ? (
        <>
          <Text style={st.title} accessibilityRole="header">Which would you go back to first?</Text>
          <Text style={st.sub}>{left === 1 ? 'Last one' : `Up to ${left} more`}</Text>
          <View style={[st.pair, sideBySide && { flexDirection: 'row' }]}>
            {pair.map(({ p, a }) => {
              const photo = photoOf(p) ?? npsImage(p.image_url);
              return (
                <TouchableOpacity
                  key={p.park_code}
                  style={[st.choice, { backgroundColor: parkColor(p.park_code) }]}
                  onPress={() => answer(a)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`${shortParkName(p.name)}, ${statesLabel(p.states)}`}
                >
                  {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={p.park_code} /> : null}
                  <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
                  <View style={st.choiceText}>
                    <Text style={st.choiceName} numberOfLines={2}>{shortParkName(p.name)}</Text>
                    <Text style={st.choiceState} numberOfLines={1}>{statesLabel(p.states, 30)}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={st.foot}>
            {steps.length > 1 && (
              <TouchableOpacity onPress={() => setSteps(s => s.slice(0, -1))} hitSlop={10} activeOpacity={0.6} accessibilityRole="button">
                <Text style={st.footText}>Undo</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => answer('close')} hitSlop={10} activeOpacity={0.6} accessibilityRole="button">
              <Text style={st.footText}>Too close to say</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <View style={st.done}>
          <ParkStamp parkCode={park.park_code} name={park.name} states={park.states} colorIdx={stampSeed(park.park_code)} size={170} idSuffix="-placed" dark={isDark} />
          <Text style={st.doneTitle} accessibilityRole="header">
            {shortParkName(park.name)} is number {search.lo + 1}
          </Text>
          <TouchableOpacity style={[st.btn, { backgroundColor: primary }]} onPress={onClose} activeOpacity={0.85} accessibilityRole="button">
            <Text style={st.btnText}>Done</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, paddingHorizontal: 20 },
  bar: { flexDirection: 'row' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: C.ink, marginTop: 14 },
  sub: { fontSize: 15, color: C.inkMute, marginTop: 3 },
  pair: { flex: 1, gap: 12, marginTop: 16, width: '100%', maxWidth: 900, alignSelf: 'center' },
  choice: { flex: 1, borderRadius: 22, overflow: 'hidden' },
  choiceText: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  choiceName: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: '#FFFBF1' },
  choiceState: { fontSize: 14, color: 'rgba(255,251,241,0.85)', marginTop: 1 },
  foot: { flexDirection: 'row', justifyContent: 'center', gap: 32, paddingTop: 18, paddingBottom: 4 },
  footText: { fontSize: 16, fontWeight: '700', color: C.inkSoft },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  doneTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center', color: C.ink },
  btn: { minHeight: 50, paddingVertical: 8, paddingHorizontal: 44, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '800', color: C.onPrimary },
});
