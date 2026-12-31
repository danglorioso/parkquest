import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, StyleSheet, TouchableOpacity, View, type TextStyle } from 'react-native';
import { Text } from '@/components/Text';
import { loopTilt, MAX_TILT_DELTA } from '@/lib/tilt';
import { DeviceMotion } from 'expo-sensors';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useAvatarExpandViewer, useAvatarLift } from '@/lib/avatarViewer';
import { GlassButton } from '@/components/GlassButton';
import { TeamStar } from '@/components/AdminStar';
import { statLabel } from '@/lib/a11y';
import { NATIONAL_PARK_COUNT } from '@parkquest/types';

// The passport card's face (v2.1 redesign): a static microprint band, the
// share button in the corner under it, the holder row (foil-ringed avatar,
// the passport label, name, @handle),
// three foil stats, a progress bar of one tick per National Park and the MRZ lines.
//
// Drawn once, inside the passport cover in components/PassportBackdrop.tsx.
// The profile tab shows it through a hole in its own page, so it reports
// where its avatar, stats and share button are (the page floats its own tap
// targets over them while the passport is closed).
//
// Colors are the design's (Dan, Dec 4: match it exactly): an olive cover,
// warm cream type, and gold-to-peach foil. The motion-driven shimmer is
// HolographicShine's, behind the card, and stays exactly as it is.

/** The passport cover's green (the design's, warmer than the app's primary). */
export const PASSPORT_COVER = '#2F4430';
/**
 * The passport card's corner radius everywhere it appears (v2.1.1 §2.1.1.10):
 * You (the hole the page cuts), someone else's profile, onboarding and the
 * share preview. Every layer inside is clipped to it.
 */
export const PASSPORT_CARD_RADIUS = 24;
/** The design's line work behind the face, for HolographicShine: dense gold
    guilloche over a pale sage seal, with the tilt shimmer kept faint at rest.
    Shared by the You page's cover and everyone else's card. */
export const PASSPORT_LINES = {
  fineWaves: { gap: 8.5, amp: 4, wavelength: 80 },
  // Kept quiet so the type reads at full size (Dan, Dec 5), and quieter
  // again for contrast behind the name and numbers (Dan, Dec 23).
  waveInk: 'rgba(222,190,128,0.17)',
  sealInk: 'rgba(190,214,170,0.19)',
  lineIntensity: 0.06,
} as const;
/** The seal's place on a card this wide: its outer ring about a fifth of the
    width, centered 86% across, running off the right edge. */
export const passportSeal = (cardW: number, cy: number) => ({ cx: cardW * 0.86, cy, r: Math.round(cardW * 0.128) });
const CREAM = '#FFFCF2';
// Warm cream-beige for the small type, as in the design.
const CREAM_SOFT = '#CDC4B1';
const CREAM_MRZ = 'rgba(232,226,204,0.78)';
const RULE = 'rgba(232,226,204,0.32)';
/** The face's type colors, for things drawn beside it (the share image). */
export const PASSPORT_INK = {
  cream: '#FFFCF2', soft: '#CDC4B1', mrz: 'rgba(232,226,204,0.78)', gold: '#EFCB80',
} as const;
// Gold foil, peach at one end and pale gold at the other.
const FOIL = ['#ECB6A2', '#E2AB55', '#EFCB80', '#F3DA9F'] as const;
// The microprint band: the same foil, repeated so it ripples along the line.
const BAND_FOIL = ['#E2B29C', '#E3AC6C', '#E9C389', '#E2B29C', '#E3AC6C', '#E9C389', '#E2B29C'] as const;
// Avatar ring: peach on the left, gold over the top, pale gold on the right.
const RING = ['#EDB8A0', '#E4AC70', '#F4DDA7'] as const;
const TICK_ON = '#EAB9B3';
const TICK_OFF = 'rgba(255,251,241,0.13)';
// Behind the initials when there's no photo, as in the design.
const AVATAR_SAGE = '#7F9766';
// The share button's glass is tinted sage, as in the design.
const SHARE_TINT = '#6B8A61';

