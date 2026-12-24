import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// The post card's like, comment and share icons: the same shapes as
// Ionicons' heart-outline, chatbubble-outline and share-outline (512 grid),
// drawn as strokes so they can be bolder than the font's fixed weight. The
// view box is cropped to each glyph's ink, so the row's gaps are measured
// from what you see, as Instagram's are.
const GLYPHS = {
  heart: {
    d: ['M352.92 80C288 80 256 144 256 144s-32-64-96.92-64c-52.76 0-94.54 44.14-95.08 96.81-1.1 109.33 86.73 187.08 183 252.42a16 16 0 0018 0c96.26-65.34 184.09-143.09 183-252.42-.54-52.67-42.32-96.81-95.08-96.81z'],
    box: [64, 80, 384, 352],
  },
  comment: {
    d: ['M87.49 380c1.19-4.38-1.44-10.47-3.95-14.86a44.86 44.86 0 00-2.54-3.8 199.81 199.81 0 01-33-110C47.65 139.09 140.73 48 255.83 48 356.21 48 440 117.54 459.58 209.85a199 199 0 014.42 41.64c0 112.41-89.49 204.93-204.59 204.93-18.3 0-43-4.6-56.47-8.37s-26.92-8.77-30.39-10.11a31.09 31.09 0 00-11.12-2.07 30.71 30.71 0 00-12.09 2.43l-67.83 24.48a16 16 0 01-4.67 1.22 9.6 9.6 0 01-9.57-9.74 15.85 15.85 0 01.6-3.29z'],
    box: [48, 48, 416, 416],
  },
  share: {
    d: [
      'M336 192h40a40 40 0 0140 40v192a40 40 0 01-40 40H136a40 40 0 01-40-40V232a40 40 0 0140-40h40',
      'M336 128l-80-80-80 80',
      'M256 321V48',
    ],
    box: [96, 48, 320, 416],
  },
} as const;

export type PostActionIconName = keyof typeof GLYPHS;

export function PostActionIcon({
  name,
  scale,
  stroke = 2,
  color,
  fill = 'none',
}: {
  name: PostActionIconName;
  /** Points per unit of the 512 grid (an Ionicons glyph at size S is S/512). */
  scale: number;
  /** Stroke width in points. */
  stroke?: number;
  color: ColorValue;
  fill?: ColorValue;
}) {
  const { d, box: [x, y, w, h] } = GLYPHS[name];
  const sw = stroke / scale;
  return (
    <Svg
      width={w * scale + stroke}
      height={h * scale + stroke}
      viewBox={`${x - sw / 2} ${y - sw / 2} ${w + sw} ${h + sw}`}
      fill={fill}
      stroke={color}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {d.map((p, i) => <Path key={i} d={p} />)}
    </Svg>
  );
}
