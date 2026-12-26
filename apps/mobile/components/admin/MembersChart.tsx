import { Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import type { GrowthPoint } from '@/lib/adminPages';
import { ChartTip, GOOD, bucketLabel, dayLabel, fmt, st, useScrub } from '@/components/admin/AdminKit';

// Total members per day or week, like the web dashboard's MembersChart
// (apps/web/src/components/admin/DashboardCharts.tsx). The solid part of a bar
// is who was active and the striped part is who joined, both measured from the
// bottom. The line is the sign-up average on its own scale: against total
// members it would lie flat.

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

export function MembersChart({ points, unit }: { points: GrowthPoint[]; unit: 'day' | 'week' }) {
  const T = useColors();
  const n = points.length;
  const { width, scrub, handlers, onLayout } = useScrub(n);
  const max = Math.max(1, ...points.map(p => p.members));
  const avgMax = Math.max(0, ...points.map(p => p.signupsAvg));

  const slot = n > 0 ? width / n : 0;
  const gap = n > 60 ? 1 : 2;
  const barW = Math.max(1, slot - gap);
  // A few people out of everyone is under a point, so anything above zero gets a sliver.
  const h = (v: number) => (v > 0 ? Math.max(4, (v / max) * HEIGHT) : 0);
  const cx = (i: number) => (i + 0.5) * slot;
  const lineH = (p: GrowthPoint) => (avgMax > 0 ? (p.signupsAvg / avgMax) * 0.85 * HEIGHT : 0);
  const green = colorStr(GOOD);
  const on = scrub != null ? points[scrub] : null;
  const last = points[n - 1];

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginBottom: 12 }}>
        <Key label="All members"><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: GOOD, opacity: 0.28 }} /></Key>
        <Key label={`Active that ${unit}`}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: GOOD }} /></Key>
        <Key label="New"><View style={{ borderRadius: 3, overflow: 'hidden' }}><Svg width={12} height={12}><NewBox x={0} y={0} w={12} h={12} color={T.accent} /></Svg></View></Key>
        <Key label="Sign-up trend, own scale"><View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: T.accent }} /></Key>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={last ? `${fmt(last.members)} members, up from ${fmt(points[0].members)} on ${dayLabel(points[0].bucket)}` : 'No members yet'}
        onLayout={onLayout}
        style={{ height: HEIGHT, zIndex: 1 }}
        {...handlers}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {points.map((p, i) => {
              const x = i * slot + gap / 2;
              const bar = (key: string, v: number, fill: string) => v > 0 && <Rect key={key} x={x} y={HEIGHT - h(v)} width={barW} height={h(v)} fill={fill} />;
              return [
                p.members > 0 && (
                  <Rect key={`${p.bucket}-all`} x={x} y={HEIGHT - h(p.members)} width={barW} height={h(p.members)} rx={Math.min(3, barW / 2)}
                    fill={green} fillOpacity={scrub === i ? 0.45 : 0.28} />
                ),
                bar(`${p.bucket}-active`, p.active, green),
                p.signups > 0 && <NewBox key={`${p.bucket}-new`} x={x} y={HEIGHT - h(p.signups)} w={barW} h={h(p.signups)} color={T.accent} />,
              ];
            })}
            <Path d={points.map((p, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(2)} ${(HEIGHT - Math.max(1, lineH(p))).toFixed(2)}`).join('')}
              fill="none" stroke={T.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {on && scrub != null && <Circle cx={cx(scrub)} cy={HEIGHT - Math.max(1, lineH(on))} r={5} fill={T.accent} stroke={colorStr(C.surface)} strokeWidth={2} />}
          </Svg>
        )}
        {on && scrub != null && (
          <ChartTip
            x={cx(scrub)} width={width} bottom={Math.max(h(on.members), lineH(on)) + 8}
            title={`${bucketLabel(on.bucket, unit)} · ${fmt(on.members)} member${on.members === 1 ? '' : 's'}`}
            lines={[`${fmt(on.active)} active, ${fmt(on.signups)} new`, `${unit === 'week' ? '4-week' : '7-day'} average: ${on.signupsAvg.toFixed(1)} new a ${unit}`]}
          />
        )}
      </View>
      {last && (
        <View style={st.axis}>
          <Text style={st.axisText}>{bucketLabel(points[0].bucket, unit)}</Text>
          {n > 2 && <Text style={st.axisText}>{bucketLabel(points[Math.floor((n - 1) / 2)].bucket, unit)}</Text>}
          <Text style={st.axisText}>{unit === 'day' ? 'Today' : bucketLabel(last.bucket, unit)}</Text>
        </View>
      )}
    </View>
  );
}
