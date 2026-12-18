"use client";

import { useMemo } from "react";
import { CirclePlus } from "lucide-react";
import { openLogVisit } from "@/lib/logVisit.client";
import type { ExploreVisit } from "@/components/explore/types";

// Fill in your passport (v2.1 redesign, design "Web → Explore"): a nudge under
// the collections to add the trips from before ParkQuest. Same rule as the
// app's (apps/mobile/components/ExploreMore.tsx, FILL_UNTIL): it shows until
// you've logged 10 different parks, National Parks and Park Areas alike.
// Add past trips opens the Log a visit dialog in its Add past trips mode.

const FILL_UNTIL = 10;
const CREAM = "#FFFBF1";

export function FillPassport({ visits, loaded }: { visits: ExploreVisit[]; loaded: boolean }) {
  const parkCount = useMemo(
    () => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)).size,
    [visits],
  );
  // Not before visits load, so people with full passports never see it flash.
  if (!loaded || parkCount >= FILL_UNTIL) return null;

  return (
    <section
      style={{
        marginTop: 26, borderRadius: 26, background: "var(--primary)", color: CREAM,
        padding: "24px 24px", display: "flex", alignItems: "center", gap: "18px 28px", flexWrap: "wrap",
      }}
    >
      <div style={{ flex: "1 1 320px", minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "rgba(255,251,241,0.78)" }}>Fill in your passport</div>
        <h2 style={{ fontSize: 26, lineHeight: "32px", fontWeight: 800, letterSpacing: -0.6, margin: "6px 0 0", maxWidth: 360 }}>
          Been to parks before ParkQuest?
        </h2>
        <p style={{ fontSize: 15, lineHeight: "21px", color: "rgba(255,251,241,0.82)", margin: "8px 0 0", maxWidth: 360 }}>
          Tick every park you&apos;ve been to and give a rough year. It takes about 30 seconds, and the stamps land on your timeline.
        </p>
      </div>
      <button
        type="button"
        onClick={() => openLogVisit()}
        className="pq-fill-btn"
        style={{
          height: 44, padding: "0 20px 0 16px", borderRadius: 999, border: "none", cursor: "pointer",
          display: "flex", alignItems: "center", gap: 8, flexShrink: 0,
          background: "var(--accent)", color: CREAM, fontFamily: "inherit", fontSize: 16, fontWeight: 700,
        }}
      >
        <CirclePlus size={18} strokeWidth={2.2} />
        Add past trips
      </button>
      <style>{`.pq-fill-btn { transition: filter 120ms, transform 120ms } .pq-fill-btn:hover { filter: brightness(1.06) } .pq-fill-btn:active { transform: scale(0.97) }`}</style>
    </section>
  );
}
