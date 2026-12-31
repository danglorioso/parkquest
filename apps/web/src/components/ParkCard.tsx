"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";
import { Check, Bookmark, Plus } from "lucide-react";
import { parkGradient } from "@/lib/parkGradient";
import { statesLabel } from "@/lib/stateNames";

// The park card used by Explore's All parks grid and the collection pages
// (design doc: on web, a collection page shows "the existing park card
// grid"). Moved out of app/parks/page.tsx in the v2.1 redesign (session 33).

export interface CardPark {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  image_url: string | null;
  is_national_park?: boolean;
}

// Every row is as tall as the tallest, so all the cards match however many
// lines their names take.
export const PARK_CARD_GRID: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
  gridAutoRows: "1fr",
  gap: 14,
};

const STATUS_LABEL: Record<string, string> = {
  visited: "Visited",
  bucketList: "Bucket list",
  notVisited: "Not visited",
};

function topoPattern(color: string, opacity: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420' viewBox='0 0 420 420'><g fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1'><path d='M-20 60 Q 60 30 130 60 T 280 60 T 440 60'/><path d='M-20 110 Q 60 80 130 110 T 280 110 T 440 110'/><path d='M-20 160 Q 60 130 130 160 T 280 160 T 440 160'/><path d='M-20 210 Q 60 180 130 210 T 280 210 T 440 210'/><path d='M-20 260 Q 60 230 130 260 T 280 260 T 440 260'/><path d='M-20 310 Q 60 280 130 310 T 280 310 T 440 310'/><path d='M-20 360 Q 60 330 130 360 T 280 360 T 440 360'/><path d='M-20 410 Q 60 380 130 410 T 280 410 T 440 410'/></g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

const SKELETON_GRADIENTS = [
  ["#1F3D2E", "#2F7A4A"],
  ["#2D4F66", "#1F3D2E"],
  ["#7B3A1F", "#C56B3D"],
  ["#3A2E5C", "#6E97A3"],
  ["#2F7A4A", "#2D4F66"],
  ["#1F3D2E", "#3A2E5C"],
];

export function CardSkeleton({ index }: { index: number }) {
  const [a, b] = SKELETON_GRADIENTS[index % SKELETON_GRADIENTS.length];
  const gradient = `linear-gradient(160deg, ${a} 0%, ${b} 100%)`;
  return (
    <div
      style={{
        background: "var(--surface)",
        border: "0.5px solid var(--hairline)",
        borderRadius: 14,
        overflow: "hidden",
        animation: "pqSkeleton 1.6s ease-in-out infinite",
        animationDelay: `${(index % 6) * 0.08}s`,
      }}
    >
      <style>{`@keyframes pqSkeleton { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>
      <div style={{ height: 120, background: gradient, backgroundImage: topoPattern("#ffffff", 0.10) }} />
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 7 }}>
        <div style={{ width: 48, height: 9, borderRadius: 4, background: "var(--surface-alt)" }} />
        <div style={{ width: "80%", height: 14, borderRadius: 5, background: "var(--surface-alt)" }} />
        <div style={{ width: "100%", height: 11, borderRadius: 4, background: "var(--surface-alt)" }} />
        <div style={{ width: "65%", height: 11, borderRadius: 4, background: "var(--surface-alt)" }} />
      </div>
    </div>
  );
}

// ── ParkCard ──────────────────────────────────────────────────────────────────

export function ParkCard({ park, status, showStatus = true }: { park: CardPark; status: "visited" | "bucketList" | "notVisited"; showStatus?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);
  const gradient = parkGradient(park.park_code);
  const state = statesLabel(park.states, 26);

  return (
    <Link href={`/parks/${park.park_code}`} style={{ textDecoration: "none", display: "block", height: "100%" }}>
      <div
        style={{
          height: "100%",
          boxSizing: "border-box",
          background: "var(--surface)",
          border: park.is_national_park ? "1.5px solid var(--primary)" : "0.5px solid var(--hairline)",
          borderRadius: 14,
          overflow: "hidden",
          cursor: "pointer",
          transition: "box-shadow 0.18s ease",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLDivElement).style.boxShadow = "0 0 0 2px #2F7A4A, 0 4px 20px rgba(47,122,74,0.18)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLDivElement).style.boxShadow = "none";
        }}
      >
        {/* Cover image / color band */}
        <div style={{ height: 120, position: "relative", background: gradient, overflow: "hidden" }}>
          {park.image_url && !imgFailed && (
            <Image
              src={park.image_url}
              alt={park.name}
              fill
              sizes="320px"
              style={{ objectFit: "cover" }}
              onError={() => setImgFailed(true)}
            />
          )}
          {/* Gradient overlay so badge stays readable over photos */}
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0) 50%)" }} />
          {showStatus && (
            <div
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                background:
                  status === "visited"    ? "#2F7A4A" :
                  status === "bucketList" ? "#C48A20" :
                  "rgba(30,30,30,0.52)",
                backdropFilter: status === "notVisited" ? "blur(6px)" : undefined,
                borderRadius: 100,
                padding: "4px 10px",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {status === "visited"    && <Check    size={10} strokeWidth={2.8} color="#fff" />}
              {status === "bucketList" && <Bookmark size={10} strokeWidth={2.5} color="#fff" />}
              {status === "notVisited" && <Plus     size={10} strokeWidth={2.8} color="#fff" />}
              <span style={{ fontSize: 10, fontWeight: 700, color: "#fff", letterSpacing: "0.3px" }}>
                {STATUS_LABEL[status]}
              </span>
            </div>
          )}
        </div>

        {/* Info */}
        <div style={{ padding: "12px 14px 14px" }}>
          {/* Sentence case, as everywhere in the v2.1 redesign ("Utah", not "UTAH"). */}
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-mute)", marginBottom: 3 }}>
            {state}
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "var(--ink)", lineHeight: 1.2, letterSpacing: -0.2 }}>
            {park.name}
          </div>
          {park.description && (
            <div
              style={{
                fontSize: 11.5,
                color: "var(--ink-mute)",
                marginTop: 6,
                lineHeight: 1.5,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {park.description}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

