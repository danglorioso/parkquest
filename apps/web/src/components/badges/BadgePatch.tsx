"use client";

import { useId } from "react";
import {
  BADGE_FAMILIES, BADGE_FOIL, BADGE_ICONS, BADGE_STITCHES, badgeFamily, badgeLevel, type BadgeDesign,
} from "@parkquest/types";
import { useTheme } from "@/components/ThemeProvider";

// The v2.1 redesign's badge patch on the web, drawn from the same geometry,
// colors and icons as the app (packages/types/src/badgePatch.ts): a round
// embroidered patch with a merrow edge, a chain-stitch ring, running-stitch
// dots from level 2, and a foil rim on an earned level 3 badge. No tiers.
export function BadgePatch({
  emoji, tier, size = 84, earned, design,
}: {
  emoji: string;
  tier: string;
  size?: number;
  earned: boolean;
  design?: BadgeDesign | null;
}) {
  const { dark } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const level = badgeLevel(tier, design);
  const [c1, c2] = BADGE_FAMILIES[badgeFamily(design)];
  const icon = design?.icon ? BADGE_ICONS[design.icon] : undefined;

  const foil = earned && level >= 3;
  const g = foil ? BADGE_STITCHES.foiled : BADGE_STITCHES.plain;
  const fill = earned ? `url(#f${uid})` : dark ? "#26231D" : "#E9E1CD";
  const rimBase = earned ? c2 : dark ? "#1E1C18" : "#DCD3BE";
  const thread = earned ? "rgba(255,251,241,0.62)" : dark ? "rgba(255,251,241,0.13)" : "rgba(27,26,22,0.16)";
  const threadHi = earned ? "rgba(255,251,241,0.85)" : dark ? "rgba(255,251,241,0.18)" : "rgba(27,26,22,0.22)";
  const ink = earned ? "#FFFBF1" : dark ? "#6E675B" : "#A8A29A";

  return (
    <span style={{ position: "relative", display: "inline-block", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
        <defs>
          <linearGradient id={`f${uid}`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor={c1} />
            <stop offset="1" stopColor={c2} />
          </linearGradient>
          {foil && (
            <linearGradient id={`h${uid}`} x1="0" y1="0" x2="1" y2="1">
              {BADGE_FOIL.map((c, i) => <stop key={i} offset={i / (BADGE_FOIL.length - 1)} stopColor={c} />)}
            </linearGradient>
          )}
        </defs>
        {foil && <circle cx={50} cy={50} r={49.6} fill={`url(#h${uid})`} />}
        <circle cx={50} cy={50} r={g.rO + 0.6} fill={rimBase} />
        <path d={g.merrowA} stroke={threadHi} strokeWidth={1.35} strokeLinecap="round" />
        <path d={g.merrowB} stroke={thread} strokeWidth={1.35} strokeLinecap="round" />
        <circle cx={50} cy={50} r={g.rI - 0.4} fill={fill} stroke={earned ? "rgba(0,0,0,0.25)" : "none"} strokeWidth={0.8} />
        <path d={g.chain} fill="none" stroke={thread} strokeWidth={0.75} />
        {level >= 2 && <path d={g.dots} fill={thread} />}
        {icon && (
          <g transform="translate(30 30) scale(1.6667)" fill="none" stroke={ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
            {icon.map((p, i) => (typeof p === "string" ? <path key={i} d={p} /> : <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />))}
          </g>
        )}
      </svg>
      {!icon && (
        // No icon drawn for this badge yet: its emoji, faded when locked.
        <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.34, opacity: earned ? 1 : 0.45 }}>{emoji}</span>
      )}
    </span>
  );
}