// Roomier since Dec 5 (Dan: the passport is the You page's biggest feature).
const BAND_H = 34;
const PAD_H = 20;
const PAD_TOP = 28;
const AVATAR = 60;
const SHARE = 34;
// Stat columns, as in the design (National Parks needs room for "/65").
// Your own passport adds Friends as a fourth (Dan, Dec 23): equal quarters,
// with National Parks and Park Areas on two lines (Dan, Dec 26).
const STAT_FLEX_3 = [1.25, 1, 0.7];
const STAT_FLEX_4 = [1, 1, 1, 1];
const statFlex = (count: number) => (count >= 4 ? STAT_FLEX_4 : STAT_FLEX_3);
const STAT_GAP = 6;

// The share button's top, just under the band and its rule (Dan, Dec 23:
// in its own corner, not on the name's line, so long names get the width).
const SHARE_TOP = BAND_H + 1 + 6;

/** Where the share button sits on the face, so the profile page can float a
    tap target over it while the passport is closed. */
export const PASSPORT_SHARE_TARGET = { top: SHARE_TOP, right: PAD_H, size: SHARE };

export interface PassportFaceStat {
  label: string;
  value: string;
  /** Smaller, muted text after the value, e.g. "65" for "16 / 65". */
  of?: string;
  onPress?: () => void;
}

/** A box on the face, relative to the face's parent (the passport card
    block, which is exactly what the profile page's hole shows). */
export interface PassportStatsRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Per-stat hit boxes (in stats order) inside the stats row's rect, for a
    face showing `count` stats. */
export function passportStatHitRects(rect: PassportStatsRect, count = 3) {
  const flex = statFlex(count);
  const units = flex.reduce((a, b) => a + b, 0);
  const free = rect.width - STAT_GAP * (flex.length - 1);
  let left = rect.x;
  return flex.map((f) => {
    const width = (free * f) / units;
    const box = { left, top: rect.y, width, height: rect.height };
    left += width + STAT_GAP;
    return box;
  });
}

export interface PassportFaceProps {
  avatarUrl: string | null;
  name: string | null;
  username: string | null;
  /** The band's line, e.g. "DAN GLORIOSO ✦ HOLDER SINCE AUG 2014 ✦ …". */
  microprint: string;
  /** National Parks, Park Areas, Badges, and on your own passport Friends. */
  stats: PassportFaceStat[];
  /** National parks stamped. */
  ticksFilled: number;
  /** How many National Parks there are, one tick each. */
  ticksTotal?: number;
  mrzLine1: string;
  mrzLine2: string;
  onShare?: () => void;
  /** Keep the share button's space but not the button: the open passport
      has it in its top bar instead, across from the close button. */
  shareHidden?: boolean;
  onStatsLayout?: (rect: PassportStatsRect) => void;
  onAvatarLayout?: (rect: PassportStatsRect) => void;
  /** More of the passport between the ticks and the MRZ (the share image's
      stamps and footer). */
  extra?: ReactNode;
  /** Fill the parent's height, with the MRZ at the bottom (the share image). */
  fill?: boolean;
  /** Leave the band's space empty: the open passport draws it the screen's
      width instead (PassportBand). */
  bandless?: boolean;
  /** Moves the MRZ (the open passport slides it down, under its stamps). */
  mrzStyle?: object;
  /** The MRZ block's height, with its dashed rule. */
  onMrzHeight?: (h: number) => void;
}

/** Up to two initials, "Cliff Hanger" → "CH". */
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Text filled with the gold foil gradient. `maxScale` caps how far the text size setting grows it. */
export function FoilText({ style, maxScale, children }: { style: TextStyle | TextStyle[]; maxScale?: number; children: ReactNode }) {
  return (
    <MaskedView maskElement={<Text style={style} maxFontSizeMultiplier={maxScale}>{children}</Text>}>
      <LinearGradient colors={FOIL} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <Text style={[style, { opacity: 0 }] as TextStyle[]} maxFontSizeMultiplier={maxScale}>{children}</Text>
      </LinearGradient>
    </MaskedView>
  );
}

