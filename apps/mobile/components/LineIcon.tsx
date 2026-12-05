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
  star: ['M12 3.4L14.4 9.3L20.7 9.8L15.9 13.9L17.4 20L12 16.7L6.6 20L8.1 13.9L3.3 9.8L9.6 9.3Z'],
  tent: ['M2.5 20h19', 'M12 5.5 4 20', 'M12 5.5 20 20', 'M12 12.5 9.2 20', 'M12 12.5l2.8 7.5', 'M10.6 3 12 5.5 13.4 3'],
  columns: ['M3.5 8.5 12 4l8.5 4.5Z', 'M6.5 11v6', 'M10 11v6', 'M14 11v6', 'M17.5 11v6', 'M4.5 17.5h15', 'M3 20.5h18'],
  cave: ['M2.5 20 8.5 7.5l3.5 5.5 3-4.5L21.5 20Z', 'M9.5 20v-2a2.5 2.5 0 0 1 5 0v2'],
  summit: ['M2.5 20 9.5 8l3.5 6 2.5-3.5L21.5 20Z', 'M9.5 8V3.5l4 1.6-4 1.6'],
  fish: ['M2.5 12c2.2-3.3 5.2-5 8.4-5s5.6 1.8 7.1 5c-1.5 3.2-3.9 5-7.1 5s-6.2-1.7-8.4-5Z', 'M18 12l3.5-3.5v7Z', { cx: 7, cy: 11.2, r: 0.4 }],
  bike: [
    { cx: 5.5, cy: 15.5, r: 3.5 }, { cx: 18.5, cy: 15.5, r: 3.5 },
    'M5.5 15.5 9 8.5l3.5 7H5.5', 'M9 8.5h7l2.5 7', 'M12.5 15.5 16 8.5', 'M7.5 6.5h3', 'M14.5 6h2.5l-1 2.5',
  ],
  binoculars: [
    { cx: 6.5, cy: 16, r: 3.5 }, { cx: 17.5, cy: 16, r: 3.5 },
    'M3 16 4.6 6.5h3.8L10 16', 'M14 16l1.6-9.5h3.8L21 16', 'M10 11h4',
  ],
  horse: [
    'M8.5 20.5c1.2-2.4 1.6-4.6 1.2-6.8L8 15.2c-.7.6-1.7.7-2.4.1l-1-.8c-.6-.5-.7-1.4-.2-2l4.8-5.9c1.4-1.7 3.1-2.8 5.1-3.1l1.3-1.8.8 2.3c2.7 1.6 4.1 5.2 4.1 9.4v7.1',
    'M15.3 5.4c-1.5 1.7-2 4.2-1.5 6.6', { cx: 12.4, cy: 7.9, r: 0.35 },
  ],
  waterfall: [
    'M3.5 4.5h17', 'M8 4.5v10', 'M12 4.5v12', 'M16 4.5v10',
    'M3.5 19.5c1.4 0 1.4-1.2 2.8-1.2s1.4 1.2 2.8 1.2 1.4-1.2 2.9-1.2 1.4 1.2 2.8 1.2 1.4-1.2 2.8-1.2 1.4 1.2 2.9 1.2',
  ],
  viewer: [
    'M4 7.5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z',
    { cx: 8.5, cy: 8, r: 1.5 }, { cx: 15.5, cy: 8, r: 1.5 }, 'M12 11.5v9', 'M8 20.5h8',
  ],
  camera: ['M3.5 8.5a2 2 0 0 1 2-2h2.3l1.6-2.5h5.2l1.6 2.5h2.3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z', { cx: 12, cy: 12.8, r: 3.6 }],
  swim: [
    { cx: 17, cy: 7, r: 1.9 }, 'M4.5 12.5 9.5 9l3.2 3.8',
    'M2.5 16.5c1.6 0 1.6-1.4 3.2-1.4s1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3 1.4',
    'M2.5 20.5c1.6 0 1.6-1.4 3.2-1.4s1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3 1.4',
  ],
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
