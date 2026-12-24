import { LINE_ICONS, isLineIconName, type LineIconShape } from "@parkquest/types";

// The v2.1 design's line icons (24×24, round caps and joins), the same shapes
// the app draws (packages/types/src/lineIcons.ts). Names stored as data
// (interests, collections) that aren't drawn yet render nothing.
export function LineIcon({
  name, size = 20, strokeWidth = 1.8, color = "currentColor", style,
}: {
  name: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
  style?: React.CSSProperties;
}) {
  if (!isLineIconName(name)) return null;
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      style={style} aria-hidden
    >
      {(LINE_ICONS[name] as LineIconShape[]).map((s, i) =>
        typeof s === "string" ? <path key={i} d={s} /> : <circle key={i} cx={s.cx} cy={s.cy} r={s.r} />,
      )}
    </svg>
  );
}