// The emblem's mountain: the app icon's, as in the seal (HolographicShine's
// MTN), in units of the ring's radius with y pointing down.
const EMBLEM_MTN = 'M-0.63 0.47 L-0.21 -0.26 L0 0.05 L0.24 -0.42 L0.63 0.47 Z';
const EMBLEM_WATER = 'M-0.48 0.64 q0.12 -0.07 0.24 0 t0.24 0 t0.24 0 t0.24 0';
const EMBLEM_TRACK = 3.2;
const EMBLEM_SHEEN_MS = 50;
// How far from the emblem's center the sheen's band is out of sight.
const EMBLEM_SHEEN_TRAVEL = 70;
// It loops like the cover's light band: off one side, then in from the other,
// once in about 40 degrees, and settles back to the center at the same pace.
const EMBLEM_SHEEN_LOOP = EMBLEM_SHEEN_TRAVEL * 2;
const EMBLEM_SHEEN_GAIN = 200;
const EMBLEM_SHEEN_DRIFT = 0.0075;
const EMBLEM_SHEEN_W = 28;

/** The emblem's ring, mountain and sun alone, in one color: the cover
    emblem's drawing, and the watermark on the open passport's pages. */
export function EmblemMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="-1.08 -1.08 2.16 2.16">
      <Circle cx={0} cy={0} r={1} stroke={color} strokeWidth={0.075} fill="none" />
      <Circle cx={0} cy={0} r={0.86} stroke={color} strokeWidth={0.035} fill="none" />
      <Path d={EMBLEM_MTN} stroke={color} strokeWidth={0.075} strokeLinejoin="round" fill="none" />
      <Circle cx={0.43} cy={-0.45} r={0.13} fill={color} />
      <Path d={EMBLEM_WATER} stroke={color} strokeWidth={0.04} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/**
 * The passport's cover emblem (Dan, Dec 11): the app icon's mountain and sun
 * in a double ring, PARKQUEST under it, all in one sweep of the gold foil.
 * It sits over the card on the open passport, where a real passport has its
 * cover crest. `size` is the ring's diameter.
 */
