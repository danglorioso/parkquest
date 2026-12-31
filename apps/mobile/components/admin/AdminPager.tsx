import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PagerLockProvider, SECTIONS, SectionShownProvider, type AdminSection } from '@/components/admin/AdminNav';

// The admin sections side by side, one screen wide each (Dan, Dec 30): swipe
// for the next one, or tap its tab to jump there. A section is made the first
// time it comes into view and then stays, so it keeps its filters and its
// place, but only the one showing loads or polls anything (useSectionFocus).

const indexOf = (s: AdminSection) => SECTIONS.findIndex(x => x.key === s);

export function AdminPager({ value, onChange, bodies }: {
  value: AdminSection; onChange: (s: AdminSection) => void; bodies: Record<AdminSection, React.ComponentType>;
}) {
  const scroll = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  // Off while a finger is reading a chart, which is also a sideways drag.
  const [locked, setLocked] = useState(false);
  const [made, setMade] = useState<ReadonlySet<AdminSection>>(() => new Set([value]));
  const at = useRef(indexOf(value));
  const dragging = useRef(false);
  const index = indexOf(value);
  // Only where it opens: a contentOffset that changed mid-swipe would pull the page back.
  const start = useRef<{ x: number; y: number } | null>(null);

  const make = useCallback((keys: AdminSection[]) => {
    setMade(prev => (keys.every(k => prev.has(k)) ? prev : new Set([...prev, ...keys])));
  }, []);

  // A tapped tab or card, or a new width (the iPad turning): go straight there.
  const lastWidth = useRef(0);
  useEffect(() => {
    make([SECTIONS[index].key]);
    if (!width || (at.current === index && lastWidth.current === width)) return;
    lastWidth.current = width;
    at.current = index;
    dragging.current = false;
    scroll.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width, make]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Only a swipe picks a section: turning the iPad scrolls too.
    if (!dragging.current || !width) return;
    const p = Math.max(0, Math.min(SECTIONS.length - 1, e.nativeEvent.contentOffset.x / width));
    make([SECTIONS[Math.floor(p)].key, SECTIONS[Math.ceil(p)].key]);
    const near = Math.round(p);
    if (near === at.current) return;
    at.current = near;
    Haptics.selectionAsync();
    onChange(SECTIONS[near].key);
  };

  return (
    <PagerLockProvider value={setLocked}>
      <View style={{ flex: 1 }} onLayout={e => {
        const w = e.nativeEvent.layout.width;
        dragging.current = false;
        start.current ??= { x: index * w, y: 0 };
        setWidth(w);
      }}>
        {width > 0 && (
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            directionalLockEnabled
            bounces={false}
            scrollsToTop={false}
            scrollEnabled={!locked}
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentOffset={start.current ?? undefined}
            scrollEventThrottle={16}
            onScrollBeginDrag={() => { dragging.current = true; }}
            onScroll={onScroll}
            onMomentumScrollEnd={() => { dragging.current = false; }}
          >
            {SECTIONS.map(s => (
              <View key={s.key} style={{ width }} accessibilityElementsHidden={s.key !== value}>
                {made.has(s.key) && <Page Body={bodies[s.key]} shown={s.key === value} />}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </PagerLockProvider>
  );
}

const Page = memo(function Page({ Body, shown }: { Body: React.ComponentType; shown: boolean }) {
  const body = useMemo(() => <Body />, [Body]);
  return <SectionShownProvider value={shown}>{body}</SectionShownProvider>;
});
