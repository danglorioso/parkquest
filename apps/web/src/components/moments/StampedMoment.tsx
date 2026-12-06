"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Share } from "lucide-react";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { BadgePatch } from "@/components/badges/BadgePatch";
import type { StampedData } from "@/lib/moments.client";

// The Stamped moment on the web (v3 redesign, session 37), the app's
// components/StampedMoment.tsx: a cream passport page on a dark blur, the
// stamp slamming on in red ink with an ink ring, the date typing itself
// underneath, then "Stamped / Zion National Park", the National Parks count
// and the 64-tick bar (the new tick pops in amber), and a "New badge" row.
// Several past trips land one after another. Share and Done; no confetti.
// Reduced motion: fades only.

const INK = "#8E2B2B";
const CREAM = "#F2EBDB";
const MUTED = "#C9C1AF";
const AMBER = "#E8A13F";
const GREEN = "#4FA76C";
const PAGE_W = 420;
const PAGE_H = 380;
const MAX_STAMPS = 9;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function typedDate(d: StampedData["date"]) {
  if (!d) return "";
  const t = new Date(d.iso);
  const when = d.precision === "year" ? `${t.getFullYear()}`
    : d.precision === "month" ? `${MONTHS[t.getMonth()]} ${t.getFullYear()}`
    : `${MONTHS[t.getMonth()]} ${t.getDate()} ${t.getFullYear()}`;
  return `ENTERED · ${when}`;
}

const seed = (code: string) => code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 5;

