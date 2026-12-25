import { useEffect, useRef, useState } from 'react';
import {
  Animated, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon } from '@/components/LineIcon';
import { STATIC as C, usePalette, useColors } from '@/lib/palette';
import { theme } from '@/lib/theme';
import { WHATS_NEW, markWhatsNewSeen } from '@/lib/whatsNew';

// What's new (v2.1 redesign): a sheet after an update, once per version
// (lib/whatsNew.ts). Plain rows with one left edge: icon, name, one sentence.
export default function WhatsNewSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  // The button grows with the text size, so the footer is measured.
  const [footerHeight, setFooterHeight] = useState(0);
  // A round arrow over the notes' bottom edge while their last line is still
  // out of view (Dan, Dec 25), so a scrolling sheet reads as one.
  const [moreBelow, setMoreBelow] = useState(false);
  const arrowOpacity = useRef(new Animated.Value(0)).current;
  const scroll = useRef({ y: 0, viewport: 0, content: 0 });
  const checkMore = () => {
    const { y, viewport, content } = scroll.current;
    const more = viewport > 0 && content - (y + viewport) > 4;
    setMoreBelow(prev => (prev === more ? prev : more));
  };
  useEffect(() => {
    Animated.timing(arrowOpacity, { toValue: moreBelow ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [moreBelow, arrowOpacity]);
  const { primary } = useColors();
  const { paletteId } = usePalette();
  const { version } = useLocalSearchParams<{ version?: string }>();
  const release = version ? WHATS_NEW[version] : undefined;

  // Seen as soon as it shows, so it never comes back, even if the app is
  // closed with the sheet open.
  useEffect(() => { if (version) markWhatsNewSeen(version); }, [version]);

  if (!release) return null;

  // The sheet sizes itself to its content (SHEET.fit), up to the screen's
  // height less both safe areas (iOS leaves the bottom one out of a sheet's
  // height), and clips anything taller. So with a larger text size the
  // notes scroll and the button stays below them, always in view.
  const bottomPad = Math.max(insets.bottom, 16) + 18;
  const footer = footerHeight || BUTTON_GAP + BUTTON_HEIGHT + bottomPad;
  const maxNotesHeight = Math.max(160, height - insets.top - insets.bottom - TOP_PAD - footer);

  return (
    <View style={styles.sheet} collapsable={false} onAccessibilityEscape={() => router.back()}>
      {/* The sheet's top padding, as its own view: react-native-screens
          stretches a ScrollView it finds along the first-child chain to the
          whole sheet, and this keeps the notes' ScrollView off that chain. */}
      <View style={{ height: TOP_PAD }} collapsable={false} />
      <ScrollView
        ref={scrollRef}
        style={[styles.notes, { maxHeight: maxNotesHeight }]}
        contentContainerStyle={styles.content}
        scrollEventThrottle={32}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => { scroll.current.y = e.nativeEvent.contentOffset.y; checkMore(); }}
        onLayout={e => { scroll.current.viewport = e.nativeEvent.layout.height; checkMore(); }}
        onContentSizeChange={(_w, h) => { scroll.current.content = h; checkMore(); }}
      >
        <Text style={styles.version}>Version {version}</Text>
        <Text accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.6}>{release.title}</Text>
        <Text style={styles.intro}>{release.intro}</Text>
        <View style={styles.items}>
          {release.items.map(item => (
            <View key={item.title} style={styles.item}>
              <View style={styles.icon}>
                <LineIcon name={item.icon} size={24} strokeWidth={1.9} color={theme.primaryText[paletteId]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemBody}>{item.body}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View
        style={[styles.footer, { paddingBottom: bottomPad }]}
        onLayout={e => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h !== footerHeight) setFooterHeight(h);
        }}
      >
        <Animated.View
          style={[styles.arrowWrap, { opacity: arrowOpacity }]}
          pointerEvents={moreBelow ? 'box-none' : 'none'}
          accessibilityElementsHidden={!moreBelow}
          importantForAccessibility={moreBelow ? 'auto' : 'no-hide-descendants'}
        >
          <TouchableOpacity
            onPress={() => {
              const { y, viewport } = scroll.current;
              scrollRef.current?.scrollTo({ y: y + Math.max(80, viewport - 60), animated: true });
            }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Show more"
            hitSlop={8}
          >
            {/* Dynamic colors on a plain view, not the animated one. */}
            <View style={styles.arrow}>
              <View style={{ transform: [{ rotate: '-90deg' }] }}>
                <LineIcon name="chevLeft" size={20} strokeWidth={2.2} color={C.ink} />
              </View>
            </View>
          </TouchableOpacity>
        </Animated.View>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: primary }]}
          onPress={() => router.back()}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const TOP_PAD = 34;
const BUTTON_HEIGHT = 52;
const BUTTON_GAP = 32;
const ARROW = 40;

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.bg },
  notes: { flexGrow: 0 },
  content: { paddingHorizontal: 26, maxWidth: 560, width: '100%', alignSelf: 'center' },
  footer: { paddingTop: BUTTON_GAP, paddingHorizontal: 26, maxWidth: 560, width: '100%', alignSelf: 'center' },
  version: { fontSize: 14, fontWeight: '600', color: C.inkMute },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: C.ink, marginTop: 4 },
  intro: { fontSize: 16, lineHeight: 22, color: C.inkSoft, marginTop: 8 },
  items: { marginTop: 26, gap: 20 },
  item: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  icon: { width: 28, alignItems: 'center', paddingTop: 1 },
  itemTitle: { fontSize: 17, fontWeight: '700', color: C.ink },
  itemBody: { fontSize: 15, lineHeight: 21, color: C.inkSoft, marginTop: 2 },
  // Floats over the bottom of the notes, centered above the button.
  arrowWrap: { position: 'absolute', top: -(ARROW + 4), left: 0, right: 0, alignItems: 'center' },
  arrow: {
    width: ARROW, height: ARROW, borderRadius: ARROW / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.hairline,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  button: { minHeight: BUTTON_HEIGHT, paddingVertical: 12, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
});
