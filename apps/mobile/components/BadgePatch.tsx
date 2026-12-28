import { useId } from 'react';
import { View, useColorScheme } from 'react-native';
import { Text } from '@/components/Text';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import {
  BADGE_FAMILIES, BADGE_FOIL, BADGE_ICONS, BADGE_STITCHES, badgeFamily, badgeLevel, type BadgeDesign,
} from '@parkquest/types';

// The v2.1 redesign's badge patch. Its geometry, colors and icons are shared
// with the web: packages/types/src/badgePatch.ts and badgeIcons.ts. This
// component only draws them.
export { BADGE_FAMILIES, badgeColor, badgeFamily, badgeLevel, type BadgeColorPair } from '@parkquest/types';

export function BadgePatch({
  emoji, tier, size = 72, earned, design,
}: {
  emoji: string;
  tier: string;
  size?: number;
  earned: boolean;
  /** level, color_family and icon from the API. */
  design?: BadgeDesign | null;
  /** Old two-color field. Patches use color_family instead; accepted so callers can pass a badge as is. */
  colors?: unknown;
}) {
  const dark = useColorScheme() === 'dark';
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const level = badgeLevel(tier, design);
  const [c1, c2] = BADGE_FAMILIES[badgeFamily(design)];
  const icon = design?.icon ? BADGE_ICONS[design.icon] : undefined;

  const foil = earned && level >= 3;
  const g = foil ? BADGE_STITCHES.foiled : BADGE_STITCHES.plain;
  const fill = earned ? `url(#f${uid})` : dark ? '#26231D' : '#E9E1CD';
  const rimBase = earned ? c2 : dark ? '#1E1C18' : '#DCD3BE';
  const thread = earned ? 'rgba(255,251,241,0.62)' : dark ? 'rgba(255,251,241,0.13)' : 'rgba(27,26,22,0.16)';
  const threadHi = earned ? 'rgba(255,251,241,0.85)' : dark ? 'rgba(255,251,241,0.18)' : 'rgba(27,26,22,0.22)';
  const ink = earned ? '#FFFBF1' : dark ? '#6E675B' : '#A8A29A';

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={`f${uid}`} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={c1} />
            <Stop offset="1" stopColor={c2} />
          </LinearGradient>
          {foil && (
            <LinearGradient id={`h${uid}`} x1="0" y1="0" x2="1" y2="1">
              {BADGE_FOIL.map((c, i) => <Stop key={i} offset={i / (BADGE_FOIL.length - 1)} stopColor={c} />)}
            </LinearGradient>
          )}
        </Defs>
        {foil && <Circle cx={50} cy={50} r={49.6} fill={`url(#h${uid})`} />}
        <Circle cx={50} cy={50} r={g.rO + 0.6} fill={rimBase} />
        <Path d={g.merrowA} stroke={threadHi} strokeWidth={1.35} strokeLinecap="round" />
        <Path d={g.merrowB} stroke={thread} strokeWidth={1.35} strokeLinecap="round" />
        <Circle
          cx={50} cy={50} r={g.rI - 0.4}
          fill={fill}
          stroke={earned ? 'rgba(0,0,0,0.25)' : 'none'}
          strokeWidth={0.8}
        />
        <Path d={g.chain} fill="none" stroke={thread} strokeWidth={0.75} />
        {level >= 2 && <Path d={g.dots} fill={thread} />}
        {icon && (
          <G
            transform="translate(30 30) scale(1.6667)"
            fill="none"
            stroke={ink}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {icon.map((p, i) => typeof p === 'string'
              ? <Path key={i} d={p} />
              : <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} />)}
          </G>
        )}
      </Svg>
      {!icon && (
        // No icon drawn for this badge yet: its emoji, faded when locked.
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: size * 0.34, lineHeight: size * 0.44, opacity: earned ? 1 : 0.45 }}>{emoji}</Text>
        </View>
      )}
    </View>
  );
}