export function StampedMoment({ data, onDone, onBadge }: { data: StampedData; onDone: () => void; onBadge: () => void }) {
  const shown = data.parks.slice(0, MAX_STAMPS);
  const one = data.parks.length === 1;
  const after = 350 + (shown.length - 1) * 160 + 350;

  // The date types itself out under a single stamp.
  const full = one ? typedDate(data.date) : "";
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!full) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setTyped(full); return; }
    let i = 0;
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      iv = setInterval(() => { i += 1; setTyped(full.slice(0, i)); if (i >= full.length && iv) clearInterval(iv); }, 35);
    }, 850);
    return () => { clearTimeout(start); if (iv) clearInterval(iv); };
  }, [full]);

  const layout = useMemo(() => {
    if (one) return [{ size: 170, left: (PAGE_W - 170) / 2, top: 46, rot: -6 }];
    const size = 104;
    const step = (PAGE_W - 40 - size) / 2;
    return shown.map((_, i) => ({ size, left: 20 + (i % 3) * step, top: 40 + Math.floor(i / 3) * 96 + (i % 2) * 10, rot: ((i * 23) % 17) - 8 }));
  }, [one, shown]);

  const before = data.npVisited - data.newNp;
  const badge = data.badges[0];
  const title = one ? data.parks[0].name : `${data.parks.length} parks stamped`;

  const share = async () => {
    const text = one
      ? `I just stamped ${data.parks[0].name} in my ParkQuest passport. ${data.npVisited} of ${data.npTotal} National Parks.`
      : `I just stamped ${data.parks.length} parks in my ParkQuest passport. ${data.npVisited} of ${data.npTotal} National Parks.`;
    try {
      if (navigator.share) await navigator.share({ text, url: "https://parkquest.me" });
      else await navigator.clipboard.writeText(`${text} https://parkquest.me`);
    } catch { /* dismissed */ }
  };

  return (
    <div className="pq-moment" style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", flexDirection: "column", alignItems: "center", overflowY: "auto", padding: "48px 22px 32px" }}>
      <style>{`
        .pq-moment { animation: pqFade 250ms ease-out both; background: rgba(8,8,6,0.82); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
        @keyframes pqFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes pqPageIn { from { opacity: 0; transform: translateY(40px) } to { opacity: 1; transform: none } }
        @keyframes pqSlam { 0% { opacity: 0; transform: scale(1.9) rotate(calc(var(--rot) - 10deg)) } 55% { opacity: 1; transform: scale(0.94) rotate(var(--rot)) } 100% { opacity: 0.92; transform: scale(1) rotate(var(--rot)) } }
        @keyframes pqInk { 0% { opacity: 0; transform: scale(0.7) } 30% { opacity: 0.8 } 100% { opacity: 0; transform: scale(1.15) } }
        @keyframes pqUp { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
        @keyframes pqTick { 0% { opacity: 0; transform: scaleY(0.2) } 60% { opacity: 1; transform: scaleY(1.5) } 100% { opacity: 1; transform: none } }
        .pq-slam { animation: pqSlam 500ms cubic-bezier(.4,0,.6,1) both }
        .pq-ink { animation: pqInk 600ms ease-out both }
        .pq-up { animation: pqUp 400ms cubic-bezier(.2,.7,.3,1) both }
        .pq-tick-new { animation: pqTick 400ms ease-out both }
        @media (prefers-reduced-motion: reduce) {
          .pq-slam { animation: pqFade 250ms both; transform: rotate(var(--rot)) }
          .pq-ink { display: none }
          .pq-tick-new { animation: pqFade 200ms both }
        }
      `}</style>

      <div style={{
        position: "relative", width: PAGE_W, maxWidth: "100%", height: PAGE_H, flexShrink: 0, borderRadius: 20, overflow: "hidden",
        background: "linear-gradient(160deg, #FBF4E2, #EADDBF)", boxShadow: "0 30px 60px rgba(0,0,0,0.5)", animation: "pqPageIn 450ms cubic-bezier(.2,.9,.3,1.1) both",
      }}>
        {Array.from({ length: Math.floor(PAGE_H / 22) }, (_, i) => (
          <div key={i} style={{ position: "absolute", left: 0, right: 0, top: 34 + i * 22, height: 1, background: "rgba(120,100,60,0.05)" }} />
        ))}
        <div style={{ height: 34, padding: "0 16px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px dashed rgba(120,90,50,0.35)" }}>
          <span style={mono}>VISAS · ENTRIES</span>
          <span style={mono}>PAGE {Math.max(1, data.npVisited)}</span>
        </div>
        {shown.map((p, i) => {
          const l = layout[i];
          return (
            <div key={p.park_code} style={{ position: "absolute", left: l.size === 170 ? "50%" : l.left, marginLeft: l.size === 170 ? -85 : 0, top: l.top, width: l.size, height: l.size }}>
              <div className="pq-slam" style={{ ["--rot" as string]: `${l.rot}deg`, animationDelay: `${350 + i * 160}ms`, width: l.size, height: l.size } as React.CSSProperties}>
                <ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={seed(p.park_code)} size={l.size} rotated={false} inkColor={INK} customGlyph={p.stamp_glyph ?? null} idSuffix="-moment" />
              </div>
              <div className="pq-ink" style={{ position: "absolute", inset: "-14%", borderRadius: "50%", border: "2px solid rgba(142,43,43,0.35)", animationDelay: `${550 + i * 160}ms`, pointerEvents: "none" }} />
            </div>
          );
        })}
        {one && full && (
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 62, textAlign: "center", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: 13, letterSpacing: 2.2, color: INK, transform: "rotate(-2deg)" }}>{typed}&nbsp;</div>
        )}
        <div style={{ position: "absolute", left: 16, right: 16, bottom: 14, display: "flex", justifyContent: "space-between" }}>
          <span style={{ ...mono, opacity: 0.85 }}>PARKQUEST · USA</span>
          <span style={{ ...mono, opacity: 0.85 }}>NO. {String(Math.max(1, data.npVisited)).padStart(4, "0")}</span>
        </div>
      </div>

      <div className="pq-up" style={{ animationDelay: `${after}ms`, textAlign: "center", marginTop: 20 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: MUTED }}>Stamped</div>
        <h2 style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.6, color: CREAM, margin: "2px 0 0" }}>{title}</h2>
      </div>

      <div className="pq-up" style={{ animationDelay: `${after + 200}ms`, width: PAGE_W, maxWidth: "100%", marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 13.5, color: MUTED }}>
          <span><b style={{ fontSize: 15, color: CREAM }}>{data.npVisited}</b> of {data.npTotal} National Parks</span>
          <span>{Math.max(0, data.npTotal - data.npVisited)} to go</span>
        </div>
        <div style={{ display: "flex", gap: 1.5, height: 12, marginTop: 8 }} aria-label={`${data.npVisited} of ${data.npTotal} National Parks`}>
          {Array.from({ length: data.npTotal }, (_, i) => {
            const state = i < before ? "done" : i < data.npVisited ? "new" : "todo";
            return (
              <span
                key={i}
                className={state === "new" ? "pq-tick-new" : undefined}
                style={{ flex: 1, borderRadius: 1, background: state === "done" ? GREEN : state === "new" ? AMBER : "rgba(255,251,241,0.12)", animationDelay: state === "new" ? `${after + 400 + (i - before) * 80}ms` : undefined }}
              />
            );
          })}
        </div>
      </div>

      {badge && (
        <button className="pq-up" onClick={onBadge} style={{
          animationDelay: `${after + 800}ms`, width: PAGE_W, maxWidth: "100%", marginTop: 18, display: "flex", alignItems: "center", gap: 12, padding: "10px 14px 10px 10px",
          borderRadius: 18, cursor: "pointer", fontFamily: "inherit", textAlign: "left", background: "rgba(255,251,241,0.08)", border: "0.5px solid rgba(255,251,241,0.16)",
        }}>
          <BadgePatch emoji={badge.emoji} tier={badge.tier} size={46} earned design={badge} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: AMBER }}>{data.badges.length > 1 ? `${data.badges.length} new badges` : "New badge"}</span>
            <span style={{ display: "block", fontSize: 15, fontWeight: 800, color: CREAM, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{badge.name}</span>
          </span>
          <ChevronRight size={18} color="rgba(242,235,219,0.7)" />
        </button>
      )}

      <div className="pq-up" style={{ animationDelay: `${after + 400}ms`, width: PAGE_W, maxWidth: "100%", display: "flex", gap: 10, marginTop: 28 }}>
        <button onClick={share} style={{ flex: 1, height: 52, borderRadius: 26, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontSize: 16, fontWeight: 700, color: CREAM, background: "rgba(255,251,241,0.1)", border: "0.5px solid rgba(255,251,241,0.2)" }}>
          <Share size={18} strokeWidth={2.1} /> Share
        </button>
        <button autoFocus onClick={onDone} style={{ flex: 1.4, height: 52, borderRadius: 26, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 16, fontWeight: 800, color: "#12110E", background: CREAM }}>
          Done
        </button>
      </div>
    </div>
  );
}

const mono: React.CSSProperties = { fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: 10, letterSpacing: 1.5, color: "rgba(110,80,40,0.7)" };
