import type { ColorValue } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LINE_ICONS, type LineIconName, type LineIconShape } from '@parkquest/types';

// Line icons from the v2.1 design. The shapes live in
// packages/types/src/lineIcons.ts, shared with the web.
export { isLineIconName, type LineIconName } from '@parkquest/types';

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
      {(LINE_ICONS[name] as LineIconShape[]).map((shape, i) =>
        typeof shape === 'string'
          ? <Path key={i} d={shape} />
          : <Circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} />,
      )}
    </Svg>
  );
}
