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
} satisfies Record<string, Shape[]>;

export type LineIconName = keyof typeof ICONS;

export function LineIcon({
  name,
  size = 20,
  strokeWidth = 1.8,
  color,
}: {
  name: LineIconName;
  size?: number;
  strokeWidth?: number;
  color: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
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
