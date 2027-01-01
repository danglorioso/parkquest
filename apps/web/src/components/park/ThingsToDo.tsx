"use client";

import { useState } from "react";
import { thingPhoto, type ThingToDo } from "@parkquest/types";

// Things to do at a park, from NPS, the app's strip
// (apps/mobile/components/ThingsToDo.tsx): each opens its page on nps.gov.
// A Hikes filter shows when a park has hikes and other things too.

const chip = (on: boolean): React.CSSProperties => ({
  padding: "6px 13px", borderRadius: 99, fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer",
  color: on ? "#FFFBF1" : "var(--ink)", background: on ? "var(--primary)" : "var(--surface)",
  border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
});

export function ThingsToDo({ things }: { things: readonly ThingToDo[] }) {
  const [hikesOnly, setHikesOnly] = useState(false);
  const hikes = things.filter(t => t.hike);
  const canFilter = hikes.length > 0 && hikes.length < things.length;
  const shown = canFilter && hikesOnly ? hikes : things;

  return (
    <div>
      {canFilter && (
        <div style={{ display: "flex", gap: 7, marginBottom: 10 }}>
          <button style={chip(!hikesOnly)} aria-pressed={!hikesOnly} onClick={() => setHikesOnly(false)}>All {things.length}</button>
          <button style={chip(hikesOnly)} aria-pressed={hikesOnly} onClick={() => setHikesOnly(true)}>Hikes {hikes.length}</button>
        </div>
      )}
      {/* key: a new filter starts from the first card. */}
      <div key={String(hikesOnly)} style={{ display: "flex", gap: 10, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 4 }}>
        {shown.map(t => (
          <a
            key={t.id}
            href={t.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ flex: "0 0 212px", scrollSnapAlign: "start", display: "block", overflow: "hidden", background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14, textDecoration: "none" }}
          >
            <span style={{ display: "block", position: "relative", aspectRatio: "3 / 2", background: "var(--surface-alt)" }}>
              {/* Straight from NPS, which resizes its own photos. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thingPhoto(t.image)} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </span>
            <span style={{ display: "block", padding: "10px 12px 12px" }}>
              <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: "var(--ink)" }}>{t.title}</span>
              {t.line && <span style={{ display: "block", marginTop: 3, fontSize: 12.5, color: "var(--ink-mute)" }}>{t.line}</span>}
              {t.season && <span style={{ display: "block", marginTop: 2, fontSize: 12.5, color: "var(--ink-mute)" }}>{t.season}</span>}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
