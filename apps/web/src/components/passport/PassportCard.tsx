"use client";

import { useId, useMemo } from "react";
import { NATIONAL_PARK_COUNT, mrzHandle, mrzNameParts } from "@parkquest/types";
import { TeamStar } from "@/components/AdminStar";
import { HUES, RESTING_GLOW, restingBand, restingHues, usePassportShimmer } from "./usePassportShimmer";

// The passport card on the web (v2.1 redesign, session 35; design doc: Web →
// Passport page). The app's card (apps/mobile/components/PassportFace.tsx,
// with HolographicShine's PASSPORT_LINES behind it) laid out landscape: an
// olive cover, dense gold guilloche waves over a pale sage seal that runs
// off the right edge, then the face: a static microprint band, the
// foil-ringed avatar, the 32px cream name, foil stats for National Parks,
// Park Areas and Badges, one tick per National Park, and the MRZ lines. The app's tilt shimmer
// follows the pointer here (usePassportShimmer); the card itself stays flat. Document-style caps are kept on
// purpose (design doc: the passport's exception to sentence case).

const COVER = "#2F4430";
/** Corner radius in px, the same 24 as the app (v2.1.1 §2.1.1.10). */
const PASSPORT_RADIUS = 24;
const CREAM = "#FFFCF2";
const CREAM_SOFT = "#CDC4B1";
const CREAM_MRZ = "rgba(232,226,204,0.78)";
const RULE = "rgba(232,226,204,0.32)";
const FOIL = "linear-gradient(135deg, #ECB6A2, #E2AB55, #EFCB80, #F3DA9F)";
const BAND_FOIL = "linear-gradient(90deg, #E2B29C, #E3AC6C, #E9C389, #E2B29C, #E3AC6C, #E9C389, #E2B29C)";
const RING = "linear-gradient(90deg, #EDB8A0, #E4AC70, #F4DDA7)";
const TICK_ON = "#EAB9B3";
const TICK_OFF = "rgba(255,251,241,0.13)";
// Quieter for contrast behind the name and numbers, as on the app (Dan, Dec 23).
const WAVE_INK = "rgba(222,190,128,0.17)";
const SEAL_INK = "rgba(190,214,170,0.2)";
const BAND_LIGHT = "linear-gradient(90deg, rgba(255,248,230,0), rgba(255,248,230,0.07) 30%, rgba(255,250,240,0.14) 50%, rgba(255,248,230,0.07) 70%, rgba(255,248,230,0))";
// Your own passport adds Friends as a fourth, as in the app: equal quarters,
// with one word per line in the labels when the card is narrow.
const STAT_FLEX = [1.25, 1, 0.7];

// The pattern is drawn in a fixed box and scaled to cover the card.
const PW = 760;
const PH = 420;

export interface PassportCardStat { label: string; value: string; of?: string }

const shortParkName = (n: string) => n.replace(/ National Park.*$/, "");
const monthYear = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });

/** The band's line, the app's: "DAN GLORIOSO ✦ HOLDER SINCE AUG 2014 ✦ FIRST STAMP ACADIA ✦ 16 OF 65 ✦", repeated. */
export function passportMicroprint({ name, firstVisit, joinedAt, stamped, total }: {
  name: string;
  /** The holder's first stamp, if any: since when, and where. */
  firstVisit: { date: string; parkName: string } | null;
  joinedAt: string | null | undefined;
  stamped: number;
  total: number;
}) {
  const since = firstVisit ? monthYear(firstVisit.date) : joinedAt ? monthYear(joinedAt) : null;
  const parts = [
    name.toUpperCase(),
    since ? `HOLDER SINCE ${since.toUpperCase()}` : null,
    firstVisit ? `FIRST STAMP ${shortParkName(firstVisit.parkName).toUpperCase()}` : null,
    `${stamped} OF ${total || NATIONAL_PARK_COUNT}`,
  ].filter(Boolean);
  return `${parts.join(" ✦ ")} ✦ `.repeat(4);
}

