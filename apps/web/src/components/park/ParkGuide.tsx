"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  INTERESTS, busyLevel, busyRanges, parkSuitsInterest, type BusyLevel, type Collection, type InterestId, type ParkVisitation,
} from "@parkquest/types";
import { activeInterests, cachedInterests, loadInterests } from "@/lib/interests.client";
import { cachedCollections, loadCollections } from "@/lib/collections.client";

// The park guide on the web (v2.1 redesign, session 34), the app's guide card
// (apps/mobile/components/ParkGuideCard.tsx): "N% match · Big hikes" when
// your interests fit (signed in, not stamped yet), then "When people visit":
// NPS visitor counts by month, this month outlined; clicking a month, or
// dragging along the bars (a finger or the mouse; Dan, Dec 13), shows its
// visitors. Used by the map's park panel ("Best time") and the park page.

const visitationCache = new Map<string, ParkVisitation>();
const LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BAR_MAX = 52;
const BAR_MIN = 6;
const LEVEL_OPACITY: Record<BusyLevel, number> = { busy: 1, shoulder: 0.5, quiet: 0.2 };

export function ParkGuide({ parkCode, showMatch, tags, compact = false, frame }: {
  parkCode: string;
  /** Signed in and not stamped yet. */
  showMatch: boolean;
  /** The park's NPS activities and topics, for the newer interests. */
  tags?: string[];
  /** The map panel's narrower version. */
  compact?: boolean;
  /** The card or section around the guide. Only drawn when there's something
   *  to show, so a park with no match and no NPS numbers (or NPS down) leaves
   *  no empty box behind. */
  frame?: (guide: ReactNode) => ReactNode;
}) {
  const [visitation, setVisitation] = useState<ParkVisitation | null>(() => visitationCache.get(parkCode) ?? null);
  const [interests, setInterests] = useState<InterestId[]>(() => activeInterests(cachedInterests()));
  const [collections, setCollections] = useState<Collection[] | null>(() => cachedCollections());
  // The month whose visitor count shows. A clicked month stays until it's
  // clicked again or the card is clicked off it; a drag shows each month
  // under the pointer and, on release, goes back to the clicked one or to
  // none (Dan, Dec 18).
  const [picked, setPicked] = useState<number | null>(null);
  const pinned = useRef<number | null>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  // The drag in progress: it scrubs once it has moved sideways, and the
  // click that ends a scrub is ignored so it doesn't toggle the month off.
  const drag = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);

  useEffect(() => {
    let cancelled = false;
    pinned.current = null;
    setPicked(null);
    if (!visitationCache.has(parkCode)) {
      fetch(`/api/parks/${parkCode}/visitation`)
        .then(r => (r.ok ? (r.json() as Promise<ParkVisitation>) : null))
        .then(v => { if (v) visitationCache.set(parkCode, v); if (!cancelled) setVisitation(v); })
        .catch(() => {});
    } else {
      setVisitation(visitationCache.get(parkCode) ?? null);
    }
    if (showMatch) {
      loadCollections().then(c => { if (!cancelled && c) setCollections(c); });
      loadInterests().then(s => { if (!cancelled) setInterests(activeInterests(s)); });
    }
    return () => { cancelled = true; };
  }, [parkCode, showMatch]);

  const tagKey = (tags ?? []).join("|");
  const match = useMemo(() => {
    if (!showMatch || !interests.length || !collections) return null;
    const bySlug = new Map(collections.map(c => [c.slug, new Set(c.park_codes)]));
    const tagSet = new Set((tags ?? []).map(t => t.toLowerCase()));
    const hits = interests.filter(id => parkSuitsInterest(id, parkCode, bySlug, tagSet));
    if (!hits.length) return null;
    return {
      pct: Math.round((hits.length / interests.length) * 100),
      labels: hits.slice(0, 2).map(id => INTERESTS.find(i => i.id === id)?.label ?? id).join(", "),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMatch, interests, collections, parkCode, tagKey]);

  const months = visitation?.months ?? null;
  const now = new Date().getMonth();
  const max = months ? Math.max(...months) : 0;
  const ranges = months ? busyRanges(months) : "";
  const nowLevel = months ? busyLevel(months, now) : null;
  const years = visitation?.years ?? [];
  const yearsLine = years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : years.length ? String(years[0]) : "";

  if (!match && !months) return null;

  const monthAt = (clientX: number) => {
    const r = barsRef.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return Math.min(11, Math.max(0, Math.floor(((clientX - r.left) / r.width) * 12)));
  };
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    skipClick.current = drag.current.moved;
    if (drag.current.moved) setPicked(pinned.current);
    drag.current = null;
  };

  const guide = (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 10 }}
      // A click anywhere else on the card unpins the month.
      onClick={(e) => {
        if (pinned.current == null || barsRef.current?.contains(e.target as Node)) return;
        pinned.current = null;
        setPicked(null);
      }}
    >
      {match && (
        <div style={{ fontSize: 15, color: "var(--ink-soft)" }}>
          <span style={{ fontSize: compact ? 19 : 22, fontWeight: 800, letterSpacing: -0.4, color: "var(--visited)" }}>{match.pct}%</span>
          {"  "}match · {match.labels}
        </div>
      )}
      {months && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: compact ? 15 : 17, fontWeight: 800, color: "var(--ink)" }}>When people visit</span>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--visited)" }}>
              {ranges === "all year" ? "Busy all year" : `Busiest ${ranges}`}
            </span>
          </div>
          <div
            ref={barsRef}
            // pan-y: on a phone, up and down still scroll the page; sideways scrubs.
            style={{ display: "flex", gap: 4, touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              skipClick.current = false;
              drag.current = { id: e.pointerId, x: e.clientX, moved: false };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              if (!d.moved) {
                if (Math.abs(e.clientX - d.x) < 6) return;
                d.moved = true;
                e.currentTarget.setPointerCapture(e.pointerId);
              }
              const i = monthAt(e.clientX);
              if (i != null) setPicked(i);
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {months.map((v, i) => {
              const level = busyLevel(months, i);
              const h = Math.max(BAR_MIN, Math.round((v / max) * BAR_MAX));
              const isNow = i === now;
              const isPicked = i === picked;
              return (
                <button
                  key={i}
                  onClick={() => {
                    if (skipClick.current) { skipClick.current = false; return; }
                    pinned.current = pinned.current === i ? null : i;
                    setPicked(pinned.current);
                  }}
                  aria-label={`${MONTHS[i]}, about ${v.toLocaleString()} visitors`}
                  aria-pressed={isPicked}
                  style={{ flex: 1, background: "none", border: 0, padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, fontFamily: "inherit" }}
                >
                  <span style={{ height: BAR_MAX, width: "100%", display: "flex", alignItems: "flex-end", position: "relative" }}>
                    <span style={{ width: "100%", height: h, borderRadius: 5, background: "var(--visited)", opacity: LEVEL_OPACITY[level] }} />
                    {(isNow || isPicked) && (
                      <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: h, borderRadius: 5, border: `2px solid ${isPicked ? "var(--ink)" : "var(--accent)"}` }} />
                    )}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: isNow || isPicked ? 800 : 600, color: isPicked ? "var(--ink)" : isNow ? "var(--accent)" : "var(--ink-mute)" }}>{LETTERS[i]}</span>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>
            {picked != null ? (
              <><b style={{ color: "var(--ink)" }}>{months[picked].toLocaleString()}</b> visitors in {MONTHS[picked]}, on average</>
            ) : (
              <>It&apos;s {nowLevel} season now.{ranges === "all year" ? "" : ` Busiest ${ranges}.`} Click or drag along the months for their visitors.</>
            )}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-mute)" }}>NPS visitor counts, {yearsLine} average</div>
        </div>
      )}
    </div>
  );
  return frame ? frame(guide) : guide;
}
