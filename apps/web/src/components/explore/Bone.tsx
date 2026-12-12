// A loading placeholder for Explore's skeleton: a pulsing block in the
// surface-alt color, shaped like what it stands in for.
export function Bone({ w = "100%", h, r = 8, style }: {
  w?: number | string;
  h: number | string;
  r?: number;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden
      className="animate-pulse"
      style={{ width: w, height: h, borderRadius: r, background: "var(--surface-alt)", flexShrink: 0, ...style }}
    />
  );
}
