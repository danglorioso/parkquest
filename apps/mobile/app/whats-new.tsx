import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineIcon } from '@/components/LineIcon';
import { MoreBelowArrow, useMoreBelow } from '@/components/MoreBelowArrow';
import { STATIC as C, usePalette, useColors } from '@/lib/palette';
import { theme } from '@/lib/theme';
import { markWhatsNewSeen, releaseFor } from '@/lib/whatsNew';
import { useFitSheetMaxHeight } from '@/lib/sheets';

// What's new (v2.1 redesign): a sheet after an update, once per version
// (lib/whatsNew.ts). Plain rows with one left edge: icon, name, one sentence.
export default function WhatsNewSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const maxHeight = useFitSheetMaxHeight();
  const scrollRef = useRef<ScrollView>(null);
  const { moreBelow, scrollDown, scrollProps } = useMoreBelow(scrollRef);
  // The button grows with the text size, so the footer is measured.
  const [footerHeight, setFooterHeight] = useState(0);
  const { primary } = useColors();
  const { paletteId } = usePalette();
  // The versions to cover, oldest first: more than one after skipping an update.
  const { versions } = useLocalSearchParams<{ versions?: string }>();
  const list = versions ? versions.split(',') : [];
  const version = list[list.length - 1];
  const release = releaseFor(list);

  // Seen as soon as it shows, so it never comes back, even if the app is
  // closed with the sheet open.
  useEffect(() => { if (version) markWhatsNewSeen(version); }, [version]);

  if (!release) return null;

  // The sheet sizes itself to its content (SHEET.fit) and clips anything
  // taller than it can be, so with a larger text size the notes scroll and
  // the button stays below them, always in view.
  const bottomPad = Math.max(insets.bottom, 16) + 18;
  const footer = footerHeight || BUTTON_GAP + BUTTON_HEIGHT + bottomPad;
  const maxNotesHeight = Math.max(160, maxHeight - TOP_PAD - footer);

  return (
    <View style={styles.sheet} collapsable={false} onAccessibilityEscape={() => router.back()}>
      {/* The sheet's top padding, as its own view, keeps the ScrollView off
          the first-child chain (see useFitSheetMaxHeight). */}
      <View style={{ height: TOP_PAD }} collapsable={false} />
      <ScrollView
        ref={scrollRef}
        style={[styles.notes, { maxHeight: maxNotesHeight }]}
        contentContainerStyle={styles.content}
        {...scrollProps}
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
        <MoreBelowArrow visible={moreBelow} onPress={scrollDown} />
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
  button: { minHeight: BUTTON_HEIGHT, paddingVertical: 12, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1', textAlign: 'center' },
});
