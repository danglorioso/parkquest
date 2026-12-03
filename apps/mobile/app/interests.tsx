import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { INTERESTS, type InterestId } from '@parkquest/types';
import { GlassIconBg } from '@/components/GlassIconBg';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { STATIC as C, dyn, useColors } from '@/lib/palette';
import { activeInterests, cachedInterests, loadInterests, saveInterests } from '@/lib/interests';
import { showToast } from '@/lib/toast';

// Interests (v3 redesign): a large sheet opened from Explore's check-in card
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>Settings</Text>
          <Text style={styles.title}>Interests</Text>
        </View>
        <TouchableOpacity style={styles.close} onPress={() => router.back()} accessibilityLabel="Close">
          <GlassIconBg />
          <LineIcon name="x" size={20} color={C.ink} />
        </TouchableOpacity>
      </View>
      <Text style={styles.intro}>These shape Picked for you on Explore. Pick as many as you like.</Text>

      <View style={styles.grid}>
        {INTERESTS.map(i => {
          const on = picked.has(i.id);
          return (
            <TouchableOpacity
              key={i.id}
              style={[styles.tile, on && styles.tileOn]}
              onPress={() => toggle(i.id)}
              activeOpacity={0.8}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[styles.tileIcon, on && { backgroundColor: C.visited }]}>
                {isLineIconName(i.icon) && (
                  <LineIcon name={i.icon} size={21} color={on ? '#FFFBF1' : C.inkSoft} />
                )}
              </View>
              <View>
                <Text style={styles.tileLabel}>{i.label}</Text>
                <Text style={styles.tileDesc}>{i.description}</Text>
              </View>
              <View style={[styles.check, on && styles.checkOn]}>
                {on && <LineIcon name="check" size={13} strokeWidth={2.6} color="#FFFBF1" />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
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
  header: {
    paddingTop: 22, paddingHorizontal: 18,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  kicker: { fontSize: 15, fontWeight: '600', color: C.inkMute },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  close: {
    width: 38, height: 38, borderRadius: 19, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  intro: { paddingTop: 6, paddingHorizontal: 18, fontSize: 14, lineHeight: 20, color: C.inkSoft },
  grid: {
    padding: 18, paddingTop: 14,
    flexDirection: 'row', flexWrap: 'wrap', gap: 10,
  },
  tile: {
    flexBasis: '45%', flexGrow: 1,
    borderRadius: 18, padding: 14, gap: 12,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  tileOn: {
    borderWidth: 1.5, borderColor: C.visited,
    backgroundColor: dyn('rgba(47,122,74,0.09)', 'rgba(79,167,108,0.14)'),
  },
  tileIcon: {
    width: 42, height: 42, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surfaceAlt,
  },
  tileLabel: { fontSize: 15, fontWeight: '800', color: C.ink },
  tileDesc: { fontSize: 12, lineHeight: 16, color: C.inkMute, marginTop: 2 },
  check: {
    position: 'absolute', top: 12, right: 12,
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 1.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  checkOn: { backgroundColor: C.visited, borderColor: C.visited },
  done: { marginHorizontal: 18, marginTop: 4, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
});
