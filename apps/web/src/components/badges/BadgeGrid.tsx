"use client";

import { badgeColor, type BadgeDesign } from "@parkquest/types";
import { BadgePatch } from "@/components/badges/BadgePatch";

// The v2.1 redesign's badge grid on the web, the app's
// (apps/mobile/components/BadgeCell.tsx) in six columns: patches with the
// name and the month earned, or "have / goal" when locked; earned first
// (newest first), then the closest to done. No tier names.

export interface WebBadge extends BadgeDesign {
  id: string;
  name: string;
  description?: string | null;
  emoji: string;
  tier: string;
  colors?: { fill: string; light: string } | null;
  earned: boolean;
  earned_at: string | null;
  progress_current: number | null;
  progress_target: number | null;
  what_counts?: string[];
  earned_pct?: number | null;
}

export function badgeProgress(b: WebBadge) {
  if (b.progress_current == null || !b.progress_target) return null;
  return { have: Math.min(b.progress_current, b.progress_target), goal: b.progress_target };
}

export function sortBadges(badges: WebBadge[]) {
  const pct = (b: WebBadge) => { const p = badgeProgress(b); return p ? p.have / p.goal : 0; };
  const earned = badges.filter(b => b.earned).sort((a, b) => (b.earned_at ?? "").localeCompare(a.earned_at ?? ""));
  const locked = badges.filter(b => !b.earned).sort((a, b) => pct(b) - pct(a));
  return [...earned, ...locked];
}

/** The locked badge closest to done, shown in full color as a preview. */
export function NextUp({ badges, onOpen, compact = false }: { badges: WebBadge[]; onOpen: (b: WebBadge) => void; compact?: boolean }) {
  const next = sortBadges(badges).find(b => !b.earned && badgeProgress(b));
  const p = next ? badgeProgress(next) : null;
  if (!next || !p) return null;
  return (
    <button
      onClick={() => onOpen(next)}
      className="pq-lift"
      style={{
        display: "flex", alignItems: "center", gap: 14, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit",
        background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: compact ? 14 : 16,
      }}
    >
      <BadgePatch emoji={next.emoji} tier={next.tier} design={next} size={compact ? 56 : 64} earned />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>Next up</span>
        <span style={{ display: "block", fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>{next.name}</span>
        {next.description && !compact && (
          <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-soft)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{next.description}</span>
        )}
        <span style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
          <span style={{ flex: 1, height: 6, borderRadius: 3, background: "var(--surface-alt)", overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${(p.have / p.goal) * 100}%`, background: badgeColor(next) }} />
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-soft)", whiteSpace: "nowrap" }}>{p.have} of {p.goal}</span>
        </span>
      </span>
    </button>
  );
}

/** Grid columns for badge patches: at most `max` across, each at least 96px. */
export function badgeColumns(max = 6) {
  return `repeat(auto-fill, minmax(max(96px, calc((100% - ${(max - 1) * 10}px) / ${max})), 1fr))`;
}

export function BadgeGrid({ badges, onOpen, columns = 6, caption }: {
  badges: WebBadge[];
  onOpen: (b: WebBadge) => void;
  columns?: number;
  /** Replaces the line under the name (someone else's badges: "You have it too"), in green when `shared`. */
  caption?: (b: WebBadge) => { text: string; shared: boolean } | null;
}) {
  return (
    // Up to `columns` across, but never narrower than a patch and its name
    // (96px), so a phone gets three columns instead of six overlapping ones.
    <div style={{ display: "grid", gridTemplateColumns: badgeColumns(columns), gap: "22px 10px" }}>
      {sortBadges(badges).map(b => {
        const p = badgeProgress(b);
        const custom = caption?.(b);
        const sub = caption ? custom?.text : b.earned
          ? b.earned_at ? new Date(b.earned_at).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "Earned"
          : p ? `${p.have} / ${p.goal}` : null;
        return (
          <button
            key={b.id}
            onClick={() => onOpen(b)}
            className="pq-badge-cell"
            aria-label={b.earned ? `${b.name}, earned` : `${b.name}, ${p ? `${p.have} of ${p.goal}` : "not earned yet"}`}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, background: "none", border: 0, cursor: "pointer", fontFamily: "inherit", padding: 0 }}
          >
            <span style={{ opacity: b.earned ? 1 : 0.85 }}>
              <BadgePatch emoji={b.emoji} tier={b.tier} design={b} size={84} earned={b.earned} />
            </span>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: b.earned ? "var(--ink)" : "var(--ink-soft)", textAlign: "center", lineHeight: 1.25 }}>{b.name}</span>
            {sub && <span style={{ fontSize: 12.5, fontWeight: custom?.shared ? 700 : 400, color: custom?.shared ? "var(--visited)" : "var(--ink-mute)" }}>{sub}</span>}
          </button>
        );
      })}
      <style>{`.pq-badge-cell > span:first-child { transition: transform 160ms } .pq-badge-cell:hover > span:first-child { transform: translateY(-3px) rotate(-3deg) }`}</style>
    </div>
  );
}
