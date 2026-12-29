import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Text } from '@/components/Text';
import { STATIC as C } from '@/lib/palette';
import { GOLD_INK, st } from '@/components/admin/AdminKit';
import { SECTIONS, type AdminSection } from '@/components/admin/AdminNav';

// The admin sections as a row of tabs in the gold strip, one tap apart. The
// row scrolls sideways where they don't all fit, and keeps the open one and
// its neighbors in view. It sits outside the sections, so it holds its place
// when one replaces another.

export function AdminTabs({ value, onChange }: { value: AdminSection; onChange: (s: AdminSection) => void }) {
  const scroll = useRef<ScrollView>(null);
  const spots = useRef<Partial<Record<AdminSection, { x: number; w: number }>>>({});
  const width = useRef(0);

  const center = (key: AdminSection, animated: boolean) => {
    const s = spots.current[key];
    if (s && width.current) scroll.current?.scrollTo({ x: Math.max(0, s.x + s.w / 2 - width.current / 2), animated });
  };
  // Also when a card on the dashboard opens a section.
  useEffect(() => { center(value, true); }, [value]);

  return (
    <View style={st.bar}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={e => { width.current = e.nativeEvent.layout.width; center(value, false); }}
        contentContainerStyle={{ paddingHorizontal: 6 }}
        accessibilityRole="tablist"
      >
        {SECTIONS.map(s => {
          const on = s.key === value;
          return (
            <Pressable
              key={s.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onLayout={e => {
                spots.current[s.key] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
                if (on) center(s.key, false);
              }}
              onPress={() => { if (!on) { Haptics.selectionAsync(); onChange(s.key); } }}
              style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 12 }}
            >
              <Text style={{ fontSize: 15.5, fontWeight: on ? '700' : '500', color: on ? C.ink : C.inkSoft }}>{s.label}</Text>
              {on && <View style={{ position: 'absolute', left: 12, right: 12, bottom: 0, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: GOLD_INK }} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
