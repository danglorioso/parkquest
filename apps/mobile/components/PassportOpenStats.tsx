import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { useLargeText } from '@/lib/responsive';
import {
  FoilText, PASSPORT_INK, PassportMrz, PassportTicks,
  type PassportFaceParts, type PassportFaceStat, type PassportStatsRect,
} from '@/components/PassportFace';
import { statLabel } from '@/lib/a11y';

// The open passport's first screen (Dan, Dec 11, after Flighty's): as the
// You page zooms away, the card's three stats, its ticks and its MRZ move out
// of the card into a fuller page. National Parks large over the 64 ticks,
// Park Areas and Badges under it, then Days in parks, Visits and States, the
// first and latest stamp, the MRZ at the bottom and an arrow down to Your
// stats. Closing plays it backwards.
//
// Everything here is laid out once, at its open size, over the cover's card
// block (components/PassportBackdrop.tsx), and never changes layout while
// opening: the motion is transforms and opacity on the native driver,
// driven by the You page's own open value. Large text is drawn at its open
// size and scaled down to the card's spots, never the card's text scaled up,
// so it stays sharp once open. At the start the card's own copies
// (PassportFace's partsOpacity) hand over to these within the first fifth.
//
// The clock: the You page eases the zoom in with a cubic (value = τ³) and
// back out with one (value = τ³ again, τ running backwards), so τ = ∛value
// either way, and everything below is keyed to τ.

type Rect = PassportStatsRect;

const STEPS = 20;
const TAUS = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
const INPUT = TAUS.map(t => t ** 3);
/** The card's copies have handed over by this τ. */
const HANDOFF = 0.2;
const PAD_H = 20;
/** The MRZ's dip: gone while it passes the arriving rows, back at the bottom. */
const MRZ_DIP = [0.5, 0.66, 0.9, 1] as const;

/**
 * How far along its way a moving part is at τ: with the zoom (τ³), so it
 * never leaves the growing window, then easing into place over the last
 * fifth instead of stopping dead (a Hermite join, monotone).
 */
function travel(t: number) {
  if (t <= 0.8) return t ** 3;
  const u = (t - 0.8) / 0.2;
  const p0 = 0.512;
  const m0 = 3 * 0.8 * 0.8 * 0.2;
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
  const h10 = u ** 3 - 2 * u ** 2 + u;
  const h01 = -2 * u ** 3 + 3 * u ** 2;
  return h00 * p0 + h10 * m0 + h01;
}

const along = (v: Animated.Value, from: number, to: number) => v.interpolate({
  inputRange: INPUT,
  outputRange: TAUS.map(t => from + (to - from) * travel(t)),
  extrapolate: 'clamp',
});

/** From `from` at τ = a to `to` at τ = b. */
const between = (v: Animated.Value, a: number, b: number, from = 0, to = 1) => v.interpolate({
  inputRange: [a ** 3, b ** 3],
  outputRange: [from, to],
  extrapolate: 'clamp',
});

/** The card's own stats, ticks and MRZ fading as these take over (PassportFace's partsOpacity). */
export const passportHandoff = (progress: Animated.Value) => between(progress, 0, HANDOFF, 1, 0);

/** A part that moves out of the card: from its spot there (`from`) to its own (`to`). */
function Mover({ progress, from, to, stretch = false, dip, nodeRef, children }: {
  progress: Animated.Value;
  from?: Rect;
  to?: Rect;
  /** Scale width and height apart (the ticks); text scales evenly by height. */
  stretch?: boolean;
  /** Out between τ [0] and [1], back between [2] and [3]: for a part whose
      way crosses rows that are arriving (the MRZ). */
  dip?: readonly [number, number, number, number];
  nodeRef: (v: View | null) => void;
  children: ReactNode;
}) {
  const style = useMemo(() => {
    const shown = between(progress, 0, HANDOFF);
    const opacity = dip
      ? Animated.multiply(shown, progress.interpolate({
        inputRange: dip.map(t => t ** 3),
        outputRange: [1, 0, 0, 1],
        extrapolate: 'clamp',
      }))
      : shown;
    if (!from || !to || !to.width || !to.height) return { opacity };
    const sy = from.height / to.height;
    const sx = stretch ? from.width / to.width : sy;
    return {
      opacity,
      transformOrigin: 'left top',
      transform: [
        { translateX: along(progress, from.x - to.x, 0) },
        { translateY: along(progress, from.y - to.y, 0) },
        { scaleX: along(progress, sx, 1) },
        { scaleY: along(progress, sy, 1) },
      ],
    };
  }, [progress, from, to, stretch, dip]);
  // Measured on the plain outer view, so the measurement never includes the transform.
  return (
    <View ref={nodeRef} collapsable={false} pointerEvents="box-none">
      <Animated.View style={style} pointerEvents="box-none">{children}</Animated.View>
    </View>
  );
}

