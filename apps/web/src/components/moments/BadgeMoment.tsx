"use client";

import { Share } from "lucide-react";
import { badgeColor, badgeRarity } from "@parkquest/types";
import { BadgePatch } from "@/components/badges/BadgePatch";
import type { WebBadge } from "@/components/badges/BadgeGrid";

// The Badge earned moment on the web (v2.1 redesign, session 37), the app's
// components/BadgeMoment.tsx: near-black with a soft glow in the badge's
// color, a dashed stitch ring that sews itself around the spot, then the
// embroidered patch spinning in. "Badge earned", the name, what it's for and
// how rare it is. Share and Keep exploring (Next badge when several came at
// once). Reduced motion: fades only.

const CREAM = "#F2EBDB";
const AMBER = "#E8A13F";
const PATCH = 230;

export function BadgeMoment({ badge, more, onShare, onDone }: {
  badge: WebBadge;
  /** How many more badges come after this one. */
  more: number;
  onShare: () => void;
  onDone: () => void;
}) {
  const color = badgeColor(badge);
  const rare = badgeRarity(badge.earned_pct);
  return (
    <div key={badge.id} className="pq-badge-moment" style={{ position: "fixed", inset: 0, zIndex: 300, background: "#0C0B09", overflow: "hidden auto", display: "flex", flexDirection: "column", alignItems: "center", padding: "72px 26px 32px" }}>
      <style>{`
        .pq-badge-moment { animation: pqBmFade 300ms ease-out both }
        @keyframes pqBmFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes pqBmGlow { from { opacity: 0; transform: scale(0.4) } to { opacity: 0.42; transform: scale(1) } }
        @keyframes pqBmStitch { 0% { stroke-dashoffset: 320; opacity: 0; transform: rotate(-90deg) } 15% { opacity: 1 } 100% { stroke-dashoffset: 0; opacity: 1; transform: rotate(0deg) } }
        @keyframes pqBmPatch { from { opacity: 0; transform: scale(0.3) rotate(-25deg) } to { opacity: 1; transform: none } }
        @keyframes pqBmUp { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
        .pq-bm-glow { animation: pqBmGlow 1200ms ease-out both }
        .pq-bm-stitch { animation: pqBmStitch 1100ms 200ms ease-in-out both; transform-origin: 50% 50% }
        .pq-bm-patch { animation: pqBmPatch 700ms 550ms cubic-bezier(.3,1.4,.5,1) both }
        .pq-bm-text { animation: pqBmUp 450ms 1000ms cubic-bezier(.2,.7,.3,1) both }
        .pq-bm-buttons { animation: pqBmUp 400ms 1250ms cubic-bezier(.2,.7,.3,1) both }
        @media (prefers-reduced-motion: reduce) {
          .pq-bm-glow { animation: pqBmFade 300ms both; opacity: 0.42 }
          .pq-bm-stitch { animation: pqBmFade 300ms both }
          .pq-bm-patch, .pq-bm-text, .pq-bm-buttons { animation: pqBmFade 300ms both }
        }
      `}</style>
      <div className="pq-bm-glow" aria-hidden style={{ position: "absolute", top: 10, left: "50%", marginLeft: -260, width: 520, height: 520, borderRadius: "50%", background: `radial-gradient(closest-side, ${color}, transparent)`, pointerEvents: "none" }} />

      <div style={{ position: "relative", width: PATCH, height: PATCH, flexShrink: 0 }}>
        <svg width={PATCH} height={PATCH} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <circle className="pq-bm-stitch" cx={50} cy={50} r={49} fill="none" stroke={CREAM} strokeOpacity={0.7} strokeWidth={0.9} strokeDasharray="2.2 1.8" />
        </svg>
        <div className="pq-bm-patch" style={{ position: "absolute", inset: 8, display: "flex", alignItems: "center", justifyContent: "center", filter: "drop-shadow(0 16px 24px rgba(0,0,0,0.5))" }}>
          <BadgePatch emoji={badge.emoji} tier={badge.tier} size={PATCH - 16} earned design={badge} />
        </div>
      </div>

      <div className="pq-bm-text" style={{ position: "relative", textAlign: "center", marginTop: 28, maxWidth: 420 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: AMBER }}>Badge earned</div>
        <h2 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1, color: CREAM, margin: "4px 0 0" }}>{badge.name}</h2>
        {badge.description && <p style={{ fontSize: 16, lineHeight: "22px", color: "#C9C1AF", margin: "6px 0 0" }}>{badge.description}</p>}
        {rare && <p style={{ fontSize: 13, color: "#8E8676", margin: "10px 0 0" }}>{rare}</p>}
      </div>

      <div className="pq-bm-buttons" style={{ position: "relative", display: "flex", gap: 10, width: "100%", maxWidth: 420, marginTop: 36 }}>
        <button onClick={onShare} style={{ flex: 1, height: 52, borderRadius: 26, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontSize: 16, fontWeight: 700, color: CREAM, background: "rgba(255,251,241,0.1)", border: "0.5px solid rgba(255,251,241,0.2)" }}>
          <Share size={18} strokeWidth={2.1} /> Share
        </button>
        <button autoFocus onClick={onDone} style={{ flex: 1.4, height: 52, borderRadius: 26, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 16, fontWeight: 800, color: "#12110E", background: CREAM }}>
          {more > 0 ? "Next badge" : "Keep exploring"}
        </button>
      </div>
    </div>
  );
}
