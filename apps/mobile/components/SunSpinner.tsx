import { useEffect, useRef, type ComponentType } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { LoopView, startLoop, stopLoop, type LoopViewProps } from '@/modules/core-animation-loop';
import { KEY_TIMES, SUN_DX, SUN_DY, SUN_LOOP_MS, T_HOLD } from '@/components/LoadingScreen';

// The app icon's emblem, small, with the launch screen's sun going around
// behind the peaks. Shown while the map's parks load. The shapes are the ones
// in scripts/splash/render.html, without the details too fine for this size.
// Core Animation runs the sun, so it keeps moving while the map is built.

const Loop = (LoopView ?? View) as ComponentType<LoopViewProps>;

const BOX = '0 0 100 100';
const INNER = 34.6; // the ring's inside edge, where the scene is clipped

export function SunSpinner({ size = 64, label = 'Loading' }: { size?: number; label?: string }) {
  const group = useRef(`spinner-${Math.random().toString(36).slice(2)}`).current;
  useEffect(() => {
    let gone = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => { if (!gone && !reduce) startLoop(group); });
    return () => { gone = true; stopLoop(group); };
  }, [group]);

  const k = size / 100;
  const inset = (50 - INNER) * k;
  const fill = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[styles.lift, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Svg width={size} height={size} viewBox={BOX} style={fill}>
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F6DE8A" />
            <Stop offset="0.35" stopColor="#C9962E" />
            <Stop offset="0.55" stopColor="#F2D27A" />
            <Stop offset="1" stopColor="#9A6E1E" />
          </LinearGradient>
        </Defs>
        <Circle cx={50} cy={50} r={48} fill="#14301F" />
        <Circle cx={50} cy={50} r={INNER} fill="#2F5540" />
        <Circle cx={50} cy={50} r={46} fill="none" stroke="url(#ring)" strokeWidth={6} />
        <Circle cx={50} cy={50} r={36} fill="none" stroke="url(#ring)" strokeWidth={2.4} />
      </Svg>

      <View style={{ position: 'absolute', left: inset, top: inset, width: INNER * 2 * k, height: INNER * 2 * k, borderRadius: INNER * k, overflow: 'hidden' }}>
        <Loop
          group={group}
          keyTimes={KEY_TIMES}
          duration={SUN_LOOP_MS}
          // Skips the launch screen's pause: the map is often ready in a second.
          timeOffset={T_HOLD}
          translateX={SUN_DX.map(d => d * k)}
          translateY={SUN_DY.map(d => d * k)}
          style={{ position: 'absolute', left: -inset, top: -inset, width: size, height: size }}
        >
          <Svg width={size} height={size} viewBox={BOX}>
            <Defs>
              <RadialGradient id="sun" cx="0.38" cy="0.35" r="0.7">
                <Stop offset="0" stopColor="#FFD27A" />
                <Stop offset="0.7" stopColor="#E89A33" />
                <Stop offset="1" stopColor="#C9741F" />
              </RadialGradient>
            </Defs>
            <Circle cx={66.5} cy={29} r={8.2} fill="url(#sun)" />
          </Svg>
        </Loop>
      </View>

      <Svg width={size} height={size} viewBox={BOX} style={fill}>
        <Defs>
          <ClipPath id="scene"><Circle cx={50} cy={50} r={INNER} /></ClipPath>
        </Defs>
        <G clipPath="url(#scene)">
          <G transform="translate(50 69) scale(1.07) translate(-50 -69)">
            <Path d="M61 46 L36 69 L66.3 69 L62.15 58.88 L63.3 56.58 L61.23 52.21Z" fill="#A39B79" />
            <Path d="M61 46 L61.23 52.21 L63.3 56.58 L62.15 58.88 L66.3 69 L88 69Z" fill="#E9E2C6" />
            <Path d="M43.5 33 L8 69 L50.6 69 L45.3 53.16 L47.1 49.56 L43.86 42.72Z" fill="#A39B79" />
            <Path d="M43.5 33 L43.86 42.72 L47.1 49.56 L45.3 53.16 L50.6 69 L72 69Z" fill="#E9E2C6" />
            <Path d="M43.5 33 L48.18 40.2 L46.02 39.12 L44.58 41.64 L42.78 39.48 L40.26 40.56Z" fill="#FFFDF4" />
          </G>
          <Path d="M0 69 C20 67.6 40 68.6 60 67.9 C75 67.4 88 68.3 100 67.7 V100 H0Z" fill="#234A33" />
          <Path
            d="M52 68.4 C56.5 69.6 57.5 71.2 54 73 C48.5 75.4 39.5 76.2 40 79.6 C40.6 83.2 53 84.4 58.5 88 C62 90.4 61.6 93 60.4 96 L35.6 96 C38 93.4 38 90.8 33.6 88 C28 84.6 23.6 81.8 26.4 77.8 C29.2 74.2 41.6 73 48.8 70.8 C51 70.1 51.4 69.2 49.8 68.5Z"
            fill="#D8B66E"
          />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // Lifts it off the map's colors, light or dark.
  lift: { backgroundColor: '#14301F', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
});