/** A part that's only on the open page: it rises in as the window reaches it. */
function Arrive({ progress, style, children }: {
  progress: Animated.Value;
  style?: object;
  children: ReactNode;
}) {
  const anim = useMemo(() => ({
    opacity: between(progress, 0.6, 0.95),
    transform: [{ translateY: between(progress, 0.6, 0.95, 14, 0) }],
  }), [progress]);
  return <Animated.View style={[style, anim]} pointerEvents="box-none">{children}</Animated.View>;
}

function Tap({ onPress, style, label, children }: { onPress?: () => void; style?: object; label: string; children: ReactNode }) {
  // One element per stat, read as "Badges, 12".
  return onPress ? (
    <TouchableOpacity style={style} onPress={onPress} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={label}>{children}</TouchableOpacity>
  ) : <View style={style} accessible accessibilityLabel={label}>{children}</View>;
}

const sameRects = (a: Record<string, Rect>, b: Record<string, Rect>) => {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every(k => b[k]
    && Math.abs(a[k].x - b[k].x) < 0.5 && Math.abs(a[k].y - b[k].y) < 0.5
    && Math.abs(a[k].width - b[k].width) < 0.5 && Math.abs(a[k].height - b[k].height) < 0.5);
};

export interface PassportOpenFact {
  label: string;
  value: string;
  onPress?: () => void;
}

export interface PassportOpenStamp {
  label: string;
  park: string;
  date: string;
}

export function PassportOpenStats({
  progress, closed, top, left, width, minHeight, stats, ticksFilled, small, stamps,
  mrzLine1, mrzLine2, onHeight,
}: {
  /** The You page's open value: 0 closed, 1 open. */
  progress: Animated.Value;
  /** Where the card's own parts are (PassportFace's onPartsLayout), in the card block's space. */
  closed: PassportFaceParts | null;
  /** The card block's place in the cover: this layer sits exactly over it. */
  top: number;
  left: number;
  width: number;
  /** From the card's top to just above the tab bar: the arrow sits at the bottom. */
  minHeight: number;
  /** National Parks, Park Areas, Badges (the card's). */
  stats: PassportFaceStat[];
  ticksFilled: number;
  /** Days in parks, Visits, States. */
  small: PassportOpenFact[];
  /** The first stamp, and the latest when there's more than one. */
  stamps: PassportOpenStamp[];
  mrzLine1: string;
  mrzLine2: string;
  onHeight?: (h: number) => void;
}) {
  const rootRef = useRef<View>(null);
  // At the accessibility text sizes the stats go two to a row, and their
  // names get two lines, so "PARK AREAS" and "FRIENDS" stay whole.
  const large = useLargeText();
  const labelLines = large ? 2 : 1;
  const rowStyle = large ? [st.row, st.rowWrap] : st.row;
  const nodes = useRef<Record<string, View | null>>({});
  const refFor = useCallback((key: string) => (v: View | null) => { nodes.current[key] = v; }, []);
  // Stable per key, so the movers' refs don't churn every render.
  const refs = useMemo(() => ({
    label0: refFor('label0'), value0: refFor('value0'),
    label1: refFor('label1'), value1: refFor('value1'),
    label2: refFor('label2'), value2: refFor('value2'),
    label3: refFor('label3'), value3: refFor('value3'),
    ticks: refFor('ticks'), mrz: refFor('mrz'),
  }), [refFor]);
  const [open, setOpen] = useState<Record<string, Rect>>({});

  const measure = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const entries = Object.entries(nodes.current).filter(([, v]) => v);
    const next: Record<string, Rect> = {};
    let pending = entries.length;
    const finish = () => { if (--pending === 0) setOpen(prev => (sameRects(prev, next) ? prev : next)); };
    entries.forEach(([key, node]) => {
      node!.measureLayout(root as never, (x, y, w, h) => {
        next[key] = { x, y, width: w, height: h };
        finish();
      }, finish);
    });
  }, []);

  // Under the holder row (avatar, name, share), which stays where it is.
  const holderBottom = closed ? closed.holder.y + closed.holder.height : 123;
  const label = (i: number) => closed?.labels[i];
  const value = (i: number) => closed?.values[i];
  const np = stats[0];

  return (
    <View
      ref={rootRef}
      collapsable={false}
      pointerEvents="box-none"
      style={[st.root, { top, left, width, minHeight }]}
      onLayout={e => { measure(); onHeight?.(e.nativeEvent.layout.height); }}
    >
      <View pointerEvents="none" style={{ height: holderBottom }} />

      <View style={st.body} pointerEvents="box-none">
        {np ? (
          <Tap onPress={np.onPress} label={statLabel(np.label, np.value, np.of)}>
            <Mover progress={progress} from={label(0)} to={open.label0} nodeRef={refs.label0}>
              <Text style={[st.label, st.labelBig]} numberOfLines={labelLines}>{np.label}</Text>
            </Mover>
            <Mover progress={progress} from={value(0)} to={open.value0} nodeRef={refs.value0}>
              <View style={st.valueRow}>
                <FoilText style={st.valueBig}>{np.value}</FoilText>
                {np.of ? (
                  <>
                    <Text style={[st.ofBig, st.slashBig]}>/</Text>
                    <Text style={st.ofBig}>{np.of}</Text>
                  </>
                ) : null}
              </View>
            </Mover>
          </Tap>
        ) : null}

        <View style={st.ticks} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Mover progress={progress} from={closed?.ticks} to={open.ticks} stretch nodeRef={refs.ticks}>
            <PassportTicks filled={ticksFilled} height={8} />
          </Mover>
        </View>

        <View style={[rowStyle, st.rowMid]} pointerEvents="box-none">
          {[1, 2, 3].map(i => stats[i] ? (
            <Tap key={stats[i].label} onPress={stats[i].onPress} style={large ? st.half : st.cell} label={statLabel(stats[i].label, stats[i].value)}>
              <Mover progress={progress} from={label(i)} to={open[`label${i}`]} nodeRef={[refs.label1, refs.label1, refs.label2, refs.label3][i]}>
                <Text style={[st.label, st.labelMid]} numberOfLines={labelLines}>{stats[i].label}</Text>
              </Mover>
              <Mover progress={progress} from={value(i)} to={open[`value${i}`]} nodeRef={[refs.value1, refs.value1, refs.value2, refs.value3][i]}>
                <View style={st.valueRow}>
                  <FoilText style={st.valueMid}>{stats[i].value}</FoilText>
                </View>
              </Mover>
            </Tap>
          ) : null)}
        </View>

        {/* The columns line up with the row above: with Friends there it
            has three, and so does this one (Days in parks, Visits, States);
            without it, Days takes the left half and the others share the right. */}
        <Arrive progress={progress} style={[rowStyle, st.rowSmall]}>
          {small.map((f, i) => (
            <Tap key={f.label} onPress={f.onPress} style={large ? st.half : i === 0 || stats.length >= 4 ? st.cell : st.quarter} label={statLabel(f.label, f.value)}>
              <Text style={[st.label, st.labelSmall]} numberOfLines={labelLines}>{f.label}</Text>
              <View style={st.valueRow}>
                <FoilText style={st.valueSmall}>{f.value}</FoilText>
              </View>
            </Tap>
          ))}
        </Arrive>

        {stamps.length > 0 ? (
          <Arrive progress={progress} style={[rowStyle, st.rowStamps]}>
            {stamps.map(s => (
              <View key={s.label} style={large ? st.half : st.cell} accessible accessibilityLabel={`${s.label}, ${s.park}, ${s.date}`}>
                <Text style={[st.label, st.labelSmall]} numberOfLines={labelLines}>{s.label}</Text>
                <Text style={st.stampPark} numberOfLines={2}>{s.park}</Text>
                <Text style={st.stampDate} numberOfLines={1}>{s.date}</Text>
              </View>
            ))}
          </Arrive>
        ) : null}
      </View>

      <View style={st.spacer} pointerEvents="none" />

      <Mover progress={progress} from={closed?.mrz} to={open.mrz} dip={MRZ_DIP} nodeRef={refs.mrz}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><PassportMrz line1={mrzLine1} line2={mrzLine2} /></View>
      </Mover>
      {/* No arrow under the MRZ: Your stats peeks up below it as a sheet,
          with its own grabber (Dan, Dec 18). */}
    </View>
  );
}

