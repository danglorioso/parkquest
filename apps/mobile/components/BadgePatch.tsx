import { useId } from 'react';
import { Text, View, useColorScheme } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import type { BadgeColorFamily, BadgeDesign, BadgeLevel } from '@parkquest/types';
import { BADGE_ICONS } from '@/components/badgeIcons';

// The v3 redesign's badge: a round embroidered patch with a line icon.
// - A twisted merrow-stitch edge (96 slanted satin stitches in two thread
//   tones) over a band in the badge's darker shade, then a chain-stitch ring.
// - No tier names. Difficulty only shows in the finish: level 2 adds a ring of
//   running-stitch dots, and an earned level 3 badge gets a holographic foil rim.
// - Color follows the series (color_family). Locked badges are plain, with a
//   muted icon.
// Badges without the design fields yet (older API responses, or new badges
// nobody has designed) fall back to a level from their tier and their emoji.

/** The old admin-set two-color field on badges. Patches use color_family instead. */
export type BadgeColorPair = { fill: string; light: string };

export const BADGE_FAMILIES: Record<BadgeColorFamily, [string, string]> = {
  forest: ['#4E9A6B', '#1F4D33'],
  canyon: ['#D27A4A', '#7A3418'],
  glacier: ['#5E9CC4', '#22496A'],
  gold: ['#E2B24E', '#93621A'],
  ember: ['#E6804A', '#9C3A1E'],
  legend: ['#8F72C9', '#3B2A6B'],
};

const FOIL = ['#D89A3A', '#F6DDA8', '#A6DCC0', '#86BFD3', '#C1ABE8', '#F2AE9E', '#D89A3A'];

export function badgeFamily(design?: BadgeDesign | null): BadgeColorFamily {
  return design?.color_family && BADGE_FAMILIES[design.color_family] ? design.color_family : 'forest';
}

export function badgeLevel(tier: string, design?: BadgeDesign | null): BadgeLevel {
  if (design?.level === 1 || design?.level === 2 || design?.level === 3) return design.level;
  if (tier === 'legendary') return 3;
  if (tier === 'gold' || tier === 'platinum') return 2;
  return 1;
}

/** The family's main color: progress bars and the lightbox glow. */
export function badgeColor(design?: BadgeDesign | null): string {
  return BADGE_FAMILIES[badgeFamily(design)][0];
}

// Stitch geometry in the patch's 100-unit box, shared by every patch. k
// shrinks it to make room for the foil rim.
function stitches(k: number) {
  const P = (r: number, a: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  const f = (v: number) => v.toFixed(2);
  let merrowA = '';
  let merrowB = '';
  const N = 96, rI = 41.5 * k, rO = 48 * k;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const [x1, y1] = P(rI, a);
    const [x2, y2] = P(rO, a + 0.075);
    const seg = `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
    if (i % 2) merrowB += seg; else merrowA += seg;
  }
  // Chain stitch: small loops along a ring, each turned along the ring.
  let chain = '';
  const CN = 44, rc = 37.2 * k, rx = 2.3 * k, ry = 0.95 * k;
  for (let i = 0; i < CN; i++) {
    const a = (i / CN) * Math.PI * 2;
    const [x, y] = P(rc, a);
    const rot = a + Math.PI / 2;
    const dx = rx * Math.cos(rot), dy = rx * Math.sin(rot);
    const deg = f((rot * 180) / Math.PI);
    chain += `M${f(x + dx)} ${f(y + dy)}A${f(rx)} ${f(ry)} ${deg} 0 1 ${f(x - dx)} ${f(y - dy)}A${f(rx)} ${f(ry)} ${deg} 0 1 ${f(x + dx)} ${f(y + dy)}`;
  }
  // Running stitch for level 2 and up: tiny dots.
  let dots = '';
  const DN = 60, rd = 33.4 * k, r = 0.55;
  for (let i = 0; i < DN; i++) {
    const a = (i / DN) * Math.PI * 2;
    const [x, y] = P(rd, a);
    dots += `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }
  return { merrowA, merrowB, chain, dots, rI, rO };
}

const PLAIN = stitches(1);
const FOILED = stitches(0.93);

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
  const g = foil ? FOILED : PLAIN;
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
              {FOIL.map((c, i) => <Stop key={i} offset={i / (FOIL.length - 1)} stopColor={c} />)}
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
