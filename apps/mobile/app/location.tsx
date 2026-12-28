import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import Svg, { Circle, Path } from 'react-native-svg';
import { MoreBelowArrow, useMoreBelow } from '@/components/MoreBelowArrow';
import { STATIC as C, useColors } from '@/lib/palette';
import { useFitSheetMaxHeight } from '@/lib/sheets';
import { finishLocationPrimer, type PrimerMode } from '@/lib/locationPrimer';

// The location primer sheet (v2.1 redesign), opened by
// ensureLocationPermission() in lib/locationPrimer.ts. A small native sheet
// sized to its content (SHEET.fit). With a larger text size the words scroll
// and the buttons stay below them (see useFitSheetMaxHeight).

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// A pin over the peaks, with a soft pulse where it lands.
function PinOverPeaks() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, {
      toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Svg width={120} height={92} viewBox="0 0 120 92">
      <Path d="M4 86 38 38l18 22 14-14 46 40Z" fill="#2F5B45" opacity={0.55} />
      <Path d="M28 86 56 52l14 16 12-10 34 28Z" fill="#2F7A4A" opacity={0.8} />
      <AnimatedCircle
        cx={60} cy={62} fill="#5DB582"
        r={pulse.interpolate({ inputRange: [0, 1], outputRange: [10, 22] })}
        opacity={pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] })}
      />
      <Path d="M60 14c-11 0-19 8.4-19 18.6C41 46 60 64 60 64s19-18 19-31.4C79 22.4 71 14 60 14Z" fill="#E8A13F" />
      <Circle cx={60} cy={32.5} r={7} fill="#FFF8E6" />
    </Svg>
  );
}

export default function LocationPrimer() {
  const router = useRouter();
  const { primary } = useColors();
  const { mode } = useLocalSearchParams<{ mode?: PrimerMode }>();
  const denied = mode === 'denied';
  const maxHeight = useFitSheetMaxHeight();
  const scrollRef = useRef<ScrollView>(null);
  const { moreBelow, scrollDown, scrollProps } = useMoreBelow(scrollRef);
  // The buttons grow with the text size, so the footer is measured.
  const [footerHeight, setFooterHeight] = useState(0);
  const footer = footerHeight || FOOTER_GAP + 52 + 8 + 46 + BOTTOM_PAD;
  const maxWordsHeight = Math.max(140, maxHeight - TOP_PAD - footer);

  // However the sheet closes, the caller gets an answer (a swipe down is "not now").
  useEffect(() => () => finishLocationPrimer(false), []);

  const allow = async () => {
    if (denied) {
      finishLocationPrimer(false);
      router.back();
      Linking.openSettings();
      return;
    }
    const { status } = await Location.requestForegroundPermissionsAsync();
    finishLocationPrimer(status === 'granted');
    router.back();
  };

  const notNow = () => {
    finishLocationPrimer(false);
    router.back();
  };

  return (
    <View style={styles.sheet} collapsable={false} onAccessibilityEscape={() => router.back()}>
      {/* Top padding as its own view, to keep the ScrollView off the
          first-child chain (see useFitSheetMaxHeight). */}
      <View style={{ height: TOP_PAD }} collapsable={false} />
      <ScrollView
        ref={scrollRef}
        style={[styles.words, { maxHeight: maxWordsHeight }]}
        contentContainerStyle={styles.content}
        {...scrollProps}
      >
        <PinOverPeaks />
        <Text accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={1.6}>{denied ? 'Location is off' : 'See what’s close'}</Text>
        <Text style={styles.body}>
          {denied
            ? 'To sort by distance and see yourself on the map, turn on location for ParkQuest in Settings. Choose “While using the app”.'
            : 'ParkQuest uses your location to sort parks by distance and show where you are on the map. It’s never shared with anyone.'}
        </Text>
      </ScrollView>
      <View
        style={styles.buttons}
        onLayout={e => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h !== footerHeight) setFooterHeight(h);
        }}
      >
        <MoreBelowArrow visible={moreBelow} onPress={scrollDown} />
        <TouchableOpacity accessibilityRole="button" style={[styles.primary, { backgroundColor: primary }]} onPress={allow} activeOpacity={0.85}>
          <Text style={styles.primaryText}>{denied ? 'Open Settings' : 'Allow location'}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={styles.secondary} onPress={notNow} activeOpacity={0.6}>
          <Text style={styles.secondaryText}>Not now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const TOP_PAD = 30;
const FOOTER_GAP = 20;
const BOTTOM_PAD = 34;

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.bg },
  words: { flexGrow: 0 },
  content: { paddingHorizontal: 22, alignItems: 'center', gap: 10 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 21, color: C.inkSoft, textAlign: 'center', maxWidth: 310 },
  buttons: { gap: 8, paddingTop: FOOTER_GAP, paddingHorizontal: 22, paddingBottom: BOTTOM_PAD },
  primary: { minHeight: 52, paddingVertical: 12, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1', textAlign: 'center' },
  secondary: { minHeight: 46, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '600', color: C.inkMute, textAlign: 'center' },
});