const st = StyleSheet.create({
  root: { position: 'absolute' },
  body: { paddingHorizontal: PAD_H, paddingTop: 26 },
  row: { flexDirection: 'row' },
  rowMid: { marginTop: 28 },
  rowSmall: { marginTop: 22 },
  rowStamps: { marginTop: 26 },
  // Half the row, or a quarter: the left edges fall at 0, 50% and 75%.
  cell: { flex: 2, paddingRight: 8 },
  quarter: { flex: 1, paddingRight: 8 },
  // Two to a row at the accessibility text sizes.
  rowWrap: { flexWrap: 'wrap', rowGap: 18 },
  half: { width: '50%', paddingRight: 8 },
  ticks: { marginTop: 12 },
  spacer: { flex: 1, minHeight: 24 },
  // Document-style caps, as on the card.
  label: { fontWeight: '700', color: PASSPORT_INK.soft, textTransform: 'uppercase' },
  labelBig: { fontSize: 12, letterSpacing: 1.6 },
  labelMid: { fontSize: 11, letterSpacing: 1.5 },
  labelSmall: { fontSize: 10, letterSpacing: 1.4 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 2 },
  valueBig: { fontSize: 64, fontWeight: '800', letterSpacing: -2, color: '#000' },
  // "1 / 64": the total smaller and muted, a space each side of the slash.
  ofBig: { fontSize: 22, fontWeight: '600', color: PASSPORT_INK.soft },
  slashBig: { marginLeft: 5, marginRight: 6 },
  valueMid: { fontSize: 40, fontWeight: '800', letterSpacing: -1, color: '#000' },
  valueSmall: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: '#000' },
  stampPark: { fontSize: 17, fontWeight: '700', color: PASSPORT_INK.cream, marginTop: 4, letterSpacing: -0.2 },
  stampDate: { fontSize: 13, color: PASSPORT_INK.soft, marginTop: 1 },
});
