import { View } from 'react-native';
import { Text } from '@/components/Text';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import type { GrowthPoint } from '@/lib/adminPages';
import { ChartTip, GOOD, bucketLabel, dayLabel, fmt, st, useScrub } from '@/components/admin/AdminKit';

// Active members per day or week, like the web dashboard's MembersChart
// (apps/web/src/components/admin/DashboardCharts.tsx). The striped part of a
// bar is who joined, and the line is the active average, on the same scale as
// the bars. Green is active and orange is new. The member total only ever
// creeps up, so it's in the tooltip.

const HEIGHT = 190;

/** Diagonal stripes filling a box, for new members. */
function stripes(x: number, y: number, w: number, h: number) {
  let d = '';
  // Each line is where across + down = c, cut off at the box's edges.
  for (let c = 2; c < w + h; c += 5) {
    const x1 = Math.max(0, c - h), x2 = Math.min(w, c);
    d += `M${(x + x1).toFixed(2)} ${(y + c - x1).toFixed(2)}L${(x + x2).toFixed(2)} ${(y + c - x2).toFixed(2)}`;
  }
  return d;
}

function NewBox({ x, y, w, h, color }: { x: number; y: number; w: number; h: number; color: string }) {
  return (
    <>
      <Rect x={x} y={y} width={w} height={h} fill={colorStr(C.surface)} />
      <Rect x={x} y={y} width={w} height={h} fill={color} fillOpacity={0.25} />
      <Path d={stripes(x, y, w, h)} stroke={color} strokeWidth={1.6} />
    </>
  );
}

function Key({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {children}
      <Text style={{ fontSize: 13, color: C.inkSoft }}>{label}</Text>
    </View>
  );
}

/** The left axis for a count: whole-number steps, at most four, and a top the bars scale to. */
function countAxis(max: number) {
  let step = 1;
  for (let i = 0; max / step > 4; i++) step = [1, 2, 5][i % 3] * 10 ** Math.floor(i / 3);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

export function MembersChart({ points, unit }: { points: GrowthPoint[]; unit: 'day' | 'week' }) {
  const T = useColors();
  const n = points.length;
  const { width, scrub, handlers, onLayout } = useScrub(n);
  const { top: max, ticks } = countAxis(Math.max(1, ...points.map(p => p.active)));
  const gutter = String(max).length * 8 + 8;
  const average = unit === 'week' ? '4-week average' : '7-day average';

  const slot = n > 0 ? width / n : 0;
  const gap = n > 60 ? 1 : 2;
  const barW = Math.max(1, slot - gap);
  const h = (v: number) => (v > 0 ? Math.max(3, (v / max) * HEIGHT) : 0);
  const cx = (i: number) => (i + 0.5) * slot;
  const avgY = (avg: number) => HEIGHT - Math.max(1, (avg / max) * HEIGHT);
  // The last point has no average yet, so this only ever ends early.
  const line = points.flatMap((p, i) => (p.activeAvg == null ? [] : [`${cx(i).toFixed(2)} ${avgY(p.activeAvg).toFixed(2)}`]));
  const green = colorStr(GOOD);
  const on = scrub != null ? points[scrub] : null;
  const last = points[n - 1];

  // On the panel's color, so they look the same in the legend and the tooltip.
  const activeMark = <View style={{ borderRadius: 3, overflow: 'hidden', backgroundColor: C.surface }}><View style={{ width: 12, height: 12, backgroundColor: GOOD, opacity: 0.4 }} /></View>;
  const newMark = <View style={{ borderRadius: 3, overflow: 'hidden' }}><Svg width={12} height={12}><NewBox x={0} y={0} w={12} h={12} color={T.accent} /></Svg></View>;

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginBottom: 12 }}>
        <Key label={`Active that ${unit}`}>{activeMark}</Key>
        <Key label="New">{newMark}</Key>
        <Key label={average}><View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: C.ink }} /></Key>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={last ? `Active members since ${dayLabel(points[0].bucket)}, at most ${fmt(max)} in a ${unit}. ${fmt(last.active)} so far ${unit === 'day' ? 'today' : 'this week'}` : 'No members yet'}
        onLayout={onLayout}
        style={{ height: HEIGHT, marginLeft: gutter, marginTop: 6, zIndex: 1 }}
        {...handlers}
      >
        {ticks.map(t => (
          <Text key={t} maxFontSizeMultiplier={1.2} numberOfLines={1} style={[st.axisText, { position: 'absolute', left: -gutter, width: gutter - 7, textAlign: 'right', top: HEIGHT * (1 - t / max) - 8, lineHeight: 16 }]}>{fmt(t)}</Text>
        ))}
        {width > 0 && (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {ticks.map(t => <Rect key={`tick-${t}`} x={0} y={Math.min(HEIGHT - 0.5, HEIGHT * (1 - t / max))} width={width} height={0.5} fill={colorStr(C.hairline)} />)}
            {points.map((p, i) => {
              const x = i * slot + gap / 2;
              return [
                p.active > 0 && (
                  <Rect key={`${p.bucket}-active`} x={x} y={HEIGHT - h(p.active)} width={barW} height={h(p.active)} rx={Math.min(3, barW / 2)}
                    fill={green} fillOpacity={scrub === i ? 0.6 : 0.4} />
                ),
                p.signups > 0 && <NewBox key={`${p.bucket}-new`} x={x} y={HEIGHT - h(p.signups)} w={barW} h={h(p.signups)} color={T.accent} />,
              ];
            })}
            <Path d={line.length ? `M${line.join('L')}` : ''}
              fill="none" stroke={colorStr(C.ink)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {on?.activeAvg != null && scrub != null && <Circle cx={cx(scrub)} cy={avgY(on.activeAvg)} r={5} fill={colorStr(C.ink)} stroke={colorStr(C.surface)} strokeWidth={2} />}
          </Svg>
        )}
        {on && scrub != null && (
          <ChartTip
            x={cx(scrub)} width={width} bottom={h(Math.max(on.active, on.activeAvg ?? 0)) + 8}
            title={bucketLabel(on.bucket, unit)}
            rows={[
              { mark: activeMark, label: 'Active', value: fmt(on.active) },
              { mark: newMark, label: 'New', value: fmt(on.signups) },
              ...(on.activeAvg != null ? [{ mark: <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: C.bg }} />, label: average, value: on.activeAvg.toFixed(1) }] : []),
              { label: 'All members', value: fmt(on.members) },
            ]}
          />
        )}
      </View>
      {last && (
        <View style={[st.axis, { marginLeft: gutter }]}>
          <Text style={st.axisText}>{bucketLabel(points[0].bucket, unit)}</Text>
          {n > 2 && <Text style={st.axisText}>{bucketLabel(points[Math.floor((n - 1) / 2)].bucket, unit)}</Text>}
          <Text style={st.axisText}>{unit === 'day' ? 'Today' : bucketLabel(last.bucket, unit)}</Text>
        </View>
      )}
    </View>
  );
}