/** The two MRZ lines: name, then id, joined date, stamps and handle. */
export function passportMrz({ name, userId, joinedAt, username, stamped }: {
  name: string | null;
  userId: string | null | undefined;
  joinedAt: string | null | undefined;
  username: string | null;
  stamped: number;
}): [string, string] {
  const parts = mrzNameParts(name ?? "Explorer");
  const surname = (parts[0] ?? "UNKNOWN").slice(0, 12);
  // One-word names leave the given-name field as filler, as a real passport
  // does (it used to say EXPLORER, which read as placeholder text).
  const given = parts.slice(1).join("<").slice(0, 10);
  const line1 = `P<USA<<${surname}<<${given}`.padEnd(44, "<").slice(0, 44);
  const uid = userId?.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(-7).padStart(7, "0") ?? "0000000";
  const joined = joinedAt ? new Date(joinedAt).toISOString().slice(2, 10).replace(/-/g, "") : "000000";
  const uname = mrzHandle(username ?? "").slice(0, 9).padEnd(9, "<");
  const line2 = `${uid}<USA${joined}${String(stamped).padStart(3, "0")}${uname}`.padEnd(44, "<").slice(0, 44);
  return [line1, line2];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Fine horizontal waves (the app's fineWaves: gap 8.5, amplitude 4, wavelength 80). */
function wavePaths() {
  const rows: string[] = [];
  for (let y = 4; y < PH + 8; y += 8.5) {
    let d = `M0 ${y.toFixed(1)}`;
    for (let x = 0; x <= PW; x += 10) {
      d += ` L${x} ${(y + 4 * Math.sin((x / 80) * Math.PI * 2 + y * 0.05)).toFixed(2)}`;
    }
    rows.push(d);
  }
  return rows.join(" ");
}

/** Five colors a fifth of the wheel apart, the app's vivid ones, started `turn` degrees round. */
function Rainbow({ id, turn, from = 0 }: { id: string; turn: number; from?: number }) {
  return (
    <defs>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={from} y1={0} x2={PW} y2={0}>
        {[0, 1, 2, 3, 4].map(i => <stop key={i} offset={i / 4} stopColor={`hsl(${(turn + i * 72) % 360} 100% 66%)`} />)}
      </linearGradient>
    </defs>
  );
}

function SealLines({ seal, stroke }: { seal: ReturnType<typeof sealShapes>; stroke: string }) {
  return (
    <g fill="none" stroke={stroke} strokeWidth={0.6}>
      {seal.petals.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} />)}
      {seal.rings.map((r, i) => <circle key={`r${i}`} cx={PW * 0.95} cy={PH * 0.5} r={r} strokeWidth={i === 0 ? 1 : 0.6} />)}
    </g>
  );
}

/** A guilloche rosette: circles around the seal's center, plus its frame rings. */
function sealShapes(cx: number, cy: number, r: number) {
  const petals: { cx: number; cy: number; r: number }[] = [];
  const N = 48;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    // Offset so the circles leave a small open center rather than meeting in a bright dot.
    petals.push({ cx: cx + r * 0.6 * Math.cos(a), cy: cy + r * 0.6 * Math.sin(a), r: r * 0.42 });
  }
  return { petals, rings: [r * 1.06, r * 1.42, r * 1.5, r * 1.76] };
}

