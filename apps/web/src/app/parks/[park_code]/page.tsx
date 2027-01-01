"use client";

import { useUser } from "@clerk/nextjs";
import React, { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  ChevronLeft, ChevronRight, ChevronDown, PenLine, MapPin, Plus, Bookmark, ExternalLink, Phone, Mail, Clock, DollarSign, Navigation, Cloud, Tag, Footprints, ArrowUpRight, TreePine,
} from "lucide-react";
import { LightboxModal, type LightboxImage } from "@/components/LightboxModal";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { useNationalParkCount } from "@/lib/useNationalParkCount";
import { PublicNav, PUBLIC_NAV_HEIGHT } from "@/components/public/PublicNav";
import { PublicFooter } from "@/components/public/PublicFooter";
import { SignUpBanner } from "@/components/public/SignUpBanner";
import { openAuth } from "@/lib/authModal.client";
import { DesktopButton } from "@/components/desktop/DesktopButton";
import { LogVisitModal, type VisitDraft } from "@/components/LogVisitModal";
import { PostCard, type FeedPost } from "@/components/PostCard";
import SignInModal from "@/components/SignInModal";
import SignUpModal from "@/components/SignUpModal";
import type { NpsData } from "@/app/api/parks/[park_code]/nps/route";
import { ParkGuide } from "@/components/park/ParkGuide";
import { statesLabel } from "@/lib/stateNames";
import { VisitorsRow } from "@/components/park/VisitorsRow";
import type { WeatherForecast } from "@/app/api/parks/[park_code]/weather/route";
import { useFormatTemp, useTemperatureUnit } from "@/lib/temperature.client";
import { useDistanceUnit } from "@/lib/distance.client";
import { fmtMilesAway, openNow, splitAlerts, type ParkAlert, type ParkWebcam } from "@parkquest/types";
import { AlertList } from "@/components/park/AlertList";
import { WebcamStrip } from "@/components/park/WebcamStrip";

const ParkMiniMap = dynamic(() => import("@/components/ParkMiniMap"), { ssr: false, loading: () => <div style={{ height: "100%", background: "var(--surface-alt)", borderRadius: 12 }} /> });

// ── Types ─────────────────────────────────────────────────────────────────────

interface ParkData {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
}

interface VisitData {
  id: number;
  park_code: string;
  visited_date: string | null;
  is_bucket_list: boolean;
  title: string | null;
  notes: string | null;
  photos: string[] | null;
  visibility: string | null;
  park_name?: string | null;
  rating?: number | null;
  would_return?: string | null;
  activities?: string[] | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const GRADIENTS = [
  ["#1F3D2E", "#2F7A4A", "#C56B3D"],
  ["#2D4F66", "#1F3D2E", "#D89A3A"],
  ["#7B3A1F", "#C56B3D", "#1F3D2E"],
  ["#3A2E5C", "#6E97A3", "#D89A3A"],
  ["#2F7A4A", "#1F3D2E", "#2D4F66"],
];

function parkGradient(code: string): string {
  const idx = code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length;
  const [a, b, c] = GRADIENTS[idx];
  return `linear-gradient(160deg, ${a} 0%, ${b} 55%, ${c} 130%)`;
}

// ── Topo pattern (wavy lines overlay) ────────────────────────────────────────

function topoPattern(color: string, opacity: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420' viewBox='0 0 420 420'><g fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1'><path d='M-20 60 Q 60 30 130 60 T 280 60 T 440 60'/><path d='M-20 110 Q 60 80 130 110 T 280 110 T 440 110'/><path d='M-20 160 Q 60 130 130 160 T 280 160 T 440 160'/><path d='M-20 210 Q 60 180 130 210 T 280 210 T 440 210'/><path d='M-20 260 Q 60 230 130 260 T 280 260 T 440 260'/><path d='M-20 310 Q 60 280 130 310 T 280 310 T 440 310'/><path d='M-20 360 Q 60 330 130 360 T 280 360 T 440 360'/><path d='M-20 410 Q 60 380 130 410 T 280 410 T 440 410'/></g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

// One size for the big photo and the small ones, so a photo moving between
// them is the same file, already loaded.
const PHOTO_SIZES = "(max-width: 1200px) 100vw, 900px";

// ── Layout ────────────────────────────────────────────────────────────────────
// The main column can be anywhere from phone width to 2,000px and more, so the
// page lays itself out by that width (container queries), not the window's.
//
// Gallery: one big photo with up to four beside it, so none is a thin strip.
// Too narrow for that, four or three go in a row underneath instead.
// Sections: one column in the app's order, then two, then three.
const PARK_LAYOUT_CSS = `
  .pq-park-main { container: park-main / inline-size; }
  .pq-gallery { display: grid; gap: 8px; margin: 14px 32px 0; }
  .pq-gallery > * { position: relative; min-width: 0; min-height: 0; overflow: hidden; border-radius: 10px; }
  .pq-gallery > :first-child { border-radius: 14px; }
  .pq-gallery-0 { grid-template-rows: clamp(360px, 30cqw, 640px); }
  .pq-gallery-1, .pq-gallery-2 { height: clamp(360px, 23cqw, 640px); grid-template-columns: 2fr 1fr; }
  .pq-gallery-2 { grid-template-rows: 1fr 1fr; }
  .pq-gallery-2 > :first-child { grid-row: 1 / -1; }
  .pq-gallery-3, .pq-gallery-4 { grid-template-rows: 360px 120px; }
  .pq-gallery-3 { grid-template-columns: repeat(3, 1fr); }
  .pq-gallery-4 { grid-template-columns: repeat(4, 1fr); }
  .pq-gallery-3 > :first-child, .pq-gallery-4 > :first-child { grid-column: 1 / -1; }

  .pq-sections { display: flex; flex-direction: column; gap: 24px; padding: 24px 32px 40px; }
  .pq-sections > div { display: contents; }
  .pq-group { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
  .pq-group:empty { display: none; }
  .pq-group-place { order: 1; }
  .pq-group-plan { order: 2; }
  .pq-group-weather { order: 3; }

  @container park-main (min-width: 1100px) {
    .pq-gallery-1 { grid-template-columns: 1fr 1fr; }
    .pq-gallery-3, .pq-gallery-4 {
      height: clamp(380px, 23cqw, 640px); grid-template-columns: 2fr 1fr 1fr; grid-template-rows: 1fr 1fr;
    }
    .pq-gallery-3 > :first-child, .pq-gallery-4 > :first-child { grid-column: 1; grid-row: 1 / -1; }
    .pq-gallery-3 > :nth-child(2) { grid-column: 2 / -1; }
  }
  @container park-main (min-width: 1000px) {
    .pq-sections {
      display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto 1fr;
      column-gap: 40px; align-items: start;
    }
    .pq-sections > div { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
    .pq-sections > :nth-child(1), .pq-sections > :nth-child(2) { grid-column: 1; }
    .pq-sections > :nth-child(3) { grid-column: 2; grid-row: 1 / -1; }
  }
  @container park-main (min-width: 1600px) {
    .pq-sections { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: auto; }
    .pq-sections > :nth-child(1) { grid-column: 1; }
    .pq-sections > :nth-child(2) { grid-column: 2; }
    .pq-sections > :nth-child(3) { grid-column: 3; grid-row: 1; }
  }
`;

function Bone({ w, h, r = 8, mb = 0 }: { w?: string | number; h: number | string; r?: number; mb?: number }) {
  return (
    <div
      style={{
        width: w ?? "100%",
        height: h,
        borderRadius: r,
        background: "var(--surface-alt)",
        flexShrink: 0,
        marginBottom: mb || undefined,
        animation: "pqSkeleton 1.4s ease-in-out infinite",
      }}
    />
  );
}

function ParkPageSkeleton() {
  return (
    <DesktopShell fullbleed>
      <style>{`
        @keyframes pqSkeleton {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.45; }
        }
      `}</style>
      <div style={{ display: "flex", height: "100%" }}>

        {/* ── Left column ── */}
        <div className="pq-park-main" style={{ flex: 1, minWidth: 0, overflowY: "auto", background: "var(--bg)" }}>
          <style>{PARK_LAYOUT_CSS}</style>

          {/* Breadcrumb */}
          <div style={{ padding: "18px 32px 0", display: "flex", alignItems: "center", gap: 8 }}>
            <Bone w={60} h={14} r={6} />
            <Bone w={120} h={14} r={6} />
          </div>

          {/* Photos */}
          <div className="pq-gallery pq-gallery-4">
            {[0,1,2,3,4].map((i) => <div key={i}><Bone h="100%" r={0} /></div>)}
          </div>

          <div className="pq-sections">
          <div>
          {/* About */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Bone w={60} h={10} r={4} mb={2} />
            <Bone h={14} r={4} />
            <Bone h={14} r={4} />
            <Bone w="72%" h={14} r={4} />
          </div>

          {/* Quick stats */}
          <div>
            <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "18px 0", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, paddingLeft: 16, paddingRight: 16 }}>
              {[0,1,2,3].map((i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <Bone w={40} h={9} r={4} />
                  <Bone w={56} h={22} r={5} />
                </div>
              ))}
            </div>
          </div>

          </div>
          <div>
          {/* Activities */}
          <div>
            <Bone w={80} h={10} r={4} mb={10} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[90, 70, 110, 80, 95, 65].map((w, i) => <Bone key={i} w={w} h={28} r={100} />)}
            </div>
          </div>

          </div>
          <div>
          {/* Map */}
          <div>
            <Bone w={50} h={10} r={4} mb={10} />
            <Bone h={260} r={12} />
          </div>

          {/* Hours */}
          <div>
            <Bone w={70} h={10} r={4} mb={10} />
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[0,1,2,3,4,5,6].map((i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
                  <Bone w={80} h={13} r={4} />
                  <Bone w={120} h={13} r={4} />
                </div>
              ))}
            </div>
          </div>

