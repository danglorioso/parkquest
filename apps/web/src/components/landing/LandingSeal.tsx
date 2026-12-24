// A faint guilloche seal behind the landing sun (v2.1.1 §2.1.1.6), like the
// security seal on a passport page: concentric rings, two rosette rings, a
// woven band and an outer band, centered on the sun. Only its top half shows,
// arching over the sun, faded out just below the sun's center. Drawn inside
// DuskScene's SVG after the sun and before the first ridge, and clipped to
// the sky above the far ridge, so it never shows on a mountain (Dan, Dec 11;
// it used to show faintly through the see-through far ridge). Static. To
// remove it, delete its one line in DuskScene (or revert its commit).

const CX = 610;
const CY = 395;
const INK = "#FFF3D6";
// Nothing below this shows (the mask is gone by y 405), so paths stop here.
const CUTOFF = 12;

// A closed sine ring, r(θ) = radius + amp·sin(waves·θ + shift), drawn only
// over the visible top half and a little past it.
function sineArc(radius: number, amp: number, waves: number, shift: number) {
  const reach = Math.asin(Math.min(1, CUTOFF / (radius - amp)));
  const from = Math.PI - reach;
  const to = 2 * Math.PI + reach;
  const steps = Math.ceil(((to - from) / (2 * Math.PI)) * waves * 8);
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const r = radius + amp * Math.sin(waves * a + shift);
    pts.push(`${(CX + r * Math.cos(a)).toFixed(1)} ${(CY + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}

// 1. Concentric rings, 7 apart up to radius 120, then 11 apart, fading out.
const RINGS: Array<{ r: number; o: number }> = [];
for (let r = 44; r <= 330; r += r < 120 ? 7 : 11) {
  RINGS.push({ r, o: 0.11 - ((r - 44) / (330 - 44)) * (0.11 - 0.025) });
}

// 2. Two rosette rings: 72 circles on a radius of 118, the second set half a
// step around. Circles wholly below the fade are left out.
function rosette(offset: number) {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 72; i++) {
    const a = offset + (i * 2 * Math.PI) / 72;
    const y = CY + 118 * Math.sin(a);
    if (y - 46 > CY + CUTOFF) continue;
    out.push({ x: CX + 118 * Math.cos(a), y });
  }
  return out;
}
const ROSETTE_A = rosette(0);
const ROSETTE_B = rosette(Math.PI / 72);

// 3. The woven band: six sine rings, each shifted 60°.
const WOVEN = Array.from({ length: 6 }, (_, k) => sineArc(206, 9, 36, (k * Math.PI) / 3));
// 4. The outer band: two sine rings, half a wave apart.
const OUTER = [sineArc(262, 5, 60, 0), sineArc(262, 5, 60, Math.PI)];

/** `clip`: the sky above the mountains, so no ridge has the seal on it. */
export function LandingSeal({ idPrefix, clip }: { idPrefix: string; clip: string }) {
  const fade = `${idPrefix}sealFade`;
  const mask = `${idPrefix}sealMask`;
  const sky = `${idPrefix}sealSky`;
  return (
    <g>
      <defs>
        {/* 5. Top half only: fully there down to y 381, gone by y 405. */}
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="0" y1={CY - 14} x2="0" y2={CY + 10}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <clipPath id={sky}>
          <path d={clip} />
        </clipPath>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="960" height="880">
          <rect x="0" y="0" width="960" height="880" fill={`url(#${fade})`} />
        </mask>
      </defs>
      <g clipPath={`url(#${sky})`}><g mask={`url(#${mask})`} fill="none" stroke={INK}>
        {RINGS.map(({ r, o }) => (
          <circle key={r} cx={CX} cy={CY} r={r} strokeWidth="0.5" strokeOpacity={o.toFixed(3)} />
        ))}
        <g strokeWidth="0.55" strokeOpacity="0.06">
          {ROSETTE_A.map(({ x, y }, i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="46" />)}
        </g>
        <g strokeWidth="0.55" strokeOpacity="0.042">
          {ROSETTE_B.map(({ x, y }, i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r="46" />)}
        </g>
        <g strokeWidth="0.6" strokeOpacity="0.065">
          {WOVEN.map((d, i) => <path key={i} d={d} />)}
        </g>
        <g strokeWidth="0.6" strokeOpacity="0.07">
          {OUTER.map((d, i) => <path key={i} d={d} />)}
        </g>
      </g></g>
    </g>
  );
}
