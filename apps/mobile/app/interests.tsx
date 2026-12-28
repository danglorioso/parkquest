import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { INTERESTS, type InterestId } from '@parkquest/types';
import { GlassButton } from '@/components/GlassButton';
import { LineIcon } from '@/components/LineIcon';
import { InterestTiles } from '@/components/InterestTiles';
import { STATIC as C, useColors } from '@/lib/palette';
import { activeInterests, cachedInterests, loadInterests, saveInterests } from '@/lib/interests';
import { showToast } from '@/lib/toast';

// Interests (v2.1 redesign): a large sheet opened from Explore's check-in card
// and its "Based on … · Edit" line (Settings → Interests later). Changes save
// when the sheet closes, however it closes.

export default function InterestsSheet() {
  const router = useRouter();
  const { primary } = useColors();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  // The check-in's Edit opens this with its suggestions ticked.
  const { from } = useLocalSearchParams<{ from?: string }>();

  const [picked, setPicked] = useState<Set<InterestId>>(() => new Set(activeInterests(cachedInterests())));
  const initial = useRef<string | null>(cachedInterests() ? [...picked].sort().join() : null);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;

  // Opened before Explore loaded them: load now.
  useEffect(() => {
    if (initial.current !== null) return;
    (async () => {
      const tok = await getTokenRef.current();
      const s = tok ? await loadInterests(tok) : null;
      const ids = new Set(activeInterests(s));
      initial.current = [...ids].sort().join();
      setPicked(ids);
    })();
  }, []);

  // Save on the way out (Done, ✕ or a swipe down). Answering from the check-in
  // also dismisses it, even with nothing changed.
  useEffect(() => () => {
    const ids = INTERESTS.map(i => i.id).filter(id => pickedRef.current.has(id));
    const changed = initial.current !== null && ids.slice().sort().join() !== initial.current;
    const fromCheckIn = from === 'checkin';
    if (!changed && !fromCheckIn) return;
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const ok = await saveInterests(tok, {
        interests: ids,
        ...(fromCheckIn && { check_in_dismissed: true as const }),
      });
      if (!ok) showToast('Could not save your interests', 'error');
      else if (changed) showToast('Interests saved');
    })();
  }, [from]);

  const toggle = (id: InterestId) => setPicked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // The ScrollView is the sheet's root: on iOS a formSheet lays its content
  // out without a fixed height, so a flex column with a pinned footer ends up
  // drawn on top of itself. Done follows the tiles instead.
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} onAccessibilityEscape={() => router.back()}>
      <View style={styles.header}>
        {/* No "Settings" kicker: the sheet opens from Explore's Edit as
            well as Settings, so it stands on its own (Dan, Dec 23). */}
        <Text accessibilityRole="header" style={styles.title}>Interests</Text>
        {/* A ✓, not a ✕ (Dan, Dec 5): closing saves, and this way there's
            no scrolling past every interest to the Done button. */}
        <GlassButton
          style={styles.close}
          onPress={() => router.back()}
          tintColor={primary}
          fallbackColor={primary}
          accessibilityLabel="Save interests"
        >
          <LineIcon name="check" size={20} strokeWidth={2.4} color="#FFFBF1" />
        </GlassButton>
      </View>
      <Text style={styles.intro}>These shape Picked for you on Explore. Pick as many as you like.</Text>

      <InterestTiles picked={picked} onToggle={toggle} style={styles.grid} />

      <TouchableOpacity accessibilityRole="button"
        style={[styles.done, { backgroundColor: primary }]}
        onPress={() => router.back()}
        activeOpacity={0.85}
      >
        <Text style={styles.doneText}>Done</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: C.bg },
  content: { paddingBottom: 34 },
  // Settings' 22 now that the title is one line (it was 30 while a kicker
  // sat above it, which crowded the grabber at 22).
  header: {
    paddingTop: 22, paddingHorizontal: 18,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  close: {
    width: 38, height: 38, borderRadius: 19, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  intro: { paddingTop: 6, paddingHorizontal: 18, fontSize: 14, lineHeight: 20, color: C.inkSoft },
  grid: { padding: 18, paddingTop: 14 },
  done: { marginHorizontal: 18, marginTop: 4, minHeight: 52, paddingVertical: 6, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
});
