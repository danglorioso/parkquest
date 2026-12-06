"use client";

import { Check, Share2, X } from "lucide-react";
import { badgeColor } from "@parkquest/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { BadgePatch } from "@/components/badges/BadgePatch";
import type { WebBadge } from "@/components/badges/BadgeGrid";

// The v3 redesign's badge lightbox on the web, the app's
// (apps/mobile/components/BadgeLightbox.tsx): a centered card with the patch
// floating in a soft glow of its color, the name and what it's for. Earned:
// the date and Share badge. Locked: "16 of 25" with a bar and "9 more to go".
// Then what counts and how rare it is. No tier names. Someone else's badge
// (owner set): "{name} earned this", then "You have this one too" or
// "You're at 6 of 10".

function rarity(pct: number | null | undefined) {
  if (pct == null || pct === 0) return null; // nothing when no one has it yet
  if (pct < 1) return "Earned by fewer than 1% of members";
  return `Earned by ${Math.round(pct)}% of members`;
}

export interface BadgeOwner {
  /** Their first name. */
  name: string;
  youHaveIt: boolean;
  /** Your progress toward it, when you don't have it. */
  yours?: { have: number; goal: number } | null;
}

export function BadgeLightbox({ badge, owner, onClose, onShare }: {
  badge: WebBadge | null;
  /** Someone else's badge: theirs is earned; the lines below it are about you. */
  owner?: BadgeOwner;
  onClose: () => void;
  onShare?: (b: WebBadge) => void;
}) {
  const goal = badge?.progress_target ?? 0;
  const have = Math.min(badge?.progress_current ?? 0, goal);
  const color = badge ? badgeColor(badge) : "#4E9A6B";
  const counts = badge?.what_counts?.filter(Boolean) ?? [];
  const rare = rarity(badge?.earned_pct);
  const earnedOn = badge?.earned_at
    ? new Date(badge.earned_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <Dialog open={!!badge} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent showCloseButton={false} className="overflow-hidden rounded-[26px] border-[var(--hairline)] bg-[var(--surface)] p-0 sm:max-w-[420px]">
        {badge && (
          <div style={{ position: "relative", padding: "30px 28px 26px", textAlign: "center" }}>
            <style>{`@keyframes pqPatchFloat { 0%,100% { transform: translateY(0) rotate(-2deg) } 50% { transform: translateY(-6px) rotate(2deg) } }
              @media (prefers-reduced-motion: reduce) { .pq-patch-float { animation: none !important } }`}</style>
            <div aria-hidden style={{ position: "absolute", left: "50%", top: -40, width: 420, height: 360, transform: "translateX(-50%)", background: `radial-gradient(closest-side, ${color}59, transparent)`, pointerEvents: "none" }} />
            <button onClick={onClose} aria-label="Close" style={{
              position: "absolute", top: 14, right: 14, width: 34, height: 34, borderRadius: 17, cursor: "pointer",
              border: "0.5px solid var(--hairline)", background: "var(--bg)", color: "var(--ink-soft)", display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <X size={16} strokeWidth={2.2} />
            </button>
            <div className="pq-patch-float" style={{ display: "inline-block", animation: "pqPatchFloat 4s ease-in-out infinite", position: "relative" }}>
              <BadgePatch emoji={badge.emoji} tier={badge.tier} design={badge} size={176} earned={badge.earned} />
            </div>
            <DialogTitle style={{ position: "relative", fontSize: 26, fontWeight: 800, letterSpacing: -0.6, color: "var(--ink)", margin: "14px 0 4px" }}>{badge.name}</DialogTitle>
            <DialogDescription style={{ position: "relative", fontSize: 15.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: 0 }}>
              {badge.description}
            </DialogDescription>
            {owner ? (
              <div style={{ position: "relative", marginTop: 12 }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 14.5, fontWeight: 700, color: "var(--visited)" }}>
                  <Check size={15} strokeWidth={2.6} /> {owner.name} earned this
                </div>
                {owner.youHaveIt ? (
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", marginTop: 4 }}>You have this one too</div>
                ) : owner.yours && owner.yours.goal > 0 ? (
                  <div style={{ fontSize: 14, color: "var(--ink-soft)", marginTop: 4 }}>
                    You&apos;re at {Math.min(owner.yours.have, owner.yours.goal)} of {owner.yours.goal}
                  </div>
                ) : null}
              </div>
            ) : badge.earned && (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 12, fontSize: 14.5, fontWeight: 700, color: "var(--visited)" }}>
                <Check size={15} strokeWidth={2.6} /> {earnedOn ? `Earned ${earnedOn}` : "Earned"}
              </div>
            )}
            {!owner && !badge.earned && goal > 0 && (
              <div style={{ marginTop: 16, textAlign: "left" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 6 }}>
                  <b style={{ color: "var(--ink)" }}>{have} of {goal}</b>
                  <span style={{ color: "var(--ink-mute)" }}>{goal - have} more to go</span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: "var(--surface-alt)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${(have / goal) * 100}%`, background: color, borderRadius: 4 }} />
                </div>
              </div>
            )}
            {(counts.length > 0 || rare) && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: "0.5px solid var(--hairline)", textAlign: "left" }}>
                {counts.length > 0 && (
                  <p style={{ fontSize: 14, lineHeight: 1.5, color: "var(--ink-soft)", margin: 0 }}>
                    <b style={{ color: "var(--ink)" }}>What counts. </b>{counts.join(" ")}
                  </p>
                )}
                {rare && <p style={{ fontSize: 13.5, color: "var(--ink-mute)", margin: counts.length ? "6px 0 0" : 0 }}>{rare}</p>}
              </div>
            )}
            {!owner && badge.earned && onShare && (
              <button
                onClick={() => onShare(badge)}
                style={{
                  marginTop: 18, height: 44, padding: "0 20px", borderRadius: 22, cursor: "pointer", fontFamily: "inherit",
                  border: "0.5px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)",
                  display: "inline-flex", alignItems: "center", gap: 7, fontSize: 15, fontWeight: 700,
                }}
              >
                <Share2 size={16} strokeWidth={2.1} /> Share badge
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