export function PassportEmblem({ size = 40, live = false }: { size?: number; live?: boolean }) {
  const lockup = (color: string) => (
    <View style={st.emblem}>
      <EmblemMark size={size} color={color} />
      <Text style={[st.emblemWord, { color }]} maxFontSizeMultiplier={1}>PARKQUEST</Text>
    </View>
  );

  // The foil's sheen: a soft band of light across the gold that follows the
  // phone's left-right tilt, as stamped foil catches the light. Only while
  // `live` (the passport is open) and this screen has focus.
  const sheen = useRef(new Animated.Value(0)).current;
  const sheenPos = useRef(0);
  useFocusEffect(useCallback(() => {
    if (!live) return;
    DeviceMotion.setUpdateInterval(EMBLEM_SHEEN_MS);
    let last: number | null = null;
    const sub = DeviceMotion.addListener(({ rotation }) => {
      if (!rotation) return;
      const delta = last == null ? 0 : rotation.gamma - last;
      last = rotation.gamma;
      if (Math.abs(delta) > MAX_TILT_DELTA) return;
      sheenPos.current = loopTilt(sheenPos.current, delta * EMBLEM_SHEEN_GAIN, EMBLEM_SHEEN_LOOP, EMBLEM_SHEEN_DRIFT);
      Animated.timing(sheen, {
        toValue: sheenPos.current, duration: EMBLEM_SHEEN_MS * 2, easing: Easing.linear, useNativeDriver: true,
      }).start();
    });
    return () => sub.remove();
  }, [live, sheen]));
  // Wrapped on the native side, where the band is out of sight.
  const sheenX = useMemo(() => Animated.subtract(
    Animated.modulo(Animated.add(sheen, EMBLEM_SHEEN_TRAVEL), EMBLEM_SHEEN_LOOP), EMBLEM_SHEEN_TRAVEL,
  ), [sheen]);

  // Debossed: stamped into the cover, so each stroke has a dark edge above
  // (the recess's shadow) and a faint light edge below (its lit lip), under
  // the foil.
  return (
    <View>
      <View style={[st.emblemEdge, { transform: [{ translateY: -0.8 }] }]}>{lockup('rgba(0,0,0,0.55)')}</View>
      <View style={[st.emblemEdge, { transform: [{ translateY: 0.9 }] }]}>{lockup('rgba(255,236,190,0.22)')}</View>
      <MaskedView maskElement={lockup('#000')}>
        <LinearGradient colors={FOIL} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={{ opacity: 0 }}>{lockup('#000')}</View>
          <Animated.View pointerEvents="none" style={[st.emblemSheen, { transform: [{ translateX: sheenX }, { rotate: '18deg' }] }]}>
            <LinearGradient
              colors={['rgba(255,252,236,0)', 'rgba(255,252,236,0.85)', 'rgba(255,252,236,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </LinearGradient>
      </MaskedView>
    </View>
  );
}

/** The band and its rule's height together. */
export const PASSPORT_BAND_H = BAND_H + 1;

/**
 * The microprint band and the dashed rule under it: static, starting
 * mid-phrase on the left and running off the right edge. `textLeft` is
 * where the line starts, from the band's left edge; the open passport's
 * screen-wide band passes the card's left edge less the card's 150, so the
 * part inside the card is the same as the card's own.
 */
export function PassportBand({ microprint, textLeft = -150 }: { microprint: string; textLeft?: number }) {
  return (
    <View>
      <View style={st.band}>
        <MaskedView
          style={[st.bandText, { marginLeft: textLeft }]}
          maskElement={<Text style={st.micro} numberOfLines={1} maxFontSizeMultiplier={1}>{microprint}</Text>}
        >
          <LinearGradient
            colors={BAND_FOIL}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </MaskedView>
      </View>
      <DashedRule />
    </View>
  );
}

/** The ticks, one per national park, peach for the ones stamped. */
export function PassportTicks({ filled, total, height = 5 }: { filled: number; total?: number; height?: number }) {
  const ticks = total || NATIONAL_PARK_COUNT;
  const n = Math.max(0, Math.min(ticks, filled));
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${ticks * 10} 10`} preserveAspectRatio="none">
      {Array.from({ length: ticks }, (_, i) => (
        <Rect key={i} x={i * 10} y={0} width={8} height={10} fill={i < n ? TICK_ON : TICK_OFF} />
      ))}
    </Svg>
  );
}

/** The dashed rule and the two MRZ lines under it, the card's width. */
export function PassportMrz({ line1, line2 }: { line1: string; line2: string }) {
  return (
    <View>
      <DashedRule />
      <View style={st.mrz}>
        <Text style={st.mrzText} numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1}>{line1}</Text>
        <Text style={st.mrzText} numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1}>{line2}</Text>
      </View>
    </View>
  );
}

/** A full-width dashed rule. */
function DashedRule() {
  return (
    <Svg width="100%" height={1} style={st.rule}>
      <Line x1="0" y1="0.5" x2="100%" y2="0.5" stroke={RULE} strokeWidth={1} strokeDasharray="4 3" />
    </Svg>
  );
}

export function PassportFace({
  avatarUrl, name, username, microprint, stats, ticksFilled, ticksTotal, mrzLine1, mrzLine2,
  onShare, shareHidden, onStatsLayout, onAvatarLayout, extra, fill, bandless, mrzStyle, onMrzHeight,
}: PassportFaceProps) {
  const rootViewRef = useRef<View>(null);
  const statsRef = useRef<View>(null);

  const avatarViewer = useAvatarExpandViewer({ uri: avatarUrl });
  // Keyed by the avatar's uri, so this hides for the profile tab's floating
  // closed-card target too: a different component opens the viewer there,
  // but this is the avatar it's showing.
  const avatarLift = useAvatarLift(avatarUrl);

  // Both rects are measured against the face's own root and offset by the
  // root's position in its parent, so they're in the card block's space.
  const rootOffset = useRef<{ x: number; y: number } | null>(null);
  const measureIn = (ref: React.RefObject<View | null>, report?: (r: PassportStatsRect) => void) => {
    if (!report || !rootOffset.current || !rootViewRef.current) return;
    const origin = rootOffset.current;
    ref.current?.measureLayout(rootViewRef.current as never, (x, y, width, height) => {
      report({ x: origin.x + x, y: origin.y + y, width, height });
    });
  };
  const reportAll = () => {
    measureIn(statsRef, onStatsLayout);
    measureIn(avatarViewer.ref as React.RefObject<View | null>, onAvatarLayout);
  };
  return (
    <View
      ref={rootViewRef}
      collapsable={false}
      style={fill ? { flex: 1 } : undefined}
      onLayout={e => {
        const { x, y } = e.nativeEvent.layout;
        rootOffset.current = { x, y };
        reportAll();
      }}
    >
      {/* Decoration: VoiceOver skips the band's microprint. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {bandless ? <View style={{ height: PASSPORT_BAND_H }} /> : <PassportBand microprint={microprint} />}
      </View>

      {/* Top-right corner, just under the band, clear of the name's line
          (PASSPORT_SHARE_TARGET). Hidden, not moved, on the open passport. */}
      {onShare && !shareHidden ? (
        <GlassButton standard={false}
          style={st.share}
          onPress={onShare}
          accessibilityLabel="Share passport"
          tintColor={SHARE_TINT}
          fallbackColor={SHARE_TINT}
          hitSlop={8} onMedia>
          <Ionicons name="share-outline" size={16} color={CREAM} />
        </GlassButton>
      ) : null}

      <View style={st.body}>
        <View style={st.holder}>
          <TouchableOpacity
            activeOpacity={avatarViewer.canExpand ? 0.85 : 1}
            disabled={!avatarViewer.canExpand}
            onPress={avatarViewer.onPress}
            accessibilityRole={avatarViewer.canExpand ? 'imagebutton' : 'image'}
            accessibilityLabel="Profile photo"
          >
            {/* Foil ring around the photo. Ring and photo hide separately
                while the photo is lifted into the viewer (see useAvatarLift). */}
            <LinearGradient
              colors={RING}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={[st.avatarRing, avatarLift.ringHidden && st.hidden]}
            >
              <View
                ref={avatarViewer.ref}
                collapsable={false}
                style={{ opacity: avatarLift.photoHidden ? 0 : 1 }}
                onLayout={onAvatarLayout ? reportAll : undefined}
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={st.avatar} />
                ) : (
                  <View style={[st.avatar, st.avatarFallback]}>
                    {name ? (
                      <Text style={st.avatarInitial} maxFontSizeMultiplier={1}>{initials(name)}</Text>
                    ) : (
                      <Ionicons name="person" size={22} color="rgba(255,251,241,0.55)" />
                    )}
                  </View>
                )}
              </View>
            </LinearGradient>
          </TouchableOpacity>

          <View
            style={st.holderText}
            accessible
            accessibilityRole="header"
            accessibilityLabel={`ParkQuest passport, ${name || username || ''}${username && name ? `, @${username}` : ''}`}
          >
            <Text style={st.label} numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1}>
              PARKQUEST PASSPORT
            </Text>
            {/* The team's star (Dan, Dec 11), cream on the green cover. */}
            <View style={st.nameRow}>
              <Text style={[st.name, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {name || username || ''}
              </Text>
              <TeamStar username={username} size={20} bg={CREAM} fg={PASSPORT_COVER} />
            </View>
            {/* No display name: the username is the title above, so the
                handle line would only repeat it. */}
            {username && name ? <Text style={st.handle} numberOfLines={1} maxFontSizeMultiplier={1.4}>@{username}</Text> : null}
          </View>

        </View>

        <View
          ref={statsRef}
          collapsable={false}
          style={[st.stats, stats.length >= 4 && st.stats4]}
          onLayout={onStatsLayout ? reportAll : undefined}
        >
          {stats.map((s, i) => {
            const flex = statFlex(stats.length)[i];
            const body = (
              <>
                {/* Four stats: one word per line, so every label fits its
                    quarter. One-word labels sit on the bottom line. */}
                <Text
                  style={[st.statLabel, stats.length >= 4 && st.statLabel4]}
                  numberOfLines={stats.length >= 4 ? 2 : 1}
                  // One size for all of them, so the numbers line up.
                  maxFontSizeMultiplier={1}
                >
                  {stats.length >= 4 ? s.label.replace(' ', '\n') : s.label}
                </Text>
                <View style={st.statValueRow}>
                  <FoilText style={st.statValue} maxScale={1.1}>{s.value}</FoilText>
                  {s.of ? (
                    <>
                      <Text style={[st.statOf, st.statSlash]} maxFontSizeMultiplier={1.2}>/</Text>
                      <Text style={st.statOf} maxFontSizeMultiplier={1.2}>{s.of}</Text>
                    </>
                  ) : null}
                </View>
              </>
            );
            return s.onPress ? (
              <TouchableOpacity key={s.label} style={[st.stat, { flex }]} onPress={s.onPress} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={statLabel(s.label, s.value, s.of)}>
                {body}
              </TouchableOpacity>
            ) : (
              <View key={s.label} style={[st.stat, { flex }]} accessible accessibilityLabel={statLabel(s.label, s.value, s.of)}>{body}</View>
            );
          })}
        </View>

        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <PassportTicks filled={ticksFilled} total={ticksTotal} />
        </View>
      </View>

      {extra ? <View style={[st.extra, fill && { flex: 1 }]}>{extra}</View> : null}

      <Animated.View
        style={mrzStyle}
        onLayout={onMrzHeight ? e => onMrzHeight(e.nativeEvent.layout.height) : undefined}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <PassportMrz line1={mrzLine1} line2={mrzLine2} />
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  emblem: { alignItems: 'center' },
  emblemEdge: { position: 'absolute', top: 0, left: 0, right: 0 },
  emblemSheen: { position: 'absolute', top: -20, bottom: -20, left: '50%', width: EMBLEM_SHEEN_W, marginLeft: -EMBLEM_SHEEN_W / 2 },
  // Tracked like the card's own labels; the left padding evens out the
  // tracking RN adds after the last letter, so the word sits centered.
  emblemWord: { fontSize: 10.5, fontWeight: '800', letterSpacing: EMBLEM_TRACK, paddingLeft: EMBLEM_TRACK, marginTop: 6, color: '#000' },
  band: { height: BAND_H, overflow: 'hidden', justifyContent: 'center' },
  // Wider than any card, and pulled left so the line starts mid-phrase.
  bandText: { width: 3200, height: 12 },
  micro: { fontSize: 9, fontWeight: '800', letterSpacing: 2, color: '#000' },
  rule: { alignSelf: 'stretch' },
  body: { paddingHorizontal: PAD_H, paddingTop: PAD_TOP, paddingBottom: 26, gap: 28 },
  holder: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarRing: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, padding: 2.5 },
  hidden: { opacity: 0 },
  avatar: { width: AVATAR - 5, height: AVATAR - 5, borderRadius: (AVATAR - 5) / 2, overflow: 'hidden' },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: AVATAR_SAGE },
  avatarInitial: { fontSize: 21, fontWeight: '800', letterSpacing: 0.3, color: CREAM },
  holderText: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  // Document-style caps are kept on purpose on the passport. The printed
  // parts (emblem, microprint, MRZ, the document's name) keep their size at
  // every text size, like a real passport's.
  label: { fontSize: 8.5, fontWeight: '700', letterSpacing: 0.7, color: CREAM_SOFT },
  name: {
    fontSize: 31, fontWeight: '800', letterSpacing: -0.9, color: CREAM,
    textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 12,
  },
  handle: { fontSize: 14, color: CREAM_SOFT },
  share: {
    position: 'absolute', top: SHARE_TOP, right: PAD_H, zIndex: 1,
    width: SHARE, height: SHARE, borderRadius: SHARE / 2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  stats: { flexDirection: 'row', gap: STAT_GAP },
  // The second label line comes out of the gaps around the row, so the card
  // stays the same height.
  stats4: { marginTop: -5, marginBottom: -7 },
  stat: { gap: 2, justifyContent: 'flex-end' },
  statLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.4, color: CREAM_SOFT, textTransform: 'uppercase' },
  statLabel4: { letterSpacing: 1.1, lineHeight: 12 },
  statValueRow: { flexDirection: 'row', alignItems: 'baseline' },
  statValue: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6, color: '#000' },
  // "/65": smaller and muted, with the same thin gap on both sides of the slash.
  statOf: { fontSize: 12, fontWeight: '600', color: CREAM_SOFT },
  // The slash's own side bearings differ, so these margins even the gaps.
  statSlash: { marginLeft: 1.5, marginRight: 2.5 },
  extra: { paddingHorizontal: PAD_H, paddingBottom: 16 },
  mrz: { paddingHorizontal: PAD_H, paddingTop: 15, paddingBottom: 18 },
  mrzText: {
    fontFamily: 'JetBrainsMono_400Regular',
    fontSize: 10, letterSpacing: 0.8, lineHeight: 14, color: CREAM_MRZ,
  },
});