          {/* Weather */}
          <div>
            <Bone w={90} h={10} r={4} mb={12} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
              {[0,1,2,3,4,5,6].map((i) => <Bone key={i} h={90} r={10} />)}
            </div>
          </div>
          </div>
          </div>
        </div>

        {/* ── Journal column ── */}
        <div style={{ width: 420, flexShrink: 0, borderLeft: "0.5px solid var(--hairline)", background: "#FAF3E0", padding: "18px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 14, borderBottom: "0.5px dashed rgba(58,46,28,0.22)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Bone w={60} h={9} r={4} />
              <Bone w={120} h={22} r={6} />
            </div>
            <Bone w={88} h={32} r={8} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", gap: 12 }}>
              <Bone w={44} h={44} r={8} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                <Bone w="60%" h={13} r={4} />
                <Bone h={11} r={4} />
                <Bone w="80%" h={11} r={4} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[100, 80, 120, 90].map((w, i) => <Bone key={i} w={w} h={80} r={8} />)}
            </div>
            <Bone h={13} r={4} />
            <Bone w="70%" h={13} r={4} />
          </div>
        </div>

      </div>
    </DesktopShell>
  );
}

// ── Weather day label ────────────────────────────────────────────────────────

function dayLabel(period: { name: string; startTime: string }): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const periodDate = new Date(period.startTime);
  periodDate.setHours(0, 0, 0, 0);
  const diffDays = Math.round((periodDate.getTime() - today.getTime()) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  return period.name.slice(0, 3);
}

// ── Weather emoji ─────────────────────────────────────────────────────────────

function weatherEmoji(shortForecast: string): string {
  const f = shortForecast.toLowerCase();
  if (f.includes("thunder") || f.includes("storm"))       return "⛈️";
  if (f.includes("tornado"))                              return "🌪️";
  if (f.includes("blizzard"))                             return "🌨️";
  if (f.includes("snow") && f.includes("rain"))           return "🌨️";
  if (f.includes("freezing"))                             return "🧊";
  if (f.includes("sleet") || f.includes("wintry"))        return "🌨️";
  if (f.includes("heavy snow") || f.includes("blowing snow")) return "❄️";
  if (f.includes("snow"))                                 return "❄️";
  if (f.includes("heavy rain") || f.includes("showers"))  return "🌧️";
  if (f.includes("rain") || f.includes("drizzle"))        return "🌦️";
  if (f.includes("fog") || f.includes("haze") || f.includes("smoke")) return "🌫️";
  if (f.includes("windy") || f.includes("breezy"))        return "🌬️";
  if (f.includes("partly cloudy") || f.includes("partly sunny") || f.includes("mix")) return "⛅";
  if (f.includes("mostly cloudy") || f.includes("increasing clouds")) return "🌥️";
  if (f.includes("cloud") || f.includes("overcast"))      return "☁️";
  if (f.includes("sunny") || f.includes("clear"))         return "☀️";
  if (f.includes("hot"))                                  return "🌡️";
  return "🌤️";
}

// ── CollapsibleSection ──────────────────────────────────────────────────────────

// The tag beside Operating hours while it's collapsed, like the app's.
const OPEN_TAG: Record<"open" | "closed" | "unknown", { label: string; color: string } | null> = {
  open: { label: "Open", color: "var(--visited)" },
  closed: { label: "Closed", color: "#C0453A" },
  unknown: null,
};

function CollapsibleSection({
  label,
  icon,
  defaultOpen = true,
  collapsedTag,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  /** A small tag beside the arrow while collapsed, e.g. Open / Closed. */
  collapsedTag?: { label: string; color: string } | null;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          width: "100%", background: "none", border: "none", padding: 0,
          marginBottom: open ? 10 : 0, cursor: "pointer",
        }}
      >
        {/* v2.1 redesign: sentence-case section headers ("Operating hours"),
            the labels passed in caps are cased here; no icons. */}
        <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)" }}>
          {label.charAt(0).toUpperCase() + label.slice(1).toLowerCase()}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          {!open && collapsedTag && (
            <span style={{ padding: "3px 9px", borderRadius: 99, fontSize: 12.5, fontWeight: 700, color: collapsedTag.color, background: `color-mix(in srgb, ${collapsedTag.color} 14%, transparent)` }}>{collapsedTag.label}</span>
          )}
          <ChevronDown
            size={13}
            strokeWidth={2.2}
            style={{ color: "var(--ink-mute)", transform: open ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.15s ease" }}
          />
        </span>
      </button>
      {open && children}
    </div>
  );
}

// ── InfoChip ──────────────────────────────────────────────────────────────────

function InfoChip({ children, muted, href }: { children: React.ReactNode; muted?: boolean; href?: string }) {
  const style: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    padding: "4px 10px",
    borderRadius: 100,
    background: muted ? "var(--surface-alt)" : "var(--surface)",
    border: "0.5px solid var(--hairline)",
    fontSize: 11.5,
    fontWeight: 500,
    color: muted ? "var(--ink-soft)" : "var(--ink)",
    textDecoration: "none",
    cursor: href ? "pointer" : "default",
    transition: href ? "background 0.12s ease, border-color 0.12s ease" : undefined,
  };
  if (href) {
    return <Link href={href} style={style}>{children}</Link>;
  }
  return <span style={style}>{children}</span>;
}

// ── StatTile ──────────────────────────────────────────────────────────────────

