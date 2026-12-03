import type { ColorValue } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

// Line icons from the v3 design (24×24, round caps and joins). Add more here
// as screens move over, rather than mixing icon sets.
type Shape = string | { cx: number; cy: number; r: number };

const ICONS = {
  compass: [{ cx: 12, cy: 12, r: 9 }, 'M15.5 8.5l-2 5-5 2 2-5Z'],
  map: ['M3.5 6.5 9 4l6 2.5 5.5-2.5v13L15 19.5 9 17l-5.5 2.5Z', 'M9 4v13', 'M15 6.5v13'],
  feed: ['M4 5h16v14H4Z', 'M8 9h8', 'M8 13h8', 'M8 17h5'],
  user: [{ cx: 12, cy: 8, r: 4 }, 'M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6'],
  search: [{ cx: 11, cy: 11, r: 6.5 }, 'M16 16l4.5 4.5'],
  plus: ['M12 5v14', 'M5 12h14'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  chevLeft: ['M15 6l-6 6 6 6'],
  share: ['M12 3.5v12', 'M7.5 8 12 3.5 16.5 8', 'M5 12v7.5h14V12'],
  bookmark: ['M6 3.5h12v17l-6-4.5-6 4.5Z'],
  // Interests and collections
  boot: ['M6 3h5v6.5l4.2 1.4C18 11.8 19.5 13.3 19.5 15.5V17H6Z', 'M5 20.5h15', 'M8.5 6h2.5', 'M8.5 9h2.5'],
  sparkles: ['M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7Z', 'M18.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z'],
  bison: [
    'M3.5 17v-3.5c0-2 1.1-3.6 3-4.2L7.6 6h2.1l1.4 2.2H15c3.3 0 5.5 2.1 5.5 5.3V17',
    'M6.5 17v3', 'M10.5 17v3', 'M15 17v3', 'M19 17v3', 'M6.2 8.8 4.4 7.6',
  ],
  waves: [
    'M2.5 9c1.6 0 1.6-1.4 3.2-1.4S7.3 9 8.9 9s1.6-1.4 3.2-1.4S13.7 9 15.3 9s1.6-1.4 3.2-1.4S20.1 9 21.5 9',
    'M2.5 15c1.6 0 1.6-1.4 3.2-1.4S7.3 15 8.9 15s1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3 1.4',
  ],
  car: ['M5 16.5H3.5v-4l2.2-5h12.6l2.2 5v4H19', 'M8.6 16.5h6.8', 'M4 12.5h16', { cx: 7, cy: 16.5, r: 1.8 }, { cx: 17, cy: 16.5, r: 1.8 }],
  person: [{ cx: 12, cy: 7.5, r: 3.2 }, 'M5.5 20.5c0-3.7 2.9-6.3 6.5-6.3s6.5 2.6 6.5 6.3'],
  moon: ['M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z'],
  snow: ['M12 3v18', 'M4.2 7.5l15.6 9', 'M4.2 16.5l15.6-9'],
  boat: ['M3.5 15.5h17l-2.5 4h-12Z', 'M12 4v11.5', 'M12 5l6 8.5h-6'],
  eyeOff: [
    'M3 3l18 18', 'M10.6 6.2A10 10 0 0 1 12 6c5 0 8.5 6 8.5 6a16 16 0 0 1-2.6 3.3',
    'M6.3 7.8C4.4 9.3 3.5 12 3.5 12s3.5 6 8.5 6c1.4 0 2.6-.4 3.7-1',
  ],
  locate: ['M20.5 3.5 3.5 10.5l7 3 3 7Z'],
} satisfies Record<string, Shape[]>;

/** Icon names stored as data (interests, collections) may not be drawn yet. */
export const isLineIconName = (name: string): name is LineIconName => name in ICONS;

export type LineIconName = keyof typeof ICONS;

export function LineIcon({
  name,
  size = 20,
  strokeWidth = 1.8,
  color,
  fill = 'none',
}: {
  name: LineIconName;
  size?: number;
  strokeWidth?: number;
  /** Dynamic (light/dark) colors work too. */
  color: ColorValue;
  /** For filled shapes, such as a saved bookmark. */
  fill?: ColorValue;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {(ICONS[name] as Shape[]).map((shape, i) =>
        typeof shape === 'string'
          ? <Path key={i} d={shape} />
          : <Circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} />,
      )}
    </Svg>
  );
}