export function PassportCard({
  avatarUrl, name, username, microprint, stats, ticksFilled, ticksTotal, mrzLine1, mrzLine2, fill = false,
}: {
  avatarUrl: string | null;
  name: string | null;
  username: string | null;
  /** The band's line, e.g. "DAN GLORIOSO ✦ HOLDER SINCE AUG 2014 ✦ …". */
  microprint: string;
  /** National Parks, Park Areas, Badges, and Friends on your own passport. */
  stats: PassportCardStat[];
  ticksFilled: number;
  /** How many National Parks there are, one tick each. */
  ticksTotal?: number;
  mrzLine1: string;
  mrzLine2: string;
  /** Grow to the height of a flex column, spreading the face out. */
  fill?: boolean;
}) {
  const ref = usePassportShimmer();
  const id = useId();
  const waves = useMemo(() => wavePaths(), []);
  // Large and faint, partly off the right edge, clear of the stats (the landscape card is wider than the app's).
  const seal = useMemo(() => sealShapes(PW * 0.95, PH * 0.5, PW * 0.15), []);
  const ticks = ticksTotal || NATIONAL_PARK_COUNT;
  const filled = Math.max(0, Math.min(ticks, ticksFilled));

  // Two layers (v2.1.1 §2.1.1.10): the outer one casts the shadow; the inner one
  // clips every layer to the 24px corners. clip-path catches what overflow
  // alone lets through in Safari (the foil's blend mode, transforms), and it
  // would cut off a shadow on the same element, hence the split.
  return (
    <div style={{ ...(fill && { flex: "1 0 auto", display: "flex" }), borderRadius: PASSPORT_RADIUS, boxShadow: "0 18px 48px rgba(20,30,20,0.28), 0 2px 6px rgba(0,0,0,0.12)" }}>
    <div
      ref={ref}
      className="pq-passport"
      style={{
        ...(fill && { flex: 1, minWidth: 0, display: "flex" }),
        position: "relative", overflow: "hidden", borderRadius: PASSPORT_RADIUS, background: COVER, color: CREAM,
        clipPath: `inset(0 round ${PASSPORT_RADIUS}px)`, isolation: "isolate",
      }}
    >
      <style>{`
        .pq-passport .pq-foil-text { background: ${FOIL}; background-size: 220% 220%; background-position: 50% 50%; -webkit-background-clip: text; background-clip: text; color: transparent; }
        .pq-passport .pq-stats { container-type: inline-size; }
        @container (max-width: 500px) {
          .pq-passport .pq-stats4 .pq-stat-label { white-space: normal !important; word-spacing: 100vw; line-height: 1.15; letter-spacing: 0.8px !important; }
          .pq-passport .pq-stats4 .pq-stat-value { font-size: 28px !important; }
          .pq-passport .pq-stats4 .pq-stat-of { font-size: 11.5px !important; margin-left: 1px !important; white-space: nowrap; }
        }
        /* Phones: the tracked labels (National Parks, Park Areas) would run into each other. */
        @media (max-width: 520px) { .pq-passport .pq-stat-label { letter-spacing: 0.6px !important; } }
        .pq-passport .pq-shine { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
        .pq-passport [data-hue], .pq-passport [data-glow] { will-change: opacity; }
        .pq-passport [data-band] { will-change: transform; }
      `}</style>

      {/* The line work: the sage seal, then gold waves over it. */}
      <svg aria-hidden viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="xMidYMid slice" className="pq-shine">
        <SealLines seal={seal} stroke={SEAL_INK} />
        <path d={waves} fill="none" stroke={WAVE_INK} strokeWidth={0.7} />
      </svg>
      {/* The shimmer (usePassportShimmer): the seal and the waves again in
          rainbow ink, and a soft band of light across them. */}
      <svg aria-hidden data-glow viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="xMidYMid slice" className="pq-shine" style={{ opacity: RESTING_GLOW }}>
        <Rainbow id={`${id}-seal`} turn={40} from={PW * 0.7} />
        <SealLines seal={seal} stroke={`url(#${id}-seal)`} />
      </svg>
      {restingHues.map((opacity, i) => (
        <svg key={i} aria-hidden data-hue viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="xMidYMid slice" className="pq-shine" style={{ opacity }}>
          <Rainbow id={`${id}-${i}`} turn={i * (360 / HUES)} />
          <path d={waves} fill="none" stroke={`url(#${id}-${i})`} strokeWidth={0.8} />
        </svg>
      ))}
      <div aria-hidden data-band style={{
        position: "absolute", left: "15%", width: "70%", top: "-100%", height: "300%", pointerEvents: "none",
        background: BAND_LIGHT, transform: restingBand,
      }} />

      <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {/* Microprint band: static, starts mid-phrase and runs off the right edge. */}
        <div style={{ height: 34, overflow: "hidden", display: "flex", alignItems: "center" }}>
          <span style={{
            marginLeft: -150, whiteSpace: "nowrap", fontSize: 9, fontWeight: 800, letterSpacing: 2,
            background: BAND_FOIL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
          }}>{microprint}</span>
        </div>
        <div style={{ borderTop: `1px dashed ${RULE}` }} />

        <div style={{ flex: 1, padding: "26px 26px 24px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ width: 64, height: 64, borderRadius: 32, padding: 2.5, background: RING, flexShrink: 0 }}>
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" style={{ width: 59, height: 59, borderRadius: "50%", objectFit: "cover", display: "block" }} />
              ) : (
                <span style={{ width: 59, height: 59, borderRadius: "50%", background: "#7F9766", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 21, fontWeight: 800, color: CREAM }}>
                  {initials(name ?? "Explorer")}
                </span>
              )}
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.8, color: CREAM_SOFT, whiteSpace: "nowrap", overflow: "hidden" }}>
                PARKQUEST PASSPORT
              </div>
              {/* The team's star (Dan, Dec 11), cream on the green cover. */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <div style={{
                  fontSize: 32, fontWeight: 800, letterSpacing: -0.9, lineHeight: 1.15, color: CREAM,
                  textShadow: "0 1px 12px rgba(0,0,0,0.25)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                }}>
                  {name ?? "Explorer"}
                </div>
                <TeamStar username={username} size={21} bg={CREAM} fg={COVER} />
              </div>
              {username && <div style={{ fontSize: 14.5, color: CREAM_SOFT }}>@{username}</div>}
            </div>
          </div>

          <div className="pq-stats">
          <div className={stats.length > 3 ? "pq-stats4" : undefined} style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
            {stats.map((s, i) => (
              <div key={s.label} style={{ flex: stats.length > 3 ? 1 : STAT_FLEX[i] ?? 1, minWidth: 0 }}>
                <div className="pq-stat-label" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 1.4, color: CREAM_SOFT, textTransform: "uppercase", whiteSpace: "nowrap" }}>{s.label}</div>
                <div style={{ display: "flex", alignItems: "baseline" }}>
                  <span data-foil className="pq-foil-text pq-stat-value" style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.15 }}>{s.value}</span>
                  {s.of && <span className="pq-stat-of" style={{ fontSize: 13, fontWeight: 600, color: CREAM_SOFT, marginLeft: 2 }}>/ {s.of}</span>}
                </div>
              </div>
            ))}
          </div>
          </div>

          {/* One tick per national park, peach for the ones stamped. */}
          <svg width="100%" height={6} viewBox={`0 0 ${ticks * 10} 10`} preserveAspectRatio="none" aria-label={`${filled} of ${ticks} national parks`}>
            {Array.from({ length: ticks }, (_, i) => (
              <rect key={i} x={i * 10} y={0} width={8} height={10} fill={i < filled ? TICK_ON : TICK_OFF} />
            ))}
          </svg>
        </div>

        <div style={{ borderTop: `1px dashed ${RULE}` }} />
        <div style={{ padding: "14px 26px 18px", fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: 12, letterSpacing: 1, lineHeight: "17px", color: CREAM_MRZ, whiteSpace: "nowrap", overflow: "hidden" }}>
          <div>{mrzLine1}</div>
          <div>{mrzLine2}</div>
        </div>
      </div>
    </div>
    </div>
  );
}

/** The card while it loads: the cover, held to the real card's height by a hidden one. `friends`: your own card, with its fourth stat. */
export function PassportCardSkeleton({ fill = false, friends = false }: { fill?: boolean; friends?: boolean }) {
  return (
    <div aria-hidden style={{ ...(fill && { flex: "1 0 auto" }), borderRadius: PASSPORT_RADIUS, background: COVER, opacity: 0.85 }}>
      <div style={{ visibility: "hidden" }}>
        <PassportCard
          avatarUrl={null} name="Explorer" username="explorer" microprint="" ticksFilled={0} mrzLine1="<" mrzLine2="<"
          stats={["National Parks", "Park Areas", "Badges", ...(friends ? ["Friends"] : [])].map(label => ({ label, value: "0" }))}
        />
      </div>
    </div>
  );
}
