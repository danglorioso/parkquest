"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon, Plus, X } from "lucide-react";
import { stampInk, stampSpecks, type DatePrecision } from "@parkquest/types";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ParkStamp, stampColor } from "@/components/desktop/ParkStamp";
import { fullStateName } from "@/lib/stateNames";
import { useStampInks } from "@/lib/stampVersions.client";

// The stamp lightbox on the web (v2.1 redesign, session 35), the app's
// (apps/mobile/components/StampLightbox.tsx): the stamp large, the park and
// where it is, "Visited 3 times" (or "Visit to reveal this stamp" / "On your bucket
// list"), each trip with its dates, stars, note and photos, then View park
// page and Log a visit. Year-only dates read "2023". Someone else's stamp
// (owner set): "{name} stamped this · Oct 2025", then "✓ You've been here
// too" or "+ Add to bucket list", and View park page.

export interface LightboxStamp {
  park_code: string;
  name: string;
  states: string;
  colorIdx: number;
}

export interface LightboxVisit {
  id: number;
  visited_date: string | null;
  end_date?: string | null;
  visited_date_precision?: DatePrecision;
  rating?: number | null;
  highlight?: string | null;
  notes?: string | null;
  photos?: string[] | null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Jun 27, 2026", "Jun 27 – 30, 2026", "June 2026" or "2023". */
export function fmtVisitDates(start: string | null, end?: string | null, precision: DatePrecision = "day") {
  if (!start) return "";
  const s = new Date(start);
  if (precision === "year") return String(s.getUTCFullYear());
  if (precision === "month") return `${MONTHS[s.getUTCMonth()]} ${s.getUTCFullYear()}`;
  const opt: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (!end) return s.toLocaleDateString("en-US", { ...opt, year: "numeric" });
  const e = new Date(end);
  if (s.getFullYear() !== e.getFullYear()) {
    return `${s.toLocaleDateString("en-US", { ...opt, year: "numeric" })} – ${e.toLocaleDateString("en-US", { ...opt, year: "numeric" })}`;
  }
  return `${s.toLocaleDateString("en-US", opt)} – ${e.toLocaleDateString("en-US", opt)}, ${s.getFullYear()}`;
}

export interface StampOwner {
  /** Their first name. */
  name: string;
  stampedOn: string | null;
  precision?: DatePrecision;
  youveBeen: boolean;
  bucketListed: boolean;
  onToggleBucket: () => void;
}

export function StampLightbox({ stamp, visits, bucketListed, owner, onClose, onLogVisit }: {
  stamp: LightboxStamp | null;
  /** Your visits to this park. Not used for someone else's stamp. */
  visits: LightboxVisit[];
  bucketListed: boolean;
  owner?: StampOwner;
  onClose: () => void;
  onLogVisit?: (parkCode: string) => void;
}) {
  const sorted = [...visits].sort((a, b) => (b.visited_date ?? "").localeCompare(a.visited_date ?? ""));
  const stamped = !!owner || sorted.length > 0;
  const stampedOn = owner?.stampedOn
    ? owner.precision === "year" ? String(new Date(owner.stampedOn).getUTCFullYear())
      : new Date(owner.stampedOn).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    : null;
  const place = stamp ? stamp.states.split(",").map(s => fullStateName(s.trim())).join(" · ") : "";

  return (
    <Dialog open={!!stamp} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[88vh] overflow-y-auto rounded-[26px] border-[var(--hairline)] bg-[var(--surface)] p-0 sm:max-w-[440px]">
        {stamp && (
          <div style={{ position: "relative", padding: "28px 26px 22px" }}>
            <button onClick={onClose} aria-label="Close" style={{
              position: "absolute", top: 14, right: 14, width: 34, height: 34, borderRadius: 17, cursor: "pointer",
              border: "0.5px solid var(--hairline)", background: "var(--bg)", color: "var(--ink-soft)", display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <X size={16} strokeWidth={2.2} />
            </button>
            <TappableStamp stamp={stamp} earned={stamped} />
            <DialogTitle style={{ textAlign: "center", fontSize: 24, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: "14px 0 2px" }}>
              <Link href={`/parks/${stamp.park_code}`} className="pq-lightbox-name" style={{ color: "inherit", textDecoration: "none" }}>{stamp.name}</Link>
            </DialogTitle>
            <style>{`.pq-lightbox-name:hover { text-decoration: underline !important; text-underline-offset: 3px; }`}</style>
            <div style={{ textAlign: "center", fontSize: 14.5, color: "var(--ink-mute)" }}>{place}</div>
            {owner ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginTop: 10 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>
                  {owner.name} stamped this{stampedOn ? ` · ${stampedOn}` : ""}
                </div>
                {owner.youveBeen ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 14.5, fontWeight: 700, color: "var(--visited)" }}>
                    <Check size={15} strokeWidth={2.6} /> You&apos;ve been here too
                  </div>
                ) : (
                  <button onClick={owner.onToggleBucket} style={{
                    height: 38, padding: "0 16px", borderRadius: 19, cursor: "pointer", fontFamily: "inherit",
                    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14.5, fontWeight: 700,
                    border: "0.5px solid var(--hairline)", background: "var(--bg)",
                    color: owner.bucketListed ? "var(--visited)" : "var(--ink)",
                  }}>
                    {owner.bucketListed ? <Check size={16} strokeWidth={2.6} /> : <Plus size={16} strokeWidth={2.4} />}
                    {owner.bucketListed ? "On your bucket list" : "Add to bucket list"}
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 10, fontSize: 14.5, fontWeight: 700,
                color: stamped ? "var(--visited)" : bucketListed ? "var(--bucket)" : "var(--ink-mute)" }}>
                {stamped && <Check size={15} strokeWidth={2.6} />}
                {stamped ? (sorted.length > 1 ? `Visited ${sorted.length} times` : "Visited once") : bucketListed ? "On your bucket list" : "Visit to reveal this stamp"}
              </div>
            )}

            {!owner && stamped && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
                {sorted.map(v => {
                  const note = v.highlight?.trim() || v.notes?.trim() || null;
                  const n = v.photos?.length ?? 0;
                  return (
                    <div key={v.id} style={{ background: "var(--bg)", border: "0.5px solid var(--hairline)", borderRadius: 14, padding: "11px 13px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>{fmtVisitDates(v.visited_date, v.end_date, v.visited_date_precision)}</span>
                        {v.rating ? <span style={{ fontSize: 13.5, color: "var(--bucket)", letterSpacing: 1 }}>{"★".repeat(Math.round(v.rating))}</span> : null}
                      </div>
                      {note && <div style={{ fontSize: 14, lineHeight: 1.45, color: "var(--ink-soft)", marginTop: 4, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {note}
                      </div>}
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 6, fontSize: 13, color: "var(--ink-mute)" }}>
                        <ImageIcon size={13} strokeWidth={2} /> {n === 0 ? "No photos" : n === 1 ? "1 photo" : `${n} photos`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
              {owner || !onLogVisit ? (
                <Link href={`/parks/${stamp.park_code}`} style={btn(true)}>View park page</Link>
              ) : stamped ? (
                <>
                  <Link href={`/parks/${stamp.park_code}`} style={btn(true)}>View park page</Link>
                  <button onClick={() => onLogVisit(stamp.park_code)} style={btn(false)}>Log another visit</button>
                </>
              ) : (
                <>
                  <button onClick={() => onLogVisit(stamp.park_code)} style={btn(true)}>Log a visit</button>
                  <Link href={`/parks/${stamp.park_code}`} style={btn(false)}>View park page</Link>
                </>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const STAMP = 190;

/**
 * The big stamp. Tapping it squishes it and splashes a few specks of its ink
 * (Dan, Dec 17). A stamp you haven't earned stays a gray blur until your
 * first visit, and only shakes, once on opening and again on each tap.
 * Nothing moves with Reduce Motion on.
 */
function TappableStamp({ stamp, earned }: { stamp: LightboxStamp; earned: boolean }) {
  const inks = useStampInks();
  const box = useRef<HTMLDivElement>(null);
  const [splash, setSplash] = useState<{ n: number; color: string } | null>(null);

  // Opening one you haven't earned shakes it once as the card settles, as in
  // the app (Dan, Dec 24). The dialog zooms in over about 200ms.
  useEffect(() => {
    if (earned || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => box.current?.animate(SHAKE, { duration: 420 }), 260);
    return () => clearTimeout(t);
  }, [stamp.park_code, earned]);

  const poke = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!earned) {
      box.current?.animate(SHAKE, { duration: 420 });
      return;
    }
    box.current?.animate(SQUISH, { duration: 620 });
    const dark = document.documentElement.classList.contains("dark");
    const ink = inks[stamp.park_code];
    setSplash((t) => ({
      n: (t?.n ?? 0) + 1,
      color: ink ? stampInk(ink, dark ? "dark" : "light") : stampColor(stamp.colorIdx, dark),
    }));
  };

  return (
    <button type="button" onClick={poke} className="pq-stamp-tap" aria-label={`${stamp.name} stamp`}
      style={{ position: "relative", display: "block", width: STAMP, height: STAMP, margin: "0 auto", padding: 0, border: 0, background: "none", cursor: "pointer" }}>
      {/* Positioned above the specks, so the ink spatters out from under it. */}
      <div ref={box} style={{ position: "relative", zIndex: 1, opacity: earned ? 1 : 0.7, ...(earned && wornInk(stamp.colorIdx)) }}>
        <ParkStamp parkCode={stamp.park_code} name={stamp.name} states={stamp.states} colorIdx={stamp.colorIdx} size={STAMP} idSuffix="-lightbox"
          {...(!earned && { blur: true, inkColor: "var(--ink-mute)" })} />
      </div>
      {splash && (
        <span key={splash.n} aria-hidden style={{ position: "absolute", left: "50%", top: "50%", pointerEvents: "none" }}>
          {stampSpecks(`${stamp.park_code}:${splash.n}`).map((p, i) => {
            const d = p.size * STAMP;
            return (
              <span key={i} className="pq-speck" style={{
                position: "absolute", left: p.x * STAMP - d / 2, top: p.y * STAMP - d / 2, width: d, height: d, borderRadius: "50%",
                background: splash.color, animationDelay: `${p.delay}ms`,
                ["--dx" as string]: `${p.dx * STAMP}px`, ["--dy" as string]: `${p.dy * STAMP}px`,
              }} />
            );
          })}
        </span>
      )}
      <style>{`
        .pq-stamp-tap:focus-visible { outline: 2px solid var(--primary); outline-offset: 4px; border-radius: 12px; }
        .pq-speck { opacity: 0; animation: pq-speck 640ms cubic-bezier(.2,.7,.3,1) both; }
        @keyframes pq-speck {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          70% { opacity: .85; }
          100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.45); }
        }
      `}</style>
    </button>
  );
}

/** Worn ink over a stamp you have: a mask of uneven pressure and bare flecks
 *  (scripts/make-stamp-wear.mjs, which wraps at its edges), shifted by the
 *  park's seed so stamps don't all wear alike. */
const wornInk = (seed: number): React.CSSProperties => {
  const mask = `url(/stamp-wear.png) ${(seed * 37) % STAMP}px ${(seed * 61) % STAMP}px / ${STAMP}px ${STAMP}px repeat`;
  // A mask cuts off at the box's edge, so leave room for the stamp's tilt.
  return { mask, WebkitMask: mask, padding: 20, margin: -20 };
};

/** Squash, stretch, settle: a rubber stamp bouncing on its handle. */
const SQUISH: Keyframe[] = [
  { transform: "scale(1, 1)", easing: "ease-out" },
  { transform: "scale(1.12, 0.88)", offset: 0.18, easing: "ease-in-out" },
  { transform: "scale(0.93, 1.07)", offset: 0.42, easing: "ease-in-out" },
  { transform: "scale(1.03, 0.97)", offset: 0.66, easing: "ease-in-out" },
  { transform: "scale(0.99, 1.01)", offset: 0.84, easing: "ease-in-out" },
  { transform: "scale(1, 1)" },
];

/** Not yours yet: a quick no. */
const SHAKE: Keyframe[] = [
  { transform: "translateX(0)", easing: "ease-out" },
  { transform: "translateX(-7px) rotate(-2deg)", offset: 0.2, easing: "ease-in-out" },
  { transform: "translateX(6px) rotate(1.5deg)", offset: 0.45, easing: "ease-in-out" },
  { transform: "translateX(-4px) rotate(-1deg)", offset: 0.68, easing: "ease-in-out" },
  { transform: "translateX(2px)", offset: 0.86, easing: "ease-in-out" },
  { transform: "translateX(0)" },
];

const btn = (primary: boolean): React.CSSProperties => ({
  flex: 1, height: 44, borderRadius: 13, display: "flex", alignItems: "center", justifyContent: "center",
  fontSize: 14.5, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", textDecoration: "none",
  background: primary ? "var(--primary)" : "var(--bg)", color: primary ? "#FFFBF1" : "var(--ink)",
  border: primary ? "none" : "0.5px solid var(--hairline)",
});
