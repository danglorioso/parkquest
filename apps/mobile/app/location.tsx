import { useEffect, useRef } from 'react';
import { Animated, Easing, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import Svg, { Circle, Path } from 'react-native-svg';
import { STATIC as C, useColors } from '@/lib/palette';
import { finishLocationPrimer, type PrimerMode } from '@/lib/locationPrimer';

// The location primer sheet (v2.1 redesign), opened by
// ensureLocationPermission() in lib/locationPrimer.ts. A small native sheet
// sized to its content (SHEET.fit).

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
      <PinOverPeaks />
      <Text accessibilityRole="header" style={styles.title}>{denied ? 'Location is off' : 'See what’s close'}</Text>
      <Text style={styles.body}>
        {denied
          ? 'To sort by distance and see yourself on the map, turn on location for ParkQuest in Settings. Choose “While using the app”.'
          : 'ParkQuest uses your location to sort parks by distance and show where you are on the map. It’s never shared with anyone.'}
      </Text>
      <View style={styles.buttons}>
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

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: C.bg,
    paddingTop: 30, paddingHorizontal: 22, paddingBottom: 34,
    alignItems: 'center', gap: 10,
  },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 21, color: C.inkSoft, textAlign: 'center', maxWidth: 310 },
  buttons: { alignSelf: 'stretch', gap: 8, marginTop: 10 },
  primary: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '800', color: '#FFFBF1' },
  secondary: { height: 46, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '600', color: C.inkMute },
});
