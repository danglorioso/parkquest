import { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  const { primary } = useColors();
  const { paletteId } = usePalette();
  const { version } = useLocalSearchParams<{ version?: string }>();
  const release = version ? WHATS_NEW[version] : undefined;

  // Seen as soon as it shows, so it never comes back, even if the app is
  // closed with the sheet open.
  useEffect(() => { if (version) markWhatsNewSeen(version); }, [version]);

  if (!release) return null;
  return (
    // A plain view, not a scroll view: the sheet sizes itself to it
    // (SHEET.fit), like the location primer.
    <View style={styles.sheet} collapsable={false} onAccessibilityEscape={() => router.back()}>
      <View style={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 18 }]}>
        <Text style={styles.version}>Version {version}</Text>
        <Text accessibilityRole="header" style={styles.title}>{release.title}</Text>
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

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.bg },
  content: { paddingTop: 34, paddingHorizontal: 26, maxWidth: 560, width: '100%', alignSelf: 'center' },
  version: { fontSize: 14, fontWeight: '600', color: C.inkMute },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: C.ink, marginTop: 4 },
  intro: { fontSize: 16, lineHeight: 22, color: C.inkSoft, marginTop: 8 },
  items: { marginTop: 26, gap: 20 },
  item: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  icon: { width: 28, alignItems: 'center', paddingTop: 1 },
  itemTitle: { fontSize: 17, fontWeight: '700', color: C.ink },
  itemBody: { fontSize: 15, lineHeight: 21, color: C.inkSoft, marginTop: 2 },
  button: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 32 },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
});