/** value null: still loading, a short bar where the value goes. */
function StatTile({ label, value, unit, border, sm }: { label: string; value: string | null; unit?: string; border?: boolean; sm?: boolean }) {
  return (
    <div
      style={{
        padding: "0 14px",
        textAlign: "center",
        borderLeft: border ? "0.5px solid var(--hairline-soft)" : "none",
      }}
    >
      <div
        style={{
          // Sentence case (v2.1 redesign): "State", not "STATE".
          fontSize: 13,
          color: "var(--ink-mute)",
          fontWeight: 600,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontWeight: 900,
          fontSize: sm ? 13 : 22,
          color: "var(--ink)",
          marginTop: 4,
          letterSpacing: sm ? 0 : -0.5,
          lineHeight: 1.2,
        }}
      >
        {value === null ? (
          // The value's line height (22 × 1.2), so nothing moves when it arrives.
          <span style={{ display: "inline-block", width: 34, height: 12, margin: "7.2px 0", borderRadius: 6, background: "var(--hairline)", verticalAlign: "top" }} />
        ) : value}
        {value !== null && unit && (
          <span style={{ fontSize: 11, color: "var(--ink-mute)", fontWeight: 500, marginLeft: 3 }}>
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}


// ── JournalColumn ─────────────────────────────────────────────────────────────

function JournalColumn({
  allVisits,
  onEdit,
  onAdd,
  collapsed,
  onToggle,
  onImageClick,
}: {
  allVisits: VisitData[];
  onEdit: (visit: VisitData) => void;
  onAdd: () => void;
  collapsed: boolean;
  onToggle: () => void;
  onImageClick: (images: LightboxImage[], index: number) => void;
}) {
  const paperBg = "#FAF3E0";
  const inkPaper = "#3A2E1C";
  const hairlinePaper = "rgba(58,46,28,0.22)";

  const latestVisit = allVisits
    .filter((v) => !v.is_bucket_list && v.visited_date)
    .sort((a, b) => new Date(b.visited_date!).getTime() - new Date(a.visited_date!).getTime())[0] ?? null;

  const earlierVisits = allVisits
    .filter((v) => !v.is_bucket_list && v.visited_date && v !== latestVisit)
    .sort((a, b) => new Date(b.visited_date!).getTime() - new Date(a.visited_date!).getTime());

  const entryCount = allVisits.filter((v) => !v.is_bucket_list && v.visited_date).length;

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return {
      month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
      day: d.getDate().toString(),
      full: d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    };
  };

  if (collapsed) {
    return (
      <div
        style={{
          width: 48,
          flexShrink: 0,
          borderLeft: "0.5px solid var(--hairline)",
          background: paperBg,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 14,
          gap: 14,
          transition: "width 0.2s ease",
          position: "relative",
        }}
      >
        <button
          onClick={onToggle}
          title="Open journal"
          style={{
            width: 32, height: 32, borderRadius: "50%",
            background: "rgba(58,46,28,0.08)", border: "0.5px solid rgba(58,46,28,0.15)",
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            color: inkPaper, flexShrink: 0,
          }}
        >
          <ChevronLeft size={16} />
        </button>
        {entryCount > 0 && (
          <div
            style={{
              width: 26, height: 26, borderRadius: "50%",
              background: "var(--primary)", color: "#FFFBF1",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 11, fontWeight: 700, flexShrink: 0,
            }}
          >
            {entryCount}
          </div>
        )}
        <div
          style={{
            writingMode: "vertical-rl",
            textOrientation: "mixed",
            transform: "rotate(180deg)",
            fontFamily: "var(--font-mono)",
            fontSize: 9,
            letterSpacing: "1.6px",
            color: "rgba(58,46,28,0.4)",
            textTransform: "uppercase",
            fontWeight: 600,
            marginTop: 4,
            userSelect: "none",
          }}
        >
          Journal
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: 420,
        flexShrink: 0,
        borderLeft: "0.5px solid var(--hairline)",
        background: paperBg,
        display: "flex",
        flexDirection: "column",
        overflow: "visible",
        transition: "width 0.2s ease",
        position: "relative",
      }}
    >
      {/* Collapse toggle — centered on left border */}
      <button
        onClick={onToggle}
        title="Collapse journal"
        style={{
          position: "absolute",
          left: -16,
          top: "50%",
          transform: "translateY(-50%)",
          width: 32, height: 32, borderRadius: "50%",
          background: paperBg,
          border: "0.5px solid var(--hairline)",
          cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: inkPaper,
          zIndex: 10,
          boxShadow: "0 1px 4px rgba(0,0,0,0.10)",
        }}
      >
        <ChevronRight size={14} />
      </button>

      {/* Journal header */}
      <div
        style={{
          padding: "18px 22px 14px",
          borderBottom: `0.5px dashed ${hairlinePaper}`,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 9.5,
                letterSpacing: "1.6px",
                color: "var(--ink-mute)",
                textTransform: "uppercase",
                fontWeight: 600,
              }}
            >
              JOURNAL
            </div>
            <div
              style={{
                fontWeight: 800,
                fontSize: 22,
                color: inkPaper,
                letterSpacing: -0.3,
                marginTop: 2,
              }}
            >
              Your entries
            </div>
          </div>
          <DesktopButton size="sm" primary onClick={onAdd}>
            <Plus size={13} strokeWidth={2.4} /> Log a visit
          </DesktopButton>
        </div>
      </div>

      {/* Journal body */}
      <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px 24px", position: "relative" }}>
        {latestVisit ? (
          <div>
            {/* Date header */}
            {(() => {
              const d = formatDate(latestVisit.visited_date!);
              return (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                  <div
                    style={{
                      width: 56,
                      padding: "6px 0",
                      textAlign: "center",
                      background: "var(--primary)",
                      color: "#FFFBF1",
                      borderRadius: 8,
                      fontWeight: 800,
                      lineHeight: 1.1,
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ fontSize: 10, letterSpacing: "1.2px", opacity: 0.85, fontFamily: "var(--font-mono)" }}>
                      {d.month}
                    </div>
                    <div style={{ fontSize: 18 }}>{d.day}</div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: inkPaper }}>{d.full}</div>
                    <div style={{ fontSize: 12.5, color: "var(--ink-mute)", marginTop: 1 }}>
                      {latestVisit.visibility ?? "Private"}
                    </div>
                  </div>
                  <button
                    onClick={() => onEdit(latestVisit)}
                    style={{
                      background: "transparent", border: "0.5px solid rgba(58,46,28,0.18)",
                      borderRadius: 8, padding: "5px 10px", cursor: "pointer",
                      display: "flex", alignItems: "center", gap: 5,
                      fontSize: 11, fontWeight: 600, color: inkPaper, flexShrink: 0,
                    }}
                  >
                    <PenLine size={11} strokeWidth={2} /> Edit
                  </button>
                </div>
              );
            })()}

            {/* Title */}
            {latestVisit.title && (
              <div style={{ fontWeight: 700, fontSize: 16, color: inkPaper, marginBottom: 8 }}>
                {latestVisit.title}
              </div>
            )}

            {/* Notes */}
            {latestVisit.notes ? (
              <div style={{ fontSize: 15, color: inkPaper, lineHeight: 1.65, marginBottom: 16 }}>
                {latestVisit.notes}
              </div>
            ) : (
              <p style={{ fontSize: 14, color: "var(--ink-mute)", fontStyle: "italic", marginBottom: 16 }}>
                No notes for this visit.
              </p>
            )}

            {/* Photos */}
            {latestVisit.photos && latestVisit.photos.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "1.4px", color: "var(--ink-mute)", textTransform: "uppercase", marginBottom: 8, fontWeight: 600 }}>
                  {latestVisit.photos.length} PHOTO{latestVisit.photos.length !== 1 ? "S" : ""}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
                  {latestVisit.photos.slice(0, 9).map((url, i) => (
                    <Image
                      key={i}
                      src={url}
                      alt=""
                      width={400}
                      height={88}
                      onClick={() => onImageClick(latestVisit.photos!.map((u) => ({ url: u })), i)}
                      style={{ width: "100%", height: 88, objectFit: "cover", borderRadius: 6, cursor: "pointer" }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Earlier visits */}
            {earlierVisits.length > 0 && (
              <div style={{ paddingTop: 16, borderTop: `0.5px dashed ${hairlinePaper}` }}>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "1.4px", color: "var(--ink-mute)", textTransform: "uppercase", marginBottom: 10, fontWeight: 600 }}>
                  EARLIER VISITS
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {earlierVisits.map((v, i) => {
                    const d = formatDate(v.visited_date!);
                    return (
                      <div key={i} style={{ background: "rgba(0,0,0,0.04)", borderRadius: 8, padding: "10px 12px", borderLeft: "2px solid var(--primary)" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 3 }}>
                          <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, letterSpacing: "1px", color: "var(--ink-mute)", fontWeight: 600 }}>
                            {d.full.toUpperCase()}
                          </div>
                          <button
                            onClick={() => onEdit(v)}
                            style={{ background: "transparent", border: "none", padding: "2px 4px", cursor: "pointer", color: "var(--ink-mute)", flexShrink: 0, display: "flex", alignItems: "center" }}
                          >
                            <PenLine size={11} strokeWidth={2} />
                          </button>
                        </div>
                        {v.notes && <div style={{ fontSize: 12.5, color: inkPaper, lineHeight: 1.45 }}>{v.notes}</div>}
                        {v.title && !v.notes && <div style={{ fontSize: 12.5, color: inkPaper }}>{v.title}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Empty journal CTA */
          <button
            onClick={onAdd}
            style={{
              width: "100%", padding: 40,
              border: "1.5px dashed var(--hairline)", background: "transparent",
              borderRadius: 14, cursor: "pointer",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
              color: "var(--ink-mute)", fontFamily: "var(--font-sans)",
            }}
          >
            <PenLine size={28} strokeWidth={1.8} />
            <div style={{ fontWeight: 700, fontSize: 15, color: "var(--ink)" }}>Start your journal</div>
            <div style={{ fontSize: 12.5 }}>Notes, photos, companions — keep it for you.</div>
          </button>
        )}
      </div>
    </div>
  );
}

// ── Public sign-up CTA panel (replaces journal for logged-out visitors) ────────

function SignUpPanel({ parkName, parkCode, open, onToggle, onSignIn, onSignUp }: {
  parkName: string;
  parkCode: string;
  open: boolean;
  onToggle: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  const parkCount = useNationalParkCount();
  const paperBg = "#FAF3E0";
  const inkPaper = "#3A2E1C";
  // "loading" until ParkPosts reports back; the sign-up block only shows when there are no posts.
  const [postsState, setPostsState] = useState<"loading" | "some" | "none">("loading");
  const onHasPosts = useCallback((has: boolean) => setPostsState(has ? "some" : "none"), []);
  const hasPosts = postsState === "some";
  // Never wider than the screen less a sliver of the page, for phones.
  const panelWidth = `min(${hasPosts ? 480 : 340}px, calc(100vw - 24px))`;

  // Outer box animates its width; the clip box keeps the panel's content from
  // reflowing while it slides, and the toggle sits outside the clip so it stays visible.
  return (
    <div style={{ position: "relative", flexShrink: 0, height: "100%", width: open ? panelWidth : 0, transition: "width 240ms ease" }}>
    <div style={{ height: "100%", width: "100%", overflow: "hidden" }}>
    <div
      style={{
        width: panelWidth,
        height: "100%",
        minHeight: 0,
        borderLeft: "0.5px solid var(--hairline)",
        background: paperBg,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        // With public posts the CTA pins to the top and the posts scroll below it.
        justifyContent: hasPosts ? "flex-start" : "center",
        padding: hasPosts ? "24px 20px 0" : "40px 28px",
        gap: hasPosts ? 14 : 20,
        textAlign: "center",
      }}
    >
      <>
      <div style={{
        width: 64, height: 64, borderRadius: 18,
        background: "rgba(31,61,46,0.08)",
        border: "0.5px solid rgba(31,61,46,0.15)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <TreePine size={30} style={{ color: "var(--primary)" }} strokeWidth={1.6} />
      </div>

      <div>
        <div style={{ fontWeight: 800, fontSize: 20, color: inkPaper, letterSpacing: -0.3, lineHeight: 1.2, marginBottom: 8 }}>
          Been to {parkName}?
        </div>
        <div style={{ fontSize: 13.5, color: "rgba(58,46,28,0.65)", lineHeight: 1.6 }}>
          Log your visit, write journal entries, earn badges, and track all {parkCount} National Parks on your personal map.
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
        <Link href="/sign-up" onClick={(e) => { e.preventDefault(); onSignUp(); }} style={{ textDecoration: "none" }}>
          <button style={{
            width: "100%",
            background: "var(--primary)", border: "none",
            borderRadius: 10, padding: "11px 20px",
            fontSize: 14, fontWeight: 700, color: "#FFFBF1", cursor: "pointer",
          }}>
            Create free account
          </button>
        </Link>
        <Link href={`/sign-in?redirect=${encodeURIComponent(`/parks/${parkCode}`)}`} onClick={(e) => { e.preventDefault(); onSignIn(); }} style={{ textDecoration: "none" }}>
          <button style={{
            width: "100%",
            background: "transparent",
            border: "0.5px solid rgba(58,46,28,0.22)",
            borderRadius: 10, padding: "11px 20px",
            fontSize: 14, fontWeight: 600, color: inkPaper, cursor: "pointer",
          }}>
            Sign in
          </button>
        </Link>
      </div>
      </>

      <ParkPosts
        key={parkCode}
        parkCode={parkCode}
        isSignedIn={false}
        onEditVisit={() => {}}
        variant="sidebar"
        onHasPosts={onHasPosts}
      />
    </div>
    </div>
    <button
      onClick={onToggle}
      aria-label={open ? "Collapse community panel" : "Expand community panel"}
      style={{
        position: "absolute", left: -8, top: "50%", transform: "translateY(-50%)", zIndex: 5,
        width: 18, height: 44, borderRadius: 10, cursor: "pointer", padding: 0,
        background: "#FAF3E0", border: "0.5px solid var(--hairline)", color: "var(--ink-mute)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      {open ? <ChevronRight size={12} strokeWidth={2} /> : <ChevronLeft size={12} strokeWidth={2} />}
    </button>
    </div>
  );
}

// ── Community posts ───────────────────────────────────────────────────────────

function ParkPosts({
  parkCode,
  isSignedIn,
  onEditVisit,
  variant = "column",
  onHasPosts,
}: {
  parkCode: string;
  isSignedIn: boolean | null | undefined;
  onEditVisit: (visitId: number) => void;
  /** "sidebar" fills its parent and scrolls the list; "column" is the in-page section. */
  variant?: "column" | "sidebar";
  onHasPosts?: (has: boolean) => void;
}) {
  const [data, setData] = useState<{ yours: FeedPost[]; community: FeedPost[]; community_total?: number } | null>(null);
  const [tab, setTab] = useState<"community" | "yours">("community");
  const [open, setOpen] = useState(true);

  useEffect(() => {
    fetch(`/api/parks/${parkCode}/posts`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setData(d);
        setTab(d.community.length > 0 || d.yours.length === 0 ? "community" : "yours");
      })
      .catch(() => {});
  }, [parkCode]);

  const handleLike = (postId: number, currentlyLiked: boolean) => {
    setData((prev) => {
      if (!prev) return prev;
      const bump = (list: FeedPost[]) =>
        list.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: !currentlyLiked, like_count: p.like_count + (currentlyLiked ? -1 : 1) }
            : p
        );
      return { yours: bump(prev.yours), community: bump(prev.community) };
    });
    (currentlyLiked
      ? fetch(`/api/likes?postId=${postId}`, { method: "DELETE" })
      : fetch("/api/likes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId }) })
    ).catch(() => {});
  };

  const handleDelete = (postId: number) => {
    setData((prev) =>
      prev
        ? { yours: prev.yours.filter((p) => p.id !== postId), community: prev.community.filter((p) => p.id !== postId) }
        : prev
    );
  };

  const handleUserBlocked = (userId: string) => {
    setData((prev) =>
      prev
        ? {
            yours: prev.yours.filter((p) => p.clerk_user_id !== userId),
            community: prev.community.filter((p) => p.clerk_user_id !== userId),
          }
        : prev
    );
  };

  useEffect(() => {
    if (data) onHasPosts?.(data.yours.length > 0 || data.community.length > 0);
  }, [data, onHasPosts]);

  if (!data || (data.yours.length === 0 && data.community.length === 0)) return null;

  const showTabs = isSignedIn && data.yours.length > 0;
  const activeList = tab === "yours" ? data.yours : data.community;

  return (
    <div style={variant === "sidebar"
      ? { width: "100%", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }
      : { padding: "0 32px 40px" }}>
      {variant !== "sidebar" && (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: open ? 12 : 0, flexShrink: 0 }}>
        <button
          onClick={() => setOpen((v) => !v)}
          style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", padding: 0, cursor: "pointer" }}
        >
          <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)" }}>
            Community
          </span>
          <ChevronDown
            size={13}
            strokeWidth={2.2}
            style={{ color: "var(--ink-mute)", transform: open ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.15s ease" }}
          />
        </button>
        {open && showTabs && (
          <div style={{ display: "flex", gap: 2, background: "var(--surface-alt)", borderRadius: 11, padding: 3 }}>
            {(["community", "yours"] as const).map((key) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                style={{
                  border: "none", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontFamily: "inherit",
                  fontSize: 13.5, fontWeight: 700,
                  background: tab === key ? "var(--surface)" : "transparent",
                  color: tab === key ? "var(--ink)" : "var(--ink-mute)",
                  boxShadow: tab === key ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                }}
              >
                {key === "community" ? "Community" : "Your posts"}
              </button>
            ))}
          </div>
        )}
      </div>
      )}
      {variant === "sidebar" && (
        <div style={{ flexShrink: 0, textAlign: "left", marginBottom: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 24, color: "var(--ink)", letterSpacing: -0.5, lineHeight: 1.15 }}>Community</div>
          <div style={{ fontSize: 14, color: "var(--ink-mute)", marginTop: 4 }}>
            {(() => { const n = Math.max(data.community_total ?? 0, activeList.length); return `${n} ${n === 1 ? "post" : "posts"} about this park`; })()}
          </div>
        </div>
      )}

      {!open ? null : activeList.length === 0 ? (
        <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--ink-mute)" }}>
          {tab === "yours" ? "You haven't posted about this park yet." : "No community posts yet."}
        </div>
      ) : (
        // The sidebar list scrolls. Rows are max-content because post cards clip
        // their overflow, so a flex column would squash them to fit instead.
        <div style={variant === "sidebar"
          ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridAutoRows: "max-content", gap: 12, flex: 1, minHeight: 0, overflowY: "auto", paddingBottom: 24 }
          : { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16, alignItems: "start" }}>
          {activeList.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onLike={handleLike}
              onDelete={handleDelete}
              onEditVisit={onEditVisit}
              onUserBlocked={handleUserBlocked}
              compact={variant === "sidebar"}
            />
          ))}
          {!isSignedIn && (data.community_total ?? 0) > activeList.length && (
            <button type="button" onClick={() => openAuth("signup")} style={{
              height: 44, borderRadius: 14, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700,
              background: "var(--primary)", color: "#FFFBF1", flexShrink: 0,
            }}>
              Sign up to see all {data.community_total} posts
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Shared park info content ──────────────────────────────────────────────────

function ParkInfoContent({
  park,
  nps,
  alerts,
  webcams,
  forecast,
  allParks,
  visits,
  trips,
  visitsLoaded,
  isSignedIn,
  activitiesExpanded,
  setActivitiesExpanded,
  topicsExpanded,
  setTopicsExpanded,
  onLightbox,
  onLogVisit,
  onEditVisit,
  status,
  footer,
  showCommunity = true,
  onAuthRequired,
}: {
  park: ParkData;
  nps: NpsData | null;
  alerts: ParkAlert[];
  webcams: ParkWebcam[];
  forecast: WeatherForecast | null;
  allParks: ParkData[];
  visits: VisitData[];
  /** Your visits to every park; null while they load. */
  trips: VisitData[] | null;
  visitsLoaded: boolean;
  isSignedIn: boolean | null | undefined;
  activitiesExpanded: boolean;
  setActivitiesExpanded: (v: boolean) => void;
  topicsExpanded: boolean;
  setTopicsExpanded: (v: boolean) => void;
  onLightbox: (images: LightboxImage[], index: number) => void;
  onLogVisit: () => void;
  onEditVisit: (visitId: number) => void;
  status: "visited" | "bucketList" | "notVisited";
  /** Rendered at the end of the scroll column — the signed-out layout's site footer. */
  footer?: React.ReactNode;
  /** Community posts at the bottom of the column — signed-out pages show them in the sidebar instead. */
  showCommunity?: boolean;
  /** Signed-out actions that need an account (log a visit, bucket list) open the sign-in prompt. */
  onAuthRequired?: () => void;
}) {
  const fmtTemp = useFormatTemp();
  const tempUnit = useTemperatureUnit();
  const distanceUnit = useDistanceUnit();
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const npsRef = useRef(nps);
  npsRef.current = nps;

  // Reset when park changes
  useEffect(() => {
    setHeroIdx(0);
    setHeroLoaded(false);
  }, [nps]);

  // Preload all images client-side
  useEffect(() => {
    if (!nps) return;
    nps.images.forEach(img => {
      const el = new window.Image();
      el.src = img.url;
    });
  }, [nps]);

  // Slideshow timer — starts after first hero image loads
  useEffect(() => {
    if (!heroLoaded || !nps || nps.images.length < 2) return;
    const tid = setInterval(() => {
      setHeroIdx(prev => (prev + 1) % npsRef.current!.images.length);
    }, 5000);
    return () => clearInterval(tid);
  }, [heroLoaded, nps]);

  // Distance, as in the app's stat row — but only when the browser already
  // allows location. The page never asks (the parks list asks when you sort
  // by closest).
  const [distanceMi, setDistanceMi] = useState<number | null>(null);
  useEffect(() => {
    setDistanceMi(null);
    const lat = parseFloat(park.latitude ?? "");
    const lng = parseFloat(park.longitude ?? "");
    if (!isSignedIn || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (!navigator.permissions?.query || !navigator.geolocation) return;
    let cancelled = false;
    navigator.permissions.query({ name: "geolocation" }).then((perm) => {
      if (cancelled || perm.state !== "granted") return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          const toRad = (d: number) => (d * Math.PI) / 180;
          const dLat = toRad(lat - pos.coords.latitude);
          const dLng = toRad(lng - pos.coords.longitude);
          const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pos.coords.latitude)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
          setDistanceMi(3958.8 * 2 * Math.asin(Math.sqrt(a)));
        },
        () => {},
        { maximumAge: 300000, timeout: 10000 },
      );
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [park.latitude, park.longitude, isSignedIn]);
  const distanceLabel = distanceMi == null ? null
    : fmtMilesAway(distanceMi, distanceUnit);

  // Hero image and strip computation
  const totalImgs = nps?.images?.length ?? 0;
  // The next photos after the big one, never repeating it: up to four, or
  // four placeholders until the photos arrive.
  const sideCount = nps ? Math.max(0, Math.min(4, totalImgs - 1)) : 4;
  const sideImages = Array.from({ length: sideCount }, (_, i) => {
    const actualIdx = totalImgs > 0 ? (heroIdx + 1 + i) % totalImgs : i;
    return { img: nps?.images[actualIdx], actualIdx };
  });

  const gradient = parkGradient(park.park_code);
  const { banner: urgentAlerts, rest: otherAlerts } = splitAlerts(alerts);

  return (
    <div className="pq-park-main" style={{ flex: 1, minWidth: 0, overflowY: "auto", background: "var(--bg)" }}>
      <style>{PARK_LAYOUT_CSS}</style>
      {/* Breadcrumb */}
      <div style={{ padding: "18px 32px 0", display: "flex", alignItems: "center", gap: 6 }}>
        <Link
          href="/parks"
          style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--ink-mute)", textDecoration: "none", fontSize: 12.5, fontWeight: 500 }}
        >
          <ChevronLeft size={14} strokeWidth={2.2} /> Parks
        </Link>
        <span style={{ color: "var(--ink-mute)", fontSize: 12 }}>›</span>
        <span style={{ fontSize: 12.5, color: "var(--ink)", fontWeight: 700 }}>{park.name}</span>
      </div>

      {/* Photos: the big one, then the next few */}
      <div className={`pq-gallery pq-gallery-${sideCount}`}>
        <div>
          <style>{`@keyframes parkHeroFadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
          <div style={{ position: "absolute", inset: 0, background: gradient, backgroundImage: topoPattern("#ffffff", 0.10), pointerEvents: "none" }} />
          {/* Every slide stays mounted and cross-fades by opacity — remounting
              the one changing image blanked the hero to the gradient for a frame. */}
          {nps?.images.map((img, i) => (
            <Image
              key={img.url}
              src={img.url}
              alt={img.altText || park.name}
              fill
              sizes={PHOTO_SIZES}
              onLoad={() => { if (!heroLoaded) setHeroLoaded(true); }}
              onClick={() => onLightbox(nps.images.map((im) => ({ url: im.url, caption: im.title || undefined, credit: im.credit || undefined })), heroIdx)}
              style={{
                objectFit: "cover", cursor: "pointer",
                opacity: i === heroIdx ? 1 : 0,
                transition: "opacity 1s ease",
                animation: i === 0 ? "parkHeroFadeIn 1.2s ease both" : undefined,
              }}
            />
          ))}
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.42) 35%, rgba(0,0,0,0) 65%)", pointerEvents: "none" }} />
          <div style={{ position: "absolute", bottom: 18, left: 22, right: 22, color: "#FFFBF1", pointerEvents: "none" }}>
            <div style={{ marginBottom: 6 }}>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "rgba(255,251,241,0.92)", letterSpacing: "1.4px", textTransform: "uppercase", textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>
                {statesLabel(park.states, 60)}
              </div>
            </div>
            <div style={{ fontWeight: 800, fontSize: 44, letterSpacing: -1, lineHeight: 1 }}>{park.name}</div>
          </div>
        </div>
        {sideImages.map(({ img, actualIdx }, i) => (
          <div key={i} style={{ background: gradient, backgroundImage: topoPattern("#ffffff", 0.10) }}>
            {img && (
              <Image
                key={img.url}
                src={img.url}
                alt={img.altText || ""}
                fill
                sizes={PHOTO_SIZES}
                onClick={() => onLightbox(nps!.images.map((im) => ({ url: im.url, caption: im.title || undefined, credit: im.credit || undefined })), actualIdx)}
                style={{ objectFit: "cover", cursor: "pointer", animation: "parkHeroFadeIn 0.8s ease both" }}
              />
            )}
          </div>
        ))}
      </div>

      {/* Dangers and closures, above everything else. Nothing when there are none. */}
      {urgentAlerts.length > 0 && (
        <div role="region" aria-label="Closures and dangers" style={{ margin: "14px 32px 0" }}>
          <AlertList alerts={urgentAlerts} />
        </div>
      )}

      <div className="pq-sections">
      <div>
      {/* About */}
      {park.description && (
        <div>
          <CollapsibleSection label="ABOUT">
            <div style={{ fontSize: 16, color: "var(--ink-soft)", lineHeight: 1.6 }}>{park.description}</div>
          </CollapsibleSection>
        </div>
      )}

      {/* Quick stats — only for signed-in users */}
      {isSignedIn && (
        <div>
          {/* Same tiles, in the same order, as the app's stat row: Distance
              only when it's known. A multi-state park's states fall back to
              codes ("WY, MT, ID") where the full names won't fit a tile. */}
          <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "14px 0", display: "grid", gridTemplateColumns: `repeat(${distanceLabel ? 4 : 3}, 1fr)` }}>
            <StatTile label={park.states.includes(",") ? "States" : "State"} value={statesLabel(park.states, distanceLabel ? 14 : 20)} />
            <StatTile label="Status" value={!visitsLoaded ? null : status === "visited" ? "Visited" : status === "bucketList" ? "Bucket list" : "Not yet"} border />
            <StatTile label="Visits" value={!visitsLoaded ? null : visits.filter((v) => !v.is_bucket_list && v.visited_date).length.toString()} border />
            {distanceLabel && <StatTile label="Distance" value={distanceLabel} border />}
          </div>
        </div>
      )}

      {/* Who's been here, then the guide: the match line (signed in, not
          stamped) and when people visit (v2.1 redesign, session 34). */}
      <div>
        <VisitorsRow parkCode={park.park_code} signedOut={!isSignedIn} />
      </div>
      <ParkGuide
        parkCode={park.park_code}
        trips={isSignedIn && status !== "visited" ? trips : null}
        frame={(guide) => (
          <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: "16px 18px" }}>
            {guide}
          </div>
        )}
      />

      {/* Quick actions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {isSignedIn ? (
          <>
            {status !== "visited" ? (
              <DesktopButton primary onClick={onLogVisit}>
                <Plus size={14} strokeWidth={2.4} /> Log a visit
              </DesktopButton>
            ) : (
              <DesktopButton onClick={onLogVisit}>
                <Plus size={14} strokeWidth={2.4} /> Log another visit
              </DesktopButton>
            )}
            <Link href={`/map?park=${park.park_code}`} style={{ textDecoration: "none" }}>
              <DesktopButton>
                <MapPin size={14} strokeWidth={2} /> View on map
              </DesktopButton>
            </Link>
          </>
        ) : (
          <>
            <Link href="/sign-in" onClick={(e) => { e.preventDefault(); onAuthRequired?.(); }} style={{ textDecoration: "none" }}>
              <DesktopButton primary>
                <Plus size={14} strokeWidth={2.4} /> Log a visit
              </DesktopButton>
            </Link>
            <Link href="/sign-in" onClick={(e) => { e.preventDefault(); onAuthRequired?.(); }} style={{ textDecoration: "none" }}>
              <DesktopButton>
                <Bookmark size={14} strokeWidth={2} /> Bucket list
              </DesktopButton>
            </Link>
            <span style={{ alignSelf: "center", fontSize: 13.5, color: "var(--ink-mute)" }}>Free account needed</span>
          </>
        )}
      </div>

      {otherAlerts.length > 0 && (
        <div>
          <CollapsibleSection label="PARK ALERTS">
            <AlertList alerts={otherAlerts} />
          </CollapsibleSection>
        </div>
      )}

      </div>

      {/* ── Info sections, open or closed as in the app. In one column they're
          in the app's order too, by the groups' CSS order. ── */}
      <div>
        <div className="pq-group">
        {/* Activities */}
        {nps?.activities && nps.activities.length > 0 && (() => {
          const LIMIT = 8;
          const shown = activitiesExpanded ? nps.activities : nps.activities.slice(0, LIMIT);
          const hidden = nps.activities.length - LIMIT;
          return (
            <CollapsibleSection
              label="ACTIVITIES"
              icon={<Footprints size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                {shown.map((a, i) => <InfoChip key={i} href={`/parks?activity=${encodeURIComponent(a)}`}>{a}</InfoChip>)}
                {!activitiesExpanded && hidden > 0 && (
                  <button onClick={() => setActivitiesExpanded(true)} style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 100, background: "var(--surface)", border: "0.5px solid var(--hairline)", fontSize: 11.5, fontWeight: 600, color: "var(--primary)", cursor: "pointer" }}>
                    +{hidden} more
                  </button>
                )}
                {activitiesExpanded && nps.activities.length > LIMIT && (
                  <button onClick={() => setActivitiesExpanded(false)} style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 100, background: "var(--surface)", border: "0.5px solid var(--hairline)", fontSize: 11.5, fontWeight: 500, color: "var(--ink-mute)", cursor: "pointer" }}>
                    Show less
                  </button>
                )}
              </div>
            </CollapsibleSection>
          );
        })()}

        {/* Topics */}
        {nps?.topics && nps.topics.length > 0 && (() => {
          const LIMIT = 8;
          const shown = topicsExpanded ? nps.topics : nps.topics.slice(0, LIMIT);
          const hidden = nps.topics.length - LIMIT;
          return (
            <CollapsibleSection
              label="TOPICS"
              defaultOpen={false}
              icon={<Tag size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                {shown.map((t, i) => <InfoChip key={i} muted href={`/parks?topic=${encodeURIComponent(t)}`}>{t}</InfoChip>)}
                {!topicsExpanded && hidden > 0 && (
                  <button onClick={() => setTopicsExpanded(true)} style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 100, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", fontSize: 11.5, fontWeight: 600, color: "var(--primary)", cursor: "pointer" }}>
                    +{hidden} more
                  </button>
                )}
                {topicsExpanded && nps.topics.length > LIMIT && (
                  <button onClick={() => setTopicsExpanded(false)} style={{ display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 100, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", fontSize: 11.5, fontWeight: 500, color: "var(--ink-mute)", cursor: "pointer" }}>
                    Show less
                  </button>
                )}
              </div>
            </CollapsibleSection>
          );
        })()}

        {/* Operating hours */}
        {nps?.operatingHours && nps.operatingHours.length > 0 && (
          <CollapsibleSection
            label="OPERATING HOURS"
            defaultOpen={false}
            collapsedTag={OPEN_TAG[openNow(nps.operatingHours[0], park.states) ?? "unknown"]}
            icon={<Clock size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
          >
            {nps.operatingHours.map((h, i, hours) => {
              const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
              const dayLabels: Record<string, string> = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };
              return (
                <div key={i} style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "14px 18px", marginBottom: i < hours.length - 1 ? 8 : 0 }}>
                  {hours.length > 1 && <div style={{ fontWeight: 700, fontSize: 13, color: "var(--ink)", marginBottom: 10 }}>{h.name}</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "48px 1fr", rowGap: 6, columnGap: 12 }}>
                    {days.map((day) => h.standardHours[day] != null && (
                      <React.Fragment key={day}>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 700, color: "var(--ink-mute)", letterSpacing: "0.6px", paddingTop: 1 }}>{dayLabels[day]}</span>
                        <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{h.standardHours[day]}</span>
                      </React.Fragment>
                    ))}
                  </div>
                  {h.description && <div style={{ fontSize: 12, color: "var(--ink-mute)", marginTop: 10, lineHeight: 1.5 }}>{h.description}</div>}
                </div>
              );
            })}
          </CollapsibleSection>
        )}

        </div>
        <div className="pq-group pq-group-plan">
        {/* Entrance fees */}
        {nps?.entranceFees && nps.entranceFees.length > 0 && (
          <CollapsibleSection
            label="ENTRANCE FEES"
            defaultOpen={false}
            icon={<DollarSign size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {nps.entranceFees.map((fee, i) => (
                <div key={i} style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "12px 14px", display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <div style={{ fontWeight: 900, fontSize: 18, color: "var(--primary)", letterSpacing: -0.5, lineHeight: 1, flexShrink: 0, paddingTop: 2 }}>
                    ${parseFloat(fee.cost).toFixed(0)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--ink)", marginBottom: 2, overflowWrap: "break-word" }}>{fee.title}</div>
                    {fee.description && <div style={{ fontSize: 11.5, color: "var(--ink-mute)", lineHeight: 1.5, overflowWrap: "break-word" }}>{fee.description}</div>}
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Directions */}
        {nps?.directionsInfo && (
          <CollapsibleSection
            label="DIRECTIONS"
            defaultOpen={false}
            icon={<Navigation size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
          >
            <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "14px 18px" }}>
              <div style={{ fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.6, marginBottom: nps.directionsUrl ? 12 : 0 }}>
                {nps.directionsInfo}
              </div>
              {nps.directionsUrl && (
                <a href={nps.directionsUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "var(--primary)", textDecoration: "none" }}>
                  <ExternalLink size={12} strokeWidth={2.2} /> Get directions
                </a>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* Contact */}
        {(nps?.phone || nps?.email || nps?.url) && (
          <CollapsibleSection label="CONTACT" defaultOpen={false}>
            <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
              {nps.phone && (
                <a href={`tel:${nps.phone}`} style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--ink)" }}>
                  <Phone size={13} strokeWidth={2} style={{ color: "var(--ink-mute)", flexShrink: 0 }} />
                  <span style={{ fontSize: 12.5 }}>{nps.phone}</span>
                </a>
              )}
              {nps.email && (
                <a href={`mailto:${nps.email}`} style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--ink)" }}>
                  <Mail size={13} strokeWidth={2} style={{ color: "var(--ink-mute)", flexShrink: 0 }} />
                  <span style={{ fontSize: 12.5 }}>{nps.email}</span>
                </a>
              )}
              {nps.url && (
                <a href={nps.url} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--primary)" }}>
                  <ExternalLink size={13} strokeWidth={2} style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Official NPS page</span>
                </a>
              )}
            </div>
          </CollapsibleSection>
        )}
        </div>
      </div>

      <div>
        <div className="pq-group pq-group-place">
        {/* Location map */}
        {park.latitude && park.longitude && (
          <CollapsibleSection
            label="LOCATION"
            icon={<MapPin size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
          >
            <div style={{ height: 220, borderRadius: 12, overflow: "hidden", border: "0.5px solid var(--hairline)" }}>
              <ParkMiniMap
                parkCode={park.park_code}
                lat={parseFloat(park.latitude)}
                lng={parseFloat(park.longitude)}
                allParks={allParks}
              />
            </div>
            {isSignedIn && (
              <Link href={`/map?park=${park.park_code}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 8, padding: "7px 0", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 8, fontSize: 11.5, fontWeight: 600, color: "var(--ink-mute)", textDecoration: "none" }}>
                <ArrowUpRight size={12} strokeWidth={2.2} /> Open full map
              </Link>
            )}
          </CollapsibleSection>
        )}
        </div>
        <div className="pq-group pq-group-weather">
      {webcams.length > 0 && (
        <div>
          <CollapsibleSection label="WEBCAMS">
            <WebcamStrip webcams={webcams} />
          </CollapsibleSection>
        </div>
      )}
      {/* Weather — last, as in the app */}
      {(forecast || nps?.weatherInfo) && (
        <div>
          <CollapsibleSection
            label="WEATHER"
            icon={<Cloud size={11} strokeWidth={2} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />}
          >
          {forecast && forecast.periods.length > 0 && (() => {
            const daytime = forecast.periods.filter((p) => p.isDaytime);
            type Period = WeatherForecast["periods"][number];
            const nightEntries: [string, Period][] = forecast.periods
              .filter((p) => !p.isDaytime)
              .map((p) => [p.name.replace(" Night", "").replace(" night", ""), p]);
            const nightMap = new Map<string, Period>(nightEntries);
            return (
              // A strip that snaps day by day as it scrolls (design doc: Web → Park page).
              <div style={{ display: "flex", gap: 8, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 4, marginBottom: nps?.weatherInfo ? 12 : 0 }}>
                {daytime.slice(0, 7).map((period, i) => {
                  const night = nightMap.get(period.name);
                  const shortDay = dayLabel(period);
                  return (
                    <div key={i} style={{ flex: "0 0 112px", scrollSnapAlign: "start", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14, padding: "12px 8px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-mute)" }}>{shortDay}</div>
                      <div style={{ fontSize: 30, lineHeight: 1 }}>{weatherEmoji(period.shortForecast)}</div>
                      <div style={{ fontWeight: 800, fontSize: 15, color: "var(--ink)", lineHeight: 1 }}>{fmtTemp(period.temperature, period.temperatureUnit)}{tempUnit}</div>
                      {night && <div style={{ fontSize: 11, color: "var(--ink-mute)", fontWeight: 500 }}>{fmtTemp(night.temperature, night.temperatureUnit)}</div>}
                      <div style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.3, marginTop: 2 }}>{period.shortForecast}</div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
          {nps?.weatherInfo && (
            <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "14px 18px", fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.6 }}>
              {nps.weatherInfo}
            </div>
          )}
          </CollapsibleSection>
        </div>
      )}
        </div>
      </div>
      </div>

      {showCommunity && (
        <ParkPosts key={park.park_code} parkCode={park.park_code} isSignedIn={isSignedIn} onEditVisit={onEditVisit} />
      )}

      {/* Data attribution */}
      <div style={{ padding: "20px 32px 32px", borderTop: "0.5px solid var(--hairline)", marginTop: 8 }}>
        <p style={{ fontSize: 11, color: "var(--ink-mute)", lineHeight: 1.6, margin: 0 }}>
          Park information is sourced directly from the{" "}
          <a href="https://www.nps.gov" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
            National Park Service (NPS)
          </a>
          . Weather forecasts are provided by the{" "}
          <a href="https://www.weather.gov" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
            National Weather Service (NWS)
          </a>
          . ParkQuest does not guarantee the accuracy, completeness, or timeliness of any information displayed. Always verify details with official sources before your visit.
        </p>
      </div>

      {footer}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ParkDetailPage({
  params,
}: {
  params: Promise<{ park_code: string }>;
}) {
  const { park_code } = use(params);
  const { isLoaded, isSignedIn } = useUser();
  const parkCount = useNationalParkCount();

  const [park, setPark]       = useState<ParkData | null>(null);
  const [visits, setVisits]   = useState<VisitData[]>([]);
  const [trips, setTrips]     = useState<VisitData[] | null>(null);
  // Until /api/visits answers, Status and Visits show a loading bar, not a
  // guessed "Not yet" and 0 that then jump (Dan, Dec 19).
  const [visitsLoaded, setVisitsLoaded] = useState(false);
  const [allParks, setAllParks] = useState<ParkData[]>([]);
  const [loading, setLoading] = useState(true);
  const [logVisitOpen, setLogVisitOpen]   = useState(false);
  const [logVisitDraft, setLogVisitDraft] = useState<Partial<VisitDraft> | undefined>(undefined);
  const [logVisitEditMode, setLogVisitEditMode] = useState(false);
  const [nps, setNps] = useState<NpsData | null>(null);
  const [alerts, setAlerts] = useState<ParkAlert[]>([]);
  const [webcams, setWebcams] = useState<ParkWebcam[]>([]);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [journalOpen, setJournalOpen] = useState(false);
  const [activitiesExpanded, setActivitiesExpanded] = useState(true);
  const [topicsExpanded, setTopicsExpanded] = useState(true);
  const [lightbox, setLightbox] = useState<{ images: LightboxImage[]; index: number } | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  // On phones the sign-up panel would squeeze the page, so it starts closed
  // there; its tab still opens it.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setSidePanelOpen(false);
  }, []);
  const [authModal, setAuthModal] = useState<null | "signin" | "signup">(null);
  // Fetch NPS and weather data for everyone (public)
  useEffect(() => {
    fetch(`/api/parks/${park_code}/nps`)
      .then((r) => r.json())
      .then((data) => setNps(data))
      .catch(() => {});
    fetch(`/api/parks/${park_code}/weather`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => data && setForecast(data))
      .catch(() => {});
    // NPS alerts and webcams: optional, so a failure shows neither. Cleared
    // first, so one park's closures never show on the next.
    let cancelled = false;
    setAlerts([]);
    setWebcams([]);
    fetch(`/api/parks/${park_code}/alerts`)
      .then((r) => r.ok ? r.json() : [])
      .then((data) => { if (!cancelled) setAlerts(data); })
      .catch(() => {});
    fetch(`/api/parks/${park_code}/webcams`)
      .then((r) => r.ok ? r.json() : [])
      .then((data) => { if (!cancelled) setWebcams(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [park_code]);

  // Fetch all parks for the mini-map
  useEffect(() => {
    fetch("/api/parks").then((r) => r.ok ? r.json() : []).then(setAllParks).catch(() => {});
  }, []);

  // Fetch park data for everyone (public)
  useEffect(() => {
    fetch(`/api/parks/${park_code}`)
      .then((r) => r.ok ? r.json() : null)
      .then((parkData) => setPark(parkData))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [park_code]);

  // Fetch visits only when signed in
  useEffect(() => {
    if (!isSignedIn) return;
    setVisitsLoaded(false);
    fetch("/api/visits")
      .then((r) => r.ok ? r.json() : [])
      .then((allVisits) => {
        const parkVisits = (allVisits as VisitData[]).filter((v) => v.park_code === park_code);
        setVisits(parkVisits);
        setTrips(allVisits as VisitData[]);
        setJournalOpen(parkVisits.some((v) => !v.is_bucket_list && v.visited_date));
      })
      .catch(console.error)
      .finally(() => setVisitsLoaded(true));
  }, [isSignedIn, park_code]);

  const openLogVisit = () => {
    setLogVisitDraft({ parkCode: park_code });
    setLogVisitEditMode(false);
    setLogVisitOpen(true);
  };

  // The dialog loads the whole visit itself.
  const openEditVisit = (v: VisitData) => {
    setLogVisitDraft({ visitId: v.id, parkCode: park_code });
    setLogVisitEditMode(true);
    setLogVisitOpen(true);
  };

  const refreshVisits = async () => {
    const res = await fetch("/api/visits");
    if (!res.ok) return;
    const all = await res.json();
    setVisits((all as VisitData[]).filter((v) => v.park_code === park_code));
    setTrips(all as VisitData[]);
  };

  // Opens the edit modal for a visit referenced by a post (e.g. from the
  // community posts section), rather than one already in `visits`.
  const openEditVisitById = (visitId: number) => {
    setLogVisitDraft({ visitId });
    setLogVisitEditMode(true);
    setLogVisitOpen(true);
  };

  const latestVisit = visits
    .filter((v) => !v.is_bucket_list && v.visited_date)
    .sort((a, b) => new Date(b.visited_date!).getTime() - new Date(a.visited_date!).getTime())[0] ?? null;

  const status: "visited" | "bucketList" | "notVisited" = latestVisit
    ? "visited"
    : visits.some((v) => v.is_bucket_list)
    ? "bucketList"
    : "notVisited";

  if (loading) return <ParkPageSkeleton />;

  if (!park) {
    return (
      <DesktopShell fullbleed>
        <div className="flex items-center justify-center h-full" style={{ color: "var(--ink-mute)" }}>
          Park not found.
        </div>
      </DesktopShell>
    );
  }

  const sharedInfoProps = {
    park,
    nps,
    alerts,
    webcams,
    forecast,
    allParks,
    visits,
    trips,
    visitsLoaded,
    isSignedIn,
    activitiesExpanded,
    setActivitiesExpanded,
    topicsExpanded,
    setTopicsExpanded,
    onLightbox: (images: LightboxImage[], index: number) => setLightbox({ images, index }),
    onLogVisit: openLogVisit,
    onEditVisit: openEditVisitById,
    status,
    onAuthRequired: () => setAuthModal("signup"),
  };

  // Public layout for unauthenticated users
  if (isLoaded && !isSignedIn) {
    return (
      <div style={{ minHeight: "100dvh", background: "var(--bg)" }}>
        <PublicNav active="parks" redirectTo={`/parks/${park_code}`} />

        <div style={{ display: "flex", height: `calc(100dvh - ${PUBLIC_NAV_HEIGHT}px)`, overflow: "hidden" }}>
          <ParkInfoContent {...sharedInfoProps} showCommunity={false} footer={<>
            <SignUpBanner title={`Track your visit to ${park.name}`} sub={`Log visits, earn badges, and explore all ${parkCount} National Parks on ParkQuest.`} />
            <PublicFooter />
          </>} />
          <SignUpPanel
            parkName={park.name}
            parkCode={park.park_code}
            open={sidePanelOpen}
            onToggle={() => setSidePanelOpen((v) => !v)}
            onSignIn={() => setAuthModal("signin")}
            onSignUp={() => setAuthModal("signup")}
          />
        </div>

        <SignInModal
          open={authModal === "signin"}
          onOpenChange={(open) => { if (!open) setAuthModal(null); }}
          switchToSignUp={() => setAuthModal("signup")}
        />
        <SignUpModal
          open={authModal === "signup"}
          onOpenChange={(open) => { if (!open) setAuthModal(null); }}
          switchToSignIn={() => setAuthModal("signin")}
        />
      </div>
    );
  }

  // Authenticated layout
  return (
    <DesktopShell fullbleed>
      <div style={{ display: "flex", height: "100%" }}>
        <ParkInfoContent {...sharedInfoProps} />

        <JournalColumn
          allVisits={visits}
          onEdit={(v) => openEditVisit(v)}
          onAdd={() => openLogVisit()}
          collapsed={!journalOpen}
          onToggle={() => setJournalOpen((v) => !v)}
          onImageClick={(images, index) => setLightbox({ images, index })}
        />
      </div>

      <LogVisitModal
        open={logVisitOpen}
        onClose={() => { setLogVisitOpen(false); setLogVisitDraft(undefined); setLogVisitEditMode(false); }}
        onPosted={refreshVisits}
        initialDraft={logVisitDraft}
        editMode={logVisitEditMode}
      />

      {lightbox && (
        <LightboxModal
          images={lightbox.images}
          startIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}
    </DesktopShell>
  );
}
