"use client";

import { useUser } from "@clerk/nextjs";
import { openAuth } from "@/lib/authModal.client";
import { isBlurredPhoto } from "@/lib/blurredPhoto";
import { useRef, useState, useCallback, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Heart, MessageCircle, Share,
  MoreHorizontal, MapPin, ChevronLeft, ChevronRight,
  Send, X, Maximize2,
  Globe, Users, Lock, Bookmark, Plus, Check, Star,
  Pencil, CalendarPlus, MessageSquareText, Trash2, UserPlus, UserCheck, UserX, Flag,
  Sun, CloudSun, Cloud, CloudRain, CloudLightning, Snowflake, CloudFog, Wind,
} from "lucide-react";
import Link from "next/link";
import { parkColor, parkGradient } from "@/lib/parkGradient";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { useToast } from "@/components/ToastProvider";
import { AdminStar } from "@/components/AdminStar";
import { postUrl, routeDrawing, routeStats, type BadgeDesign } from "@parkquest/types";
import { BadgePatch } from "@/components/badges/BadgePatch";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuRadioGroup, DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { fullStateName } from "@/lib/stateNames";
import { openLogVisit } from "@/lib/logVisit.client";
import { useDistanceUnit } from "@/lib/distance.client";

// Deterministic 0-4 index into the stamp ink palette, hashed from park_code —
// mirrors parkGradient's hash so a given park's stamp color stays stable
// without needing a list-position colorIdx (there's no list here, just one post).
export function parkStampColorIdx(code: string): number {
  return code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface QuotedPost {
  id: number;
  caption: string | null;
  photos: string[] | null;
  park_code: string | null;
  park_name: string | null;
  badge_id: string | null;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
}

export interface FeedPost {
  id: number;
  link_id?: string | null;
  caption: string | null;
  photos: string[] | null;
  park_code: string | null;
  badge_id: string | null;
  quoted_post_id: number | null;
  quoted_post: QuotedPost | null;
  visit_id: number | null;
  created_at: string;
  clerk_user_id: string;
  park_name: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  author_is_admin?: boolean | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  is_friend_post: boolean;
  // Effective visibility — visit posts inherit the visit's setting.
  // null = API didn't return the field (stale deployment); hide the icon.
  visibility?: string | null;
  park_image_url?: string | null;
  park_states?: string | null;
  is_national_park?: boolean | null;
  // Viewer's own relationship to this post's park — not the author's.
  viewer_visited?: boolean | null;
  viewer_bucket_listed?: boolean | null;
  // visit metadata (only present on visit posts)
  visit_date: string | null;
  /** 'year' for a past trip logged with just a year ("2019"); see visitDateLabel. */
  visit_date_precision?: "day" | "month" | "year";
  visit_rating: number | null;
  visit_activities: string[] | null;
  visit_weather: string[] | null;
  visit_crowd: number | null;
  visit_difficulty: number | null;
  visit_companion_count: number | null;
  visit_companion_names: Array<{ username: string; display_name: string | null; avatar_url: string | null }> | null;
  visit_highlight: string | null;
  visit_title: string | null;
  visit_ordinal?: number | null;
  // Only present on the single-post detail fetch (/api/posts/[id]), not feed lists
  visit_notes?: string | null;
  visit_would_return?: string | null;
  // An attached GPX hike, if any (see RouteSlide)
  visit_distance_meters?: number | null;
  visit_duration_seconds?: number | null;
  visit_elevation_gain_meters?: number | null;
  visit_route_polyline?: string | null;
  visit_external_source?: string | null;
}

// ── Badge lookup ──────────────────────────────────────────────────────────────

interface BadgeDisplay extends BadgeDesign {
  id: string;
  name: string;
  description: string;
  emoji: string;
  tier: string;
  colors?: { fill: string; light: string } | null;
}

export const BADGE_MAP = new Map<string, BadgeDisplay>();

// Badge display info lives entirely in the DB; fetch it before first render.
let badgeDefsPromise: Promise<void> | null = null;
function ensureBadgeDefs(): Promise<void> {
  badgeDefsPromise ??= fetch('/api/badges/defs')
    .then(r => r.json())
    .then((d: { badges?: BadgeDisplay[] }) => {
      for (const b of d.badges ?? []) BADGE_MAP.set(b.id, b);
    })
    .catch(() => { badgeDefsPromise = null; }); // allow a retry on next call
  return badgeDefsPromise;
}

export const BADGE_TIER_COLORS: Record<string, { fill: string; light: string }> = {
  bronze:    { fill: "#B27339", light: "#D4A070" },
  silver:    { fill: "#A8A39B", light: "#C5C0B8" },
  gold:      { fill: "#D4A93F", light: "#EBC96A" },
  platinum:  { fill: "#6E97A3", light: "#95B8C2" },
  legendary: { fill: "#8B5DBF", light: "#B08ADE" },
};

// ── Deterministic park gradient ───────────────────────────────────────────────

export { parkGradient };

// ── Relative time ─────────────────────────────────────────────────────────────

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A visit's date at its precision: "Jun 27, 2026", "June 2026" or "2026" (v2.1 redesign). */
export function visitDateLabel(iso: string, precision: "day" | "month" | "year" = "day", long = false): string {
  const d = new Date(iso);
  if (precision === "year") return String(d.getUTCFullYear());
  if (precision === "month") return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return d.toLocaleDateString("en-US", { month: long ? "long" : "short", day: "numeric", year: "numeric" });
}

// A past trip posted later says when it was (the feed sorts by when it was
// posted), as in the app's PostCard: "Visited 2019" after the time.
const THROWBACK_MS = 30 * 86400000;
export function tripLine(post: { created_at: string; visit_date: string | null; visit_date_precision?: "day" | "month" | "year" }): string | null {
  if (!post.visit_date) return null;
  if (new Date(post.created_at).getTime() - new Date(post.visit_date).getTime() <= THROWBACK_MS) return null;
  return `Visited ${visitDateLabel(post.visit_date, post.visit_date_precision ?? "day")}`;
}

export function relTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ── Avatar ────────────────────────────────────────────────────────────────────

export function Avatar({ url, name, size = 40 }: { url?: string | null; name?: string | null; size?: number }) {
  const initials = (name ?? "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div
      style={{
        width: size, height: size, borderRadius: "50%", overflow: "hidden",
        flexShrink: 0, background: "var(--surface-alt)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: size * 0.32, fontWeight: 700, color: "var(--ink-mute)",
        fontFamily: "var(--font-mono)",
      }}
    >
      {url ? (
        <img src={url} alt={name ?? ""} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        initials
      )}
    </div>
  );
}

// ── ReportDialog ──────────────────────────────────────────────────────────────

export type ReportTargetType = "post" | "comment" | "user";
type ReportReason = "spam" | "harassment" | "inappropriate" | "impersonation" | "misleading" | "other";

const REPORT_REASONS: Record<ReportTargetType, { key: ReportReason; label: string }[]> = {
  user: [
    { key: "harassment", label: "Harassment or bullying" },
    { key: "impersonation", label: "Impersonation" },
    { key: "misleading", label: "Misleading or fake account" },
    { key: "spam", label: "Spam" },
    { key: "inappropriate", label: "Inappropriate content" },
    { key: "other", label: "Other" },
  ],
  post: [
    { key: "spam", label: "Spam" },
    { key: "harassment", label: "Harassment or bullying" },
    { key: "inappropriate", label: "Inappropriate content" },
    { key: "other", label: "Other" },
  ],
  comment: [
    { key: "spam", label: "Spam" },
    { key: "harassment", label: "Harassment or bullying" },
    { key: "inappropriate", label: "Inappropriate content" },
    { key: "other", label: "Other" },
  ],
};

export function ReportDialog({
  targetType, targetId, onClose, onSubmitted,
}: {
  targetType: ReportTargetType;
  targetId: number | string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const reasons = REPORT_REASONS[targetType];
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    if (!reason || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, reason, details: details.trim() || undefined }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onSubmitted();
      onClose();
    } catch {
      setSubmitting(false);
    }
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 9500,
        background: "rgba(0,0,0,0.45)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 400,
          background: "var(--surface)", border: "0.5px solid var(--hairline)",
          borderRadius: 16, padding: "20px 20px 18px",
          boxShadow: "0 24px 64px rgba(0,0,0,0.22)",
        }}
      >
        <div style={{
          fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 700,
          letterSpacing: "1.2px", color: "var(--ink-mute)", marginBottom: 12,
        }}>
          {targetType === "comment" ? "REPORT COMMENT" : targetType === "user" ? "REPORT USER" : "REPORT POST"}
        </div>

        {reasons.map(r => (
          <button
            key={r.key}
            onClick={() => setReason(r.key)}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              width: "100%", padding: "10px 2px",
              background: "transparent", border: "none",
              borderBottom: "0.5px solid var(--hairline-soft)",
              cursor: "pointer", fontSize: 14, color: "var(--ink)", textAlign: "left",
            }}
          >
            {r.label}
            <span style={{
              width: 18, height: 18, borderRadius: "50%", flexShrink: 0,
              border: `1.5px solid ${reason === r.key ? "var(--primary)" : "var(--ink-mute)"}`,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              {reason === r.key && (
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--primary)" }} />
              )}
            </span>
          </button>
        ))}

        <textarea
          value={details}
          onChange={e => setDetails(e.target.value.slice(0, 500))}
          placeholder="Additional details (optional)"
          style={{
            width: "100%", minHeight: 64, marginTop: 12, padding: "8px 10px",
            borderRadius: 10, border: "0.5px solid var(--hairline)",
            fontSize: 13.5, color: "var(--ink)", background: "var(--surface-alt)",
            resize: "vertical", fontFamily: "inherit", boxSizing: "border-box",
          }}
        />

        <button
          onClick={submit}
          disabled={!reason || submitting}
          style={{
            width: "100%", marginTop: 12, padding: "11px 0",
            borderRadius: 10, border: "none",
            background: reason ? "var(--primary)" : "var(--hairline)",
            color: reason ? "#FFFBF1" : "var(--ink-mute)",
            fontSize: 14, fontWeight: 700,
            cursor: reason && !submitting ? "pointer" : "default",
          }}
        >
          {submitting ? "Submitting…" : "Submit report"}
        </button>
      </div>
    </div>,
    document.body
  );
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

function Lightbox({ photos, startIdx, onClose }: {
  photos: string[];
  startIdx: number;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(startIdx);
  const n = photos.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setIdx(i => (i + 1) % n);
      if (e.key === "ArrowLeft")  setIdx(i => (i - 1 + n) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 9000,
        background: "rgba(0,0,0,0.92)",
        display: "flex", alignItems: "center", justifyContent: "center",
        cursor: "zoom-out",
      }}
    >
      {/* Close */}
      <button
        onClick={onClose}
        style={{
          position: "absolute", top: 18, right: 18,
          width: 40, height: 40, borderRadius: "50%",
          background: "rgba(255,255,255,0.12)", border: "none",
          cursor: "pointer", color: "#fff",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 1,
        }}
      >
        <X size={20} strokeWidth={2} />
      </button>

      {/* Counter */}
      {n > 1 && (
        <div style={{
          position: "absolute", top: 22, left: "50%", transform: "translateX(-50%)",
          fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 600,
          color: "rgba(255,255,255,0.6)", letterSpacing: "0.5px",
        }}>
          {idx + 1} / {n}
        </div>
      )}

      {/* Image */}
      <img
        src={photos[idx]}
        alt=""
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: "90vw", maxHeight: "90vh",
          objectFit: "contain", borderRadius: 8,
          cursor: "default",
          userSelect: "none",
        }}
      />

      {/* Prev */}
      {n > 1 && (
        <button
          onClick={e => { e.stopPropagation(); setIdx((idx - 1 + n) % n); }}
          style={{
            position: "absolute", left: 18, top: "50%", transform: "translateY(-50%)",
            width: 48, height: 48, borderRadius: "50%",
            background: "rgba(255,255,255,0.12)", border: "none",
            cursor: "pointer", color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <ChevronLeft size={24} strokeWidth={2} />
        </button>
      )}

      {/* Next */}
      {n > 1 && (
        <button
          onClick={e => { e.stopPropagation(); setIdx((idx + 1) % n); }}
          style={{
            position: "absolute", right: 18, top: "50%", transform: "translateY(-50%)",
            width: 48, height: 48, borderRadius: "50%",
            background: "rgba(255,255,255,0.12)", border: "none",
            cursor: "pointer", color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <ChevronRight size={24} strokeWidth={2} />
        </button>
      )}

      {/* Dot strip */}
      {n > 1 && (
        <div style={{
          position: "absolute", bottom: 22, left: "50%", transform: "translateX(-50%)",
          display: "flex", gap: 6,
        }}>
          {photos.map((_, k) => (
            <button
              key={k}
              onClick={e => { e.stopPropagation(); setIdx(k); }}
              style={{
                width: k === idx ? 22 : 7, height: 7, borderRadius: 4,
                background: k === idx ? "#fff" : "rgba(255,255,255,0.35)",
                border: "none", cursor: "pointer", padding: 0,
                transition: "width 200ms ease, background 200ms ease",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── PhotoCarousel ─────────────────────────────────────────────────────────────

function PhotoCarousel({ photos, parkCode, height = 480, route }: {
  photos: string[]; parkCode: string | null; height?: number;
  /** A GPX hike's route, shown as the last slide (see RouteSlide). */
  route?: ReactNode;
}) {
  const [idx, setIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const n = photos.length + (route ? 1 : 0);
  const onRoute = !!route && idx === photos.length;
  // Signed out, the photo is a blurred copy: clicking it offers an account.
  const blurred = isBlurredPhoto(photos[0]);

  return (
    <>
      {lightboxIdx !== null && (
        <Lightbox
          photos={photos.filter(Boolean)}
          startIdx={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
        />
      )}

      <div className="pq-photo-frame" style={{ position: "relative", height, overflow: "hidden", userSelect: "none" }}>
        {photos.map((src, k) => (
          <div
            key={k}
            style={{
              position: "absolute", inset: 0,
              opacity: k === idx ? 1 : 0,
              transition: "opacity 280ms ease",
            }}
          >
            {src ? (
              <div style={{ width: "100%", height: "100%", cursor: "pointer" }}
                onClick={() => blurred ? openAuth("signup") : setLightboxIdx(idx)}
              >
                <img src={src} alt={blurred ? "Blurred photo. Sign up to see it." : ""} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            ) : (
              <div style={{ width: "100%", height: "100%", background: parkGradient(parkCode ?? "xx") }} />
            )}
          </div>
        ))}
        {route && (
          <div style={{ position: "absolute", inset: 0, opacity: onRoute ? 1 : 0, transition: "opacity 280ms ease" }}>
            {route}
          </div>
        )}

        {/* Top-right: counter + expand button */}
        <div style={{ position: "absolute", top: 10, right: 10, display: "flex", alignItems: "center", gap: 6 }}>
          {n > 1 && (
            <div style={{
              background: "rgba(20,17,12,0.6)", backdropFilter: "blur(8px)",
              color: "#FFFBF1", padding: "5px 10px", borderRadius: 100,
              fontFamily: "var(--font-mono)", fontSize: 11, fontWeight: 500,
              pointerEvents: "none",
            }}>
              {idx + 1} / {n}
            </div>
          )}
          {!onRoute && !blurred && <button
            className="pq-expand-btn"
            onClick={e => { e.stopPropagation(); setLightboxIdx(idx); }}
            style={{
              background: "rgba(20,17,12,0.6)", backdropFilter: "blur(8px)",
              color: "#FFFBF1", border: "none", cursor: "pointer",
              borderRadius: "50%", width: 34, height: 34,
              display: "flex", alignItems: "center", justifyContent: "center",
              opacity: 0, transition: "opacity 160ms ease",
            }}
          >
            <Maximize2 size={15} strokeWidth={2} />
          </button>}
        </div>

        {idx > 0 && (
          <button
            onClick={e => { e.stopPropagation(); setIdx(idx - 1); }}
            style={{
              position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)",
              width: 38, height: 38, borderRadius: "50%",
              background: "none",
              border: "none", cursor: "pointer", color: "#FFFBF1",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <ChevronLeft size={18} strokeWidth={2.4} />
          </button>
        )}
        {idx < n - 1 && (
          <button
            onClick={e => { e.stopPropagation(); setIdx(idx + 1); }}
            style={{
              position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
              width: 38, height: 38, borderRadius: "50%",
              background: "none",
              border: "none", cursor: "pointer", color: "#FFFBF1",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <ChevronRight size={18} strokeWidth={2.4} />
          </button>
        )}

        {n > 1 && (
          <div style={{
            position: "absolute", bottom: 14, left: 0, right: 0,
            display: "flex", justifyContent: "center", gap: 5, pointerEvents: "none",
          }}>
            {Array.from({ length: n }, (_, k) => (
              <div
                key={k}
                style={{
                  width: k === idx ? 22 : 6, height: 6, borderRadius: 4,
                  background: k === idx ? "#FFFBF1" : "rgba(255,251,241,0.50)",
                  transition: "width 200ms ease",
                }}
              />
            ))}
          </div>
        )}
      </div>

      <style>{`
        .pq-photo-frame:hover .pq-expand-btn { opacity: 1 !important; }
      `}</style>
    </>
  );
}

// ── RouteSlide ────────────────────────────────────────────────────────────────
// A GPX hike as a slide after the photos, or on its own: the route's shape on
// the park's color, with its distance, time, and elevation gain under it, as
// in the app (packages/types/src/route.ts; Dan, Dec 18).

const ROUTE_INK = "#FFFBF1";

function RouteSlide({ post, height }: { post: FeedPost; height: number }) {
  // Drawn at the slide's real width, so the route fills it on any card.
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const short = height < 300; // the compact cards
  const viewH = Math.max(60, height - (short ? 80 : 96));
  const drawing = width ? routeDrawing(post.visit_route_polyline, width, viewH, short ? 20 : 32) : null;
  const unit = useDistanceUnit();
  const stats = routeStats({
    distanceMeters: post.visit_distance_meters,
    durationSeconds: post.visit_duration_seconds,
    elevationGainMeters: post.visit_elevation_gain_meters,
  }, unit);
  const bg = parkColor(post.park_code ?? "xx");
  return (
    <div ref={ref} role="img" aria-label={`Route. ${stats.map(st => `${st.label} ${st.value}`).join(", ")}`}
      style={{ position: "absolute", inset: 0, background: bg }}>
      {drawing && (
        <svg width={width} height={viewH} viewBox={`0 0 ${width} ${viewH}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <path d={drawing.d} stroke={ROUTE_INK} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Start filled, finish a ring. */}
          <circle cx={drawing.end.x} cy={drawing.end.y} r={6} fill={bg} stroke={ROUTE_INK} strokeWidth={3} />
          <circle cx={drawing.start.x} cy={drawing.start.y} r={6} fill={ROUTE_INK} />
        </svg>
      )}
      {/* Clear of the carousel's dots, 14px from the bottom. */}
      <div style={{ position: "absolute", left: 22, right: 22, bottom: short ? 30 : 36, display: "flex", gap: short ? 22 : 28 }}>
        {stats.map(st => (
          <div key={st.label}>
            <div style={{ color: ROUTE_INK, fontSize: 20, fontWeight: 700, lineHeight: "24px" }}>{st.value}</div>
            <div style={{ color: "rgba(255,251,241,0.72)", fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>{st.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── BadgePostBody ─────────────────────────────────────────────────────────────
// The same embroidered patch the passport and badge pages draw, at post size,
// in a plain row: the name, then what it's for. No tier name (v2.1 redesign).

function BadgePostBody({ badgeId }: { badgeId: string }) {
  const [badge, setBadge] = useState(() => BADGE_MAP.get(badgeId));
  const [ready, setReady] = useState(() => BADGE_MAP.has(badgeId));

  // Static defs never carry admin edits (custom colors, renames), so always
  // refresh from the server defs and re-read.
  useEffect(() => {
    let active = true;
    ensureBadgeDefs().then(() => { if (active) { setBadge(BADGE_MAP.get(badgeId)); setReady(true); } });
    return () => { active = false; };
  }, [badgeId]);

  const row: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 14, padding: 14, borderRadius: 14,
    background: "var(--surface-alt)", border: "0.5px solid var(--hairline)",
  };
  return (
    <div style={{ padding: "0 16px 14px" }}>
      {!ready ? (
        <div style={row}>
          <div style={{ width: 56, height: 56, borderRadius: 28, background: "var(--hairline)" }} />
          <div style={{ flex: 1 }}>
            <div style={{ width: "55%", height: 15, borderRadius: 5, background: "var(--hairline)", marginBottom: 8 }} />
            <div style={{ width: 96, height: 11, borderRadius: 4, background: "var(--hairline)" }} />
          </div>
        </div>
      ) : (
        <div style={row}>
          <BadgePatch emoji={badge?.emoji ?? "🏅"} tier={badge?.tier ?? "bronze"} design={badge} size={56} earned />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16, lineHeight: "21px", letterSpacing: -0.2, color: "var(--ink)" }}>{badge?.name ?? badgeId}</div>
            {badge?.description && <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--ink-mute)", marginTop: 3 }}>{badge.description}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ── LikesTooltip ──────────────────────────────────────────────────────────────

interface Liker { user_id: string; display_name: string | null; username: string | null; }

function LikesTooltip({ postId, likeCount, onLike, children }: {
  postId: number; likeCount: number; onLike: () => void; children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const [likers, setLikers] = useState<Liker[]>([]);
  const [fetched, setFetched] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => {
    timerRef.current = setTimeout(() => {
      if (wrapRef.current) {
        const r = wrapRef.current.getBoundingClientRect();
        setPos({ x: r.left + r.width / 2, y: r.top });
      }
      setVisible(true);
      if (!fetched && likeCount > 0) {
        fetch(`/api/likes?postId=${postId}`)
          .then(r => r.ok ? r.json() : [])
          .then((rows: Liker[]) => { setLikers(rows); setFetched(true); })
          .catch(() => {});
      }
    }, 250);
  };

  const hide = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setVisible(false);
  };

  const label = (() => {
    if (likeCount === 0) return null;
    const names = likers.map(l => l.display_name ?? l.username ?? "Someone");
    if (names.length === 0) return `${likeCount} like${likeCount !== 1 ? "s" : ""}`;
    if (names.length <= 3) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} and ${likeCount - 2} others`;
  })();

  return (
    <div ref={wrapRef} style={{ display: "inline-flex" }} onMouseEnter={show} onMouseLeave={hide}>
      <div onClick={onLike}>{children}</div>
      {visible && label && (
        <div style={{
          position: "fixed", left: pos.x, top: pos.y - 8,
          transform: "translate(-50%, -100%)",
          background: "var(--ink)", color: "var(--bg)",
          padding: "5px 10px", borderRadius: 7,
          fontSize: 11.5, fontWeight: 600, fontFamily: "var(--font-sans)",
          whiteSpace: "nowrap", pointerEvents: "none", zIndex: 9999, letterSpacing: 0.1,
        }}>
          {label}
          <div style={{
            position: "absolute", top: "100%", left: "50%", transform: "translateX(-50%)",
            width: 0, height: 0,
            borderLeft: "5px solid transparent", borderRight: "5px solid transparent",
            borderTop: "5px solid var(--ink)",
          }} />
        </div>
      )}
    </div>
  );
}

// ── CommentsPanel ─────────────────────────────────────────────────────────────

interface CommentRow {
  id: number; content: string; created_at: string;
  user_id: string; username: string | null; display_name: string | null; avatar_url: string | null;
  is_admin?: boolean | null;
}

const COMMENT_LIMIT = 500;
const COMMENT_PREVIEW_CHARS = 200;

function CommentsPanel({ postId, initialRows, onCountChange }: {
  postId: number;
  // Preloaded by the card for the inline preview — skip the refetch when present.
  initialRows?: CommentRow[] | null;
  onCountChange: (delta: number) => void;
}) {
  const { user } = useUser();
  const { toast } = useToast();
  const [rows, setRows] = useState<CommentRow[]>(initialRows ?? []);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeCommentMenu, setActiveCommentMenu] = useState<number | null>(null);
  const [reportingCommentId, setReportingCommentId] = useState<number | null>(null);
  const [editingComment, setEditingComment] = useState<{ id: number; text: string } | null>(null);
  const [expandedComments, setExpandedComments] = useState<Set<number>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initialRows) {
      fetch(`/api/comments?postId=${postId}`)
        .then(r => r.ok ? r.json() : [])
        .then(setRows)
        .catch(() => {});
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  // initialRows only matters on mount (whether we already have the full list)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  useEffect(() => {
    if (activeCommentMenu === null) return;
    const close = () => setActiveCommentMenu(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [activeCommentMenu]);

  const submit = useCallback(async () => {
    const text = draft.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setDraft("");
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, content: text }),
      });
      if (res.ok) {
        const newComment = await res.json();
        setRows(prev => [...prev, {
          ...newComment,
          username: user?.username ?? null,
          display_name: user?.fullName ?? null,
          avatar_url: user?.imageUrl ?? null,
        }]);
        onCountChange(1);
      }
    } catch {
      setDraft(text);
    } finally {
      setSubmitting(false);
    }
  }, [draft, submitting, postId, user, onCountChange]);

  const deleteComment = useCallback(async (commentId: number) => {
    setActiveCommentMenu(null);
    setRows(prev => prev.filter(c => c.id !== commentId));
    onCountChange(-1);
    try {
      const res = await fetch(`/api/comments/${commentId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
    } catch {
      fetch(`/api/comments?postId=${postId}`).then(r => r.ok ? r.json() : []).then(setRows).catch(() => {});
    }
  }, [postId, onCountChange]);

  const editComment = useCallback(async (commentId: number, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setEditingComment(null);
    setRows(prev => prev.map(c => c.id === commentId ? { ...c, content: trimmed } : c));
    try {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: trimmed }),
      });
      if (!res.ok) throw new Error();
    } catch {
      fetch(`/api/comments?postId=${postId}`).then(r => r.ok ? r.json() : []).then(setRows).catch(() => {});
    }
  }, [postId]);

  const myName = user?.fullName ?? user?.username ?? "You";
  const myInitials = myName.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div style={{ borderTop: "0.5px solid var(--hairline-soft)" }}>
      {rows.length > 0 && (
        <div style={{ padding: "10px 16px 4px", display: "flex", flexDirection: "column", gap: 12 }}>
          {rows.map(c => {
            const cname = c.display_name ?? c.username ?? "Explorer";
            const initials = cname.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
            const isOwn = user?.id === c.user_id;
            const isExpanded = expandedComments.has(c.id);
            const isEditing = editingComment?.id === c.id;
            const menuOpen = activeCommentMenu === c.id;
            const avatarEl = (
              <div style={{
                width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                overflow: "hidden", background: "var(--surface-alt)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 9, fontWeight: 700, color: "var(--ink-mute)", fontFamily: "var(--font-mono)",
              }}>
                {c.avatar_url
                  ? <img src={c.avatar_url} alt={cname} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : initials}
              </div>
            );
            const nameEl = (
              <span style={{ fontWeight: 700, fontSize: 12, color: "var(--ink)", marginRight: 6 }}>
                {cname}
                {c.is_admin && <span style={{ marginLeft: 4, display: "inline-flex", verticalAlign: "text-bottom" }}><AdminStar size={12} /></span>}
              </span>
            );
            return (
              <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", gap: 9, alignItems: "center" }}>
                  {c.username
                    ? <Link href={`/u/${c.username}`} style={{ textDecoration: "none", flexShrink: 0 }}>{avatarEl}</Link>
                    : avatarEl}
                  <div style={{
                    flex: 1, minWidth: 0,
                    background: "var(--surface-alt)", borderRadius: "4px 12px 12px 12px",
                    padding: "7px 11px", border: "0.5px solid var(--hairline)",
                  }}>
                    {isEditing ? (
                      <div>
                        <textarea
                          autoFocus
                          value={editingComment.text}
                          onChange={e => setEditingComment({ id: c.id, text: e.target.value.slice(0, COMMENT_LIMIT) })}
                          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); editComment(c.id, editingComment.text); } }}
                          style={{
                            width: "100%", minHeight: 40, background: "transparent",
                            border: "none", outline: "none", resize: "vertical",
                            fontSize: 12.5, color: "var(--ink)", fontFamily: "inherit",
                            lineHeight: 1.45, boxSizing: "border-box", padding: 0,
                          }}
                        />
                        <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                          <button
                            onClick={() => editComment(c.id, editingComment.text)}
                            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12, fontWeight: 700, color: "var(--primary)" }}
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingComment(null)}
                            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12, color: "var(--ink-mute)" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {c.username
                          ? <Link href={`/u/${c.username}`} className="hover:underline" style={{ textDecoration: "none" }}>{nameEl}</Link>
                          : nameEl}
                        <span style={{ fontSize: 12.5, color: "var(--ink)", lineHeight: 1.45 }}>
                          {isExpanded || c.content.length <= COMMENT_PREVIEW_CHARS
                            ? c.content
                            : c.content.slice(0, COMMENT_PREVIEW_CHARS)}
                          {!isExpanded && c.content.length > COMMENT_PREVIEW_CHARS && (
                            <button
                              onClick={() => setExpandedComments(prev => { const next = new Set(prev); next.add(c.id); return next; })}
                              style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12.5, color: "var(--ink-mute)" }}
                            >
                              … more
                            </button>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    <button
                      onClick={e => { e.stopPropagation(); setActiveCommentMenu(menuOpen ? null : c.id); }}
                      onMouseDown={e => e.stopPropagation()}
                      style={{
                        background: "transparent", border: "none", cursor: "pointer",
                        color: "var(--ink-mute)", padding: 4, borderRadius: 6, display: "flex",
                      }}
                    >
                      <MoreHorizontal size={13} strokeWidth={1.8} />
                    </button>
                    {menuOpen && (
                      <div
                        onMouseDown={e => e.stopPropagation()}
                        style={{
                          position: "absolute", top: "calc(100% + 2px)", right: 0, zIndex: 100,
                          background: "var(--surface)", border: "0.5px solid var(--hairline)",
                          borderRadius: 10, boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                          minWidth: 110, overflow: "hidden",
                        }}
                      >
                        {isOwn ? (
                          <>
                            <button
                              onClick={() => { setActiveCommentMenu(null); setEditingComment({ id: c.id, text: c.content }); }}
                              style={{
                                display: "block", width: "100%", padding: "9px 14px",
                                background: "transparent", border: "none", cursor: "pointer",
                                fontSize: 13, color: "var(--ink)", textAlign: "left",
                              }}
                            >
                              Edit
                            </button>
                            <div style={{ height: "0.5px", background: "var(--hairline)" }} />
                            <button
                              onClick={() => deleteComment(c.id)}
                              style={{
                                display: "block", width: "100%", padding: "9px 14px",
                                background: "transparent", border: "none", cursor: "pointer",
                                fontSize: 13, color: "var(--liked)", textAlign: "left",
                              }}
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => { setActiveCommentMenu(null); setReportingCommentId(c.id); }}
                            style={{
                              display: "block", width: "100%", padding: "9px 14px",
                              background: "transparent", border: "none", cursor: "pointer",
                              fontSize: 13, color: "var(--liked)", textAlign: "left",
                            }}
                          >
                            Report
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{
                  paddingLeft: 37, fontFamily: "var(--font-mono)",
                  fontSize: 9.5, color: "var(--ink-mute)", letterSpacing: "0.3px",
                }}>
                  {relTime(c.created_at)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reportingCommentId != null && (
        <ReportDialog
          targetType="comment"
          targetId={reportingCommentId}
          onClose={() => setReportingCommentId(null)}
          onSubmitted={() => toast("Report submitted — we'll review this.")}
        />
      )}

      <div style={{ display: "flex", gap: 9, alignItems: "center", padding: "10px 16px 14px" }}>
        <div style={{
          width: 34, height: 34, borderRadius: "50%", flexShrink: 0, overflow: "hidden",
          background: "var(--surface-alt)", display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: 9, fontWeight: 700, color: "var(--ink-mute)",
          fontFamily: "var(--font-mono)",
        }}>
          {user?.imageUrl
            ? <img src={user.imageUrl} alt={myName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            : myInitials}
        </div>
        <div style={{
          flex: 1, display: "flex", alignItems: "center", height: 34,
          background: "var(--surface-alt)",
          borderRadius: 17, paddingLeft: 14, paddingRight: 4, gap: 6,
        }}>
          <input
            ref={inputRef}
            value={draft}
            onChange={e => setDraft(e.target.value.slice(0, COMMENT_LIMIT))}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder="Add a comment…"
            style={{
              flex: 1, background: "transparent", border: "none", outline: "none",
              fontSize: 13, color: "var(--ink)", fontFamily: "var(--font-sans)", padding: "7px 0",
            }}
          />
          {draft.length >= COMMENT_LIMIT - 50 && (
            <span style={{
              fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-mute)",
              flexShrink: 0,
            }}>
              {COMMENT_LIMIT - draft.length}
            </span>
          )}
          <button
            onClick={submit}
            disabled={!draft.trim() || submitting}
            className="hover:opacity-75 transition-opacity"
            style={{
              background: draft.trim() ? "var(--primary)" : "transparent",
              border: "none", borderRadius: 16,
              width: 28, height: 28, flexShrink: 0,
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: draft.trim() ? "pointer" : "default",
              color: draft.trim() ? "#FFFBF1" : "var(--ink-mute)",
              transition: "background 140ms ease",
            }}
          >
            <Send size={13} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Visit stats and facts (v2.1 redesign, the app's components/VisitStats) ──────
// The Strava-style strip under the picture (Visited · Rating, each value over
// its sentence-case label), then the story, the details line ("With Sam ·
// Would go back") and notes, the weather and activity chips, and the crowd
// and trail meters (v2.1.1 §2.1.1.1). Only what was logged shows.

const WEATHER_LABELS: Record<string, string> = {
  clear: "Clear skies", partly: "Partly cloudy", cloudy: "Overcast",
  rain: "Rain", storm: "Storms", snow: "Snow", fog: "Fog", wind: "Windy",
};
const WOULD_RETURN_LABELS: Record<string, string> = {
  yes: "Would go back", maybe: "Might go back", no: "Wouldn't go back",
};
export const CROWD_LABELS = ["Empty", "Quiet", "Moderate", "Busy", "Packed"];
export const DIFF_LABELS  = ["Easy", "Light", "Moderate", "Hard", "Strenuous"];
export const STAR = "#C49A28";

/** "Jun 12" this year, "Jun 12, 2024" otherwise; "June 2023" or "2023" when rough. */
function stripDate(iso: string, precision: "day" | "month" | "year" = "day") {
  if (precision !== "day") return visitDateLabel(iso, precision);
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

function stripItems(post: FeedPost) {
  const r = post.visit_rating;
  return [
    ...(post.visit_date ? [{ value: stripDate(post.visit_date, post.visit_date_precision ?? "day"), label: "Visited" }] : []),
    ...(r ? [{ value: r % 1 === 0 ? r.toFixed(0) : r.toFixed(1), label: "Rating", star: true }] : []),
  ] as { value: string; label: string; star?: boolean }[];
}

function VisitStatsStrip({ items }: { items: { value: string; label: string; star?: boolean }[] }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "14px 16px" }}>
      {items.map((it, i) => {
        // First flush left, last flush right.
        const align = items.length === 1 || i === 0 ? "flex-start" : "flex-end";
        return (
          <div key={it.label} style={{ display: "flex", flexDirection: "column", alignItems: align, gap: 1 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 3, height: 20, fontSize: 15, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap" }}>
              {it.star && <span style={{ color: STAR, fontSize: 13 }}>★</span>}
              {it.value}
            </span>
            <span style={{ fontSize: 12, fontWeight: 500, color: "var(--ink-mute)" }}>{it.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function hasVisitFacts(post: FeedPost) {
  return (post.visit_companion_count ?? 0) > 0 || !!post.visit_companion_names?.length
    || !!post.visit_would_return || !!post.visit_notes;
}

function VisitFacts({ post }: { post: FeedPost }) {
  const parts: React.ReactNode[] = [];
  const names = post.visit_companion_names;
  const count = post.visit_companion_count ?? 0;
  if (names && names.length > 0) {
    // "With Sam", "With Sam and Alex", "With Sam, Alex and 2 others"
    const shown = names.slice(0, 2);
    const extra = names.length - shown.length;
    parts.push(
      <>
        {"With "}
        {shown.map((c, i) => (
          <span key={c.username}>
            {i > 0 ? (extra > 0 ? ", " : " and ") : ""}
            <CompanionLink username={c.username} displayName={c.display_name} avatarUrl={c.avatar_url} />
          </span>
        ))}
        {extra > 0 ? ` and ${extra} other${extra > 1 ? "s" : ""}` : ""}
      </>,
    );
  } else if (count > 0) {
    parts.push(`With ${count} ${count === 1 ? "other" : "others"}`);
  }
  if (post.visit_would_return) parts.push(WOULD_RETURN_LABELS[post.visit_would_return] ?? post.visit_would_return);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {parts.length > 0 && (
        <div style={{ fontSize: 13.5, lineHeight: "20px", color: "var(--ink-soft)" }}>
          {parts.map((p, i) => <span key={i}>{i > 0 ? "  ·  " : ""}{p}</span>)}
        </div>
      )}
      {post.visit_notes && <div style={{ fontSize: 14, lineHeight: "21px", color: "var(--ink)" }}>{post.visit_notes}</div>}
    </div>
  );
}

export const WEATHER_CHIPS: Record<string, { label: string; Icon: typeof Sun }> = {
  clear: { label: "Clear", Icon: Sun }, partly: { label: "Partly cloudy", Icon: CloudSun },
  cloudy: { label: "Cloudy", Icon: Cloud }, rain: { label: "Rain", Icon: CloudRain },
  storm: { label: "Storms", Icon: CloudLightning }, snow: { label: "Snow", Icon: Snowflake },
  fog: { label: "Fog", Icon: CloudFog }, wind: { label: "Windy", Icon: Wind },
};

function hasVisitChips(post: FeedPost) {
  return !!post.visit_weather?.length || !!post.visit_activities?.length;
}

/** One row, weather first, then activities; scrolls sideways out to the card's edges instead of wrapping. No rating chip. */
function VisitChips({ post }: { post: FeedPost }) {
  const chip: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0, height: 32, padding: "0 13px",
    borderRadius: 16, background: "var(--surface-alt)", fontSize: 14, fontWeight: 500, color: "var(--ink)", whiteSpace: "nowrap",
  };
  return (
    <div style={{ display: "flex", gap: 8, overflowX: "auto", margin: "0 -16px", padding: "0 16px", scrollbarWidth: "none" }}>
      {(post.visit_weather ?? []).map(w => {
        const c = WEATHER_CHIPS[w];
        return (
          <span key={`w-${w}`} style={chip}>
            {c && <c.Icon size={14} strokeWidth={2} style={{ color: "var(--ink-soft)" }} />}
            {c?.label ?? WEATHER_LABELS[w] ?? w}
          </span>
        );
      })}
      {(post.visit_activities ?? []).map(a => (
        <span key={`a-${a}`} style={chip}>{a.charAt(0).toUpperCase() + a.slice(1)}</span>
      ))}
    </div>
  );
}

export function Meter({ label, value, labels, color }: { label: string; value: number; labels: string[]; color: string }) {
  const n = Math.max(1, Math.min(5, Math.round(value)));
  return (
    <span role="img" aria-label={`${label}: ${labels[n - 1]}`} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, whiteSpace: "nowrap" }}>
      <span style={{ fontWeight: 600, color: "var(--ink-mute)" }}>{label}</span>
      <span style={{ display: "inline-flex", gap: 3 }}>
        {[1, 2, 3, 4, 5].map(i => (
          <span key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: i <= n ? color : "var(--hairline)" }} />
        ))}
      </span>
      <span style={{ fontWeight: 700, color }}>{labels[n - 1]}</span>
    </span>
  );
}

/** Crowds (gold) and Trail (green) as compact 5-dot meters on one row; the second wraps under the first if needed. */
function VisitMeters({ post }: { post: FeedPost }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: 22, rowGap: 6 }}>
      {post.visit_crowd ? <Meter label="Crowds" value={post.visit_crowd} labels={CROWD_LABELS} color="var(--bucket)" /> : null}
      {post.visit_difficulty ? <Meter label="Trail" value={post.visit_difficulty} labels={DIFF_LABELS} color="var(--visited)" /> : null}
    </div>
  );
}

// ── ParkHeroBanner — visit posts with no photos ───────────────────────────────
// The park's own photo with its name and state(s); the date is in the strip.

function ParkHeroBanner({ post, height = 180 }: { post: FeedPost; height?: number }) {
  const [npsImageUrl, setNpsImageUrl] = useState<string | null>(null);
  const imageUrl = post.park_image_url ?? npsImageUrl;

  useEffect(() => {
    if (post.park_image_url || !post.park_code) return;
    fetch(`/api/parks/${post.park_code}/images`)
      .then(r => r.json())
      .then((d: { images?: { url: string }[] }) => {
        const url = d.images?.[0]?.url ?? null;
        if (url) setNpsImageUrl(url);
      })
      .catch(() => {});
  }, [post.park_code, post.park_image_url]);

  const inner = (
    <div style={{
      position: "relative", height, borderRadius: 14, overflow: "hidden",
      background: imageUrl ? undefined : parkGradient(post.park_code ?? "xx"),
    }}>
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={post.park_name ?? ""} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 25%, rgba(0,0,0,0.55) 60%, rgba(0,0,0,0.82) 100%)" }} />
      <div style={{ position: "absolute", left: 14, right: 14, bottom: 14 }}>
        <div style={{ fontWeight: 800, fontSize: 19, color: "#FFFBF1", letterSpacing: -0.3, lineHeight: "23px" }}>
          {post.park_name ?? "National Park"}
        </div>
        {post.park_states && (
          <div style={{ fontSize: 13, fontWeight: 500, color: "rgba(255,251,241,0.72)", marginTop: 3 }}>
            {post.park_states.split(",").map(s => fullStateName(s.trim())).join(" · ")}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ padding: "0 16px" }}>
      {post.park_code
        ? <Link href={`/parks/${post.park_code}`} style={{ textDecoration: "none", display: "block" }}>{inner}</Link>
        : inner}
    </div>
  );
}

function CompanionLink({ username, displayName, avatarUrl }: {
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLAnchorElement>(null);

  return (
    <>
      <Link
        ref={ref}
        href={`/u/${username}`}
        onMouseEnter={() => {
          if (ref.current) {
            const r = ref.current.getBoundingClientRect();
            setPos({ x: r.left + r.width / 2, y: r.top });
          }
        }}
        onMouseLeave={() => setPos(null)}
        style={{
          color: "inherit", textDecoration: "underline",
          textDecorationStyle: "dotted", textUnderlineOffset: 2,
          cursor: "pointer",
        }}
      >
        {displayName ?? `@${username}`}
      </Link>
      {pos && typeof document !== "undefined" && createPortal(
        <div
          style={{
            position: "fixed",
            left: pos.x, top: pos.y - 10,
            transform: "translate(-50%, -100%)",
            background: "var(--surface)", border: "0.5px solid var(--hairline)",
            borderRadius: 12, padding: "10px 12px", zIndex: 9999,
            boxShadow: "0 4px 20px rgba(0,0,0,0.14)",
            display: "flex", alignItems: "center", gap: 10,
            pointerEvents: "none", whiteSpace: "nowrap",
          }}
        >
          <Avatar url={avatarUrl} name={displayName ?? username} size={30} />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: "var(--ink)" }}>
              {displayName ?? username}
            </div>
            <div style={{ fontSize: 11, color: "var(--ink-mute)", marginTop: 1 }}>
              @{username}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// ── Visibility icons ──────────────────────────────────────────────────────────

const VIS_ICONS: Record<string, typeof Globe> = {
  public: Globe,
  friends: Users,
  private: Lock,
};
const VIS_ORDER = ["public", "friends", "private"] as const;
const VIS_TITLES: Record<string, string> = { public: "Public", friends: "Friends", private: "Only you" };

// ── PostCard ──────────────────────────────────────────────────────────────────
// The v2.1 redesign's feed card (design doc: Feed post card), the app's
// components/PostCard.tsx: the park's stamp faint in the top-right corner; a
// solid "★ First visit" band for a first National Park visit; who (avatar,
// name, "@handle · when · Visited 2019 · visibility") with the ··· menu;
// where (the park, full width); the picture, inset 16px like the text so the
// photo, the rating and the bucket-list action share one right edge; the
// Visited / Rating strip; the story (title, caption, highlight), details,
// chips and crowd/trail meters; then like, comment, share and "+ Bucket list"
// / "On your list" / "✓ You've been" (none of those on a private post, which
// only its author sees). Under it the
// newest comment, "View all N comments" when there's more than one, and
// "Add a comment…" beside your 34px avatar. One left edge, no colored
// borders, sentence-case labels.

export function PostCard({
  post,
  onLike,
  from,
  onDelete,
  onEditVisit,
  onUserBlocked,
  canDelete = false,
  compact = false,
}: {
  post: FeedPost;
  /** Shorter photo/hero frames so the text reads without scrolling past a full-height image (narrow sidebars). */
  compact?: boolean;
  onLike: (id: number, liked: boolean) => void;
  from?: string;
  onDelete?: (id: number) => void;
  onEditVisit?: (visitId: number) => void;
  // Lets the parent list drop every post by a user the viewer just blocked.
  onUserBlocked?: (userId: string) => void;
  // Lets an admin delete any post, not just their own.
  canDelete?: boolean;
}) {
  const [showComments, setShowComments] = useState(false);
  const [commentDelta, setCommentDelta] = useState(0);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reported, setReported] = useState(false);
  const [friendAdded, setFriendAdded] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "block" | null>(null);
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post.caption ?? "");
  const [currentCaption, setCurrentCaption] = useState<string | null>(post.caption ?? null);
  // null = API didn't return the field (stale deployment) — hide the icon
  const [visibility, setVisibility] = useState<string | null>(post.visibility ?? null);
  const [visDraft, setVisDraft] = useState(post.visibility ?? "public");
  // Full comment list, preloaded so the inline preview can render and the
  // panel opens without a spinner.
  const [allComments, setAllComments] = useState<CommentRow[] | null>(null);
  const [bucketListed, setBucketListed] = useState(!!post.viewer_bucket_listed);
  const [bucketBusy, setBucketBusy] = useState(false);
  const { user } = useUser();
  const { toast } = useToast();
  const isOwnPost = user?.id === post.clerk_user_id;
  const isBadgePost = !!post.badge_id;
  const hasPhotos = !isBadgePost && post.photos && post.photos.length > 0;
  const photos = hasPhotos ? post.photos! : [""];
  const name = post.display_name ?? post.username ?? "Explorer";
  // Signed-out responses strip identity fields server-side (see
  // redactAnonPost) — never just hide them in the UI, so a crawler hitting
  // the API directly gets the same redaction. React to their absence here.
  const isAnon = !post.username && !post.display_name;
  const anonName = "ParkQuest member";
  const commentCount = post.comment_count + commentDelta;
  const isFirstVisit = !isBadgePost && !!post.visit_id && Number(post.visit_ordinal) === 1;
  const isNationalParkFirstVisit = isFirstVisit && !!post.is_national_park;
  const showWatermark = !isBadgePost && !!post.park_code;
  const showPark = !isBadgePost && !!post.park_name;
  const bucketState: "been" | "bucket" | null =
    !user || isBadgePost || !post.park_code || isOwnPost ? null : post.viewer_visited ? "been" : "bucket";
  const strip = isBadgePost ? [] : stripItems(post);
  const hasPicture = !isBadgePost && (hasPhotos || !!post.visit_id);
  // A GPX hike shows as a slide in the photos, or alone (RouteSlide).
  const hasRoute = !isBadgePost && !!post.visit_external_source && post.visit_distance_meters != null
    && !!routeDrawing(post.visit_route_polyline, 100, 100, 0);
  const pictureH = compact ? 200 : 440;
  const profileHref = `/u/${post.username}${from ? `?from=${from}` : ""}`;

  async function handleToggleBucketList() {
    if (!post.park_code || bucketBusy) return;
    const next = !bucketListed;
    setBucketListed(next);
    setBucketBusy(true);
    try {
      const res = next
        ? await fetch("/api/visits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ park_code: post.park_code, is_bucket_list: true }),
          })
        : await fetch(`/api/visits?park_code=${post.park_code}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast(next ? "Added to your bucket list" : "Removed from your bucket list");
    } catch {
      setBucketListed(!next);
      toast("Could not update your bucket list", "error");
    } finally {
      setBucketBusy(false);
    }
  }

  // Lists refetch on focus (e.g. after editing a visit) — keep the locally
  // edited caption/visibility in sync with the fresh server value
  useEffect(() => {
    setCurrentCaption(post.caption ?? null);
  }, [post.caption]);

  useEffect(() => {
    setVisibility(post.visibility ?? null);
  }, [post.visibility]);

  useEffect(() => {
    if (post.comment_count + commentDelta <= 0) { setAllComments([]); return; }
    let active = true;
    fetch(`/api/comments?postId=${post.id}`)
      .then(r => r.ok ? r.json() : [])
      .then((rows: CommentRow[]) => { if (active) setAllComments(rows); })
      .catch(() => {});
    return () => { active = false; };
  }, [post.id, post.comment_count, commentDelta]);

  // The newest comment only; "View all N comments" opens the rest.
  const previewComments = allComments?.slice(-1) ?? [];

  async function handleDelete() {
    const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) { toast("Could not delete this post", "error"); return; }
    onDelete?.(post.id);
  }

  async function handleBlock() {
    try {
      const res = await fetch("/api/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: post.clerk_user_id }),
      });
      if (!res.ok) throw new Error();
      toast(`Blocked ${name}`);
      onUserBlocked?.(post.clerk_user_id);
    } catch {
      toast("Could not block this user. Please try again.", "error");
    }
  }

  async function handleAddFriend() {
    if (friendAdded) return;
    setFriendAdded(true);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: post.clerk_user_id }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json().catch(() => ({}));
      toast(data.status === "accepted" ? `You and ${name.split(/\s+/)[0]} are now friends` : `Friend request sent to ${name.split(/\s+/)[0]}`);
    } catch {
      setFriendAdded(false);
      toast("Something went wrong. Please try again.", "error");
    }
  }

  async function handleShare() {
    const url = postUrl(post);
    if (navigator.share) {
      try { await navigator.share({ url }); } catch { /* user dismissed */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast("Could not copy link", "error");
    }
  }

  // From the ··· menu. Visit posts take the visit's visibility, so the change
  // goes to the visit; other posts carry their own. Made public later, a post
  // joins others' feeds at its original date, with no notifications.
  async function handleChangeVisibility(v: string) {
    if (v === visibility) return;
    const res = await fetch(post.visit_id != null ? `/api/visits/${post.visit_id}` : `/api/posts/${post.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: v }),
    }).catch(() => null);
    if (!res?.ok) { toast("Could not change who can see this post", "error"); return; }
    setVisibility(v);
    setVisDraft(v as typeof VIS_ORDER[number]);
  }

  async function handleSaveCaption() {
    // Visit posts inherit the visit's visibility, so route the change there;
    // all other posts carry their own
    const res = await fetch(`/api/posts/${post.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        caption: captionDraft,
        ...(post.visit_id == null ? { visibility: visDraft } : {}),
      }),
    });
    if (!res.ok) return;

    if (post.visit_id != null && visDraft !== visibility) {
      const visRes = await fetch(`/api/visits/${post.visit_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: visDraft }),
      });
      if (visRes.ok) setVisibility(visDraft);
    } else {
      setVisibility(visDraft);
    }
    setCurrentCaption(captionDraft || null);
    setEditingCaption(false);
  }

  const showStory = !!post.visit_title || editingCaption || !!currentCaption || (!isBadgePost && !!post.visit_highlight);
  const showFacts = !isBadgePost && hasVisitFacts(post);
  const showChips = !isBadgePost && hasVisitChips(post);
  const showMeters = !isBadgePost && (!!post.visit_crowd || !!post.visit_difficulty);
  const showBody = showStory || showFacts || showChips || showMeters;
  // Nobody else sees a private post, so there's nothing to like, comment on
  // or share (v2.1.1 §2.1.1.5).
  const isPrivate = visibility === "private";

  // The story: the visit's title, the caption, the highlight as a pull quote.
  const story = showStory ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {post.visit_title && (
        <div style={{ fontSize: 17, fontWeight: 800, lineHeight: "22px", letterSpacing: -0.2, color: "var(--ink)" }}>{post.visit_title}</div>
      )}
      {editingCaption ? (
        <div>
          <textarea
            value={captionDraft}
            onChange={e => setCaptionDraft(e.target.value)}
            placeholder="Add a caption…"
            style={{
              width: "100%", minHeight: 80, padding: "8px 10px", borderRadius: 10, border: "0.5px solid var(--hairline)",
              fontSize: 15, color: "var(--ink)", resize: "vertical", fontFamily: "inherit", lineHeight: 1.5,
              background: "var(--surface)", boxSizing: "border-box",
            }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "center" }}>
            <button onClick={handleSaveCaption} style={{ padding: "6px 14px", borderRadius: 8, background: "var(--primary)", color: "#FFFBF1", border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: "inherit" }}>
              Save
            </button>
            <button onClick={() => { setEditingCaption(false); setCaptionDraft(currentCaption ?? ""); }} style={{ padding: "6px 14px", borderRadius: 8, background: "var(--surface-alt)", color: "var(--ink)", border: "0.5px solid var(--hairline)", cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>
              Cancel
            </button>
            <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
              {VIS_ORDER.map(v => {
                const active = visDraft === v;
                const VisIcon = VIS_ICONS[v];
                return (
                  <button
                    key={v}
                    onClick={() => setVisDraft(v)}
                    title={v.charAt(0).toUpperCase() + v.slice(1)}
                    style={{
                      width: 28, height: 28, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
                      background: active ? "var(--surface-alt)" : "transparent",
                      border: active ? "1px solid color-mix(in srgb, var(--primary) 25%, transparent)" : "1px solid transparent",
                      cursor: "pointer", color: active ? "var(--primary)" : "var(--ink-mute)",
                    }}
                  >
                    <VisIcon size={13} strokeWidth={2.2} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : currentCaption ? (
        <div style={{ fontSize: 15, lineHeight: "22px", color: "var(--ink)", whiteSpace: "pre-wrap" }}>{currentCaption}</div>
      ) : null}
      {!isBadgePost && post.visit_highlight && (
        <div style={{
          borderLeft: "2px solid color-mix(in srgb, var(--primary) 40%, transparent)", paddingLeft: 10, marginTop: 2,
          fontSize: 14, lineHeight: "20px", fontStyle: "italic", color: "var(--ink-soft)",
        }}>
          {post.visit_highlight}
        </div>
      )}
    </div>
  ) : null;
  const myName = user?.fullName ?? user?.username ?? "You";

  return (
    <div style={{
      position: "relative", background: "var(--surface)", borderRadius: 22,
      border: "0.5px solid var(--hairline)", overflow: "hidden", textAlign: "left",
    }}>
      {/* The park's stamp, big and faint, tilted and cropped by the card's
          top-right corner, behind everything else. One ink. */}
      {showWatermark && (
        <div aria-hidden style={{ position: "absolute", top: -30, right: -36, transform: "rotate(-14deg)", opacity: 0.1, color: "var(--ink)", pointerEvents: "none" }}>
          <ParkStamp
            parkCode={post.park_code ?? ""}
            name={post.park_name ?? ""}
            states={post.park_states ?? ""}
            colorIdx={parkStampColorIdx(post.park_code ?? "xx")}
            size={160}
            rotated={false}
            inkColor="currentColor"
            idSuffix={`-wm-${post.id}`}
          />
        </div>
      )}

      {/* First visit to a National Park: a solid band, so the watermark tucks under it. */}
      {isNationalParkFirstVisit && (
        <div style={{
          position: "relative", display: "flex", alignItems: "center", gap: 6, padding: "8px 16px",
          background: "color-mix(in srgb, var(--accent) 15%, var(--surface))", borderBottom: "0.5px solid var(--hairline)",
          color: "var(--accent)", fontSize: 12.5, fontWeight: 700,
        }}>
          <Star size={12} strokeWidth={0} fill="currentColor" /> First visit
        </div>
      )}

      <div style={{ position: "relative" }}>
        {/* Who: avatar, then the name (menu at the row's end) over "@handle · when · visibility". */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px 12px" }}>
          {isAnon ? (
            <Avatar url={null} name={anonName} size={40} />
          ) : (
            <Link href={profileHref} style={{ textDecoration: "none", flexShrink: 0 }}>
              <Avatar url={post.avatar_url} name={name} size={40} />
            </Link>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              {isAnon ? (
                <span style={{ fontWeight: 700, fontSize: 15, lineHeight: "20px", color: "var(--ink-mute)" }}>{anonName}</span>
              ) : (
                <Link href={profileHref} className="hover:underline" style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, fontWeight: 700, fontSize: 15, lineHeight: "20px", color: "var(--ink)", textDecoration: "none" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                  {post.author_is_admin && <AdminStar />}
                </Link>
              )}
              <div style={{ flex: 1 }} />
              {!isAnon && user && (
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label="Post options" className="pq-post-menu" style={{
                    width: 32, height: 32, margin: "-6px -6px -6px 0", borderRadius: 16, border: "none", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", color: "var(--ink-soft)",
                  }}>
                    <MoreHorizontal size={18} strokeWidth={2} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-[210px]">
                    {isOwnPost ? (
                      <>
                        {post.visit_id != null && onEditVisit && (
                          <DropdownMenuItem onSelect={() => onEditVisit(post.visit_id!)}><Pencil /> Edit visit</DropdownMenuItem>
                        )}
                        {post.park_code && (
                          <DropdownMenuItem onSelect={() => openLogVisit(post.park_code)}><CalendarPlus /> Log a visit here</DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => { setCaptionDraft(currentCaption ?? ""); setVisDraft(visibility ?? "public"); setEditingCaption(true); }}>
                          <MessageSquareText /> Edit caption
                        </DropdownMenuItem>
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>
                            {(() => { const VisIcon = VIS_ICONS[visibility ?? "public"] ?? Globe; return <VisIcon />; })()} Change visibility
                          </DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            <DropdownMenuRadioGroup value={visibility ?? "public"} onValueChange={handleChangeVisibility}>
                              {VIS_ORDER.map(v => {
                                const VisIcon = VIS_ICONS[v];
                                return <DropdownMenuRadioItem key={v} value={v}><VisIcon /> {VIS_TITLES[v]}</DropdownMenuRadioItem>;
                              })}
                            </DropdownMenuRadioGroup>
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}><Trash2 /> Delete post</DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        {post.park_code && (
                          <DropdownMenuItem onSelect={() => openLogVisit(post.park_code)}><CalendarPlus /> Log a visit here</DropdownMenuItem>
                        )}
                        {!post.is_friend_post && (
                          <DropdownMenuItem disabled={friendAdded} onSelect={handleAddFriend}>
                            {friendAdded ? <UserCheck /> : <UserPlus />} {friendAdded ? "Friend request sent" : "Add friend"}
                          </DropdownMenuItem>
                        )}
                        {(post.park_code || !post.is_friend_post) && <DropdownMenuSeparator />}
                        <DropdownMenuItem variant="destructive" disabled={reported} onSelect={() => setShowReportDialog(true)}>
                          <Flag /> {reported ? "Reported" : "Report post"}
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("block")}><UserX /> Block user</DropdownMenuItem>
                        {canDelete && (
                          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}><Trash2 /> Delete post</DropdownMenuItem>
                        )}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, lineHeight: "17px", color: "var(--ink-mute)", marginTop: 1 }}>
              {isAnon ? (
                <span>Sign up to see who posted</span>
              ) : (
                <>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {post.username ? `@${post.username} · ` : ""}
                    {relTime(post.created_at)}
                    {tripLine(post) ? ` · ${tripLine(post)}` : ""}
                    {visibility != null ? " ·" : ""}
                  </span>
                  {/* "@dan · 2d · 🔒 Only you"; Friends posts say "Friends"; public posts show just the globe. */}
                  {visibility != null && (() => {
                    const VisIcon = VIS_ICONS[visibility] ?? Globe;
                    return (
                      <span title={VIS_TITLES[visibility] ?? "Public"} style={{ display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0, whiteSpace: "nowrap" }}>
                        <VisIcon size={11} strokeWidth={2} style={{ opacity: 0.75 }} aria-label={VIS_TITLES[visibility] ?? "Public"} />
                        {visibility !== "public" && VIS_TITLES[visibility] ? VIS_TITLES[visibility] : null}
                      </span>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Where: the park on its own full-width line, wrapping before it truncates. */}
        {showPark && (
          <div style={{ padding: "0 16px 12px", marginTop: -4 }}>
            <Link href={`/parks/${post.park_code}`} style={{ display: "inline-flex", alignItems: "flex-start", gap: 5, textDecoration: "none", color: "var(--primary)" }}>
              <MapPin size={14} strokeWidth={2.2} style={{ marginTop: 3, flexShrink: 0 }} />
              <span style={{ fontSize: 15, fontWeight: 600, lineHeight: "20px", letterSpacing: -0.1 }}>{post.park_name}</span>
            </Link>
          </div>
        )}

        {/* Badge posts: the story, then the badge artwork. */}
        {isBadgePost && story && <div style={{ padding: "0 16px 12px" }}>{story}</div>}
        {isBadgePost && post.badge_id && <BadgePostBody badgeId={post.badge_id} />}

        {/* Picture: the photos, or the park's own image for a photo-less visit. */}
        {!isBadgePost && !hasPhotos && !hasRoute && post.visit_id && <ParkHeroBanner post={post} height={compact ? 130 : 180} />}
        {/* Same 16px inset as the text: the photo, the rating and the bucket-list action end on one right edge. */}
        {!isBadgePost && (hasPhotos || hasRoute) && (
          <div style={{ margin: "0 16px", borderRadius: 16, overflow: "hidden" }}>
            <PhotoCarousel
              photos={hasPhotos ? photos : []}
              parkCode={post.park_code}
              height={pictureH}
              route={hasRoute ? <RouteSlide post={post} height={pictureH} /> : null}
            />
          </div>
        )}

        {/* Visited date and ★ rating under the picture, with a hairline under
            them; then the story, the details line and notes, the chips and
            the meters. Only what was logged shows (v2.1.1 §2.1.1.1). */}
        {strip.length > 0 && <VisitStatsStrip items={strip} />}
        {strip.length > 0 && showBody && <div style={{ height: 0.5, margin: "0 16px", background: "var(--hairline-soft)" }} />}
        {!isBadgePost && showBody && (
          <div style={{
            display: "flex", flexDirection: "column", gap: 12,
            padding: `${strip.length > 0 ? 14 : hasPicture ? 16 : 0}px 16px 16px`,
          }}>
            {story}
            {showFacts && <VisitFacts post={post} />}
            {showChips && <VisitChips post={post} />}
            {showMeters && <VisitMeters post={post} />}
          </div>
        )}
        {!isBadgePost && !showBody && strip.length === 0 && hasPicture && <div style={{ height: 14 }} />}

        {/* Like, comment, share, then the bucket-list action on the right.
            Instagram's spacing, measured from the ink: an icon sits 18px from
            the next one, a count 6px after its icon and 13px before the next
            (the margins below take off each lucide glyph's own inset). */}
        {!isPrivate && (
        <div style={{ display: "flex", alignItems: "center", padding: "6px 16px 6px 15px", borderTop: "0.5px solid var(--hairline-soft)" }}>
          <LikesTooltip postId={post.id} likeCount={post.like_count} onLike={() => onLike(post.id, post.liked_by_me)}>
            <button
              aria-label={post.liked_by_me ? "Unlike" : "Like"}
              style={{
                display: "flex", alignItems: "center", gap: 5, padding: "6px 0", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
                marginRight: post.like_count > 0 ? 12 : 16,
                color: post.liked_by_me ? "var(--liked)" : "var(--ink-soft)",
              }}
            >
              <Heart size={24} strokeWidth={2} fill={post.liked_by_me ? "var(--liked)" : "none"} style={{ color: "inherit", flexShrink: 0 }} />
              {post.like_count > 0 && <span style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{post.like_count.toLocaleString()}</span>}
            </button>
          </LikesTooltip>
          <button
            onClick={() => setShowComments(v => !v)}
            aria-label="Comments"
            style={{
              display: "flex", alignItems: "center", gap: 5, padding: "6px 0", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
              marginRight: commentCount > 0 ? 10 : 14,
              color: showComments ? "var(--primary)" : "var(--ink-soft)",
            }}
          >
            <MessageCircle size={23} strokeWidth={2.1} style={{ color: "inherit", flexShrink: 0 }} />
            {commentCount > 0 && <span style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{commentCount.toLocaleString()}</span>}
          </button>
          <button onClick={handleShare} aria-label="Share post" style={{ display: "flex", alignItems: "center", padding: "6px 0", background: "none", border: "none", cursor: "pointer", color: "var(--ink-soft)" }}>
            <Share size={23} strokeWidth={2.1} />
          </button>
          <div style={{ flex: 1 }} />
          {bucketState === "been" ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 0", fontSize: 13, fontWeight: 700, color: "var(--ink-mute)" }}>
              <Check size={14} strokeWidth={2.6} /> You&apos;ve been
            </span>
          ) : bucketState === "bucket" ? (
            <button
              onClick={handleToggleBucketList}
              disabled={bucketBusy}
              aria-label={bucketListed ? "On your bucket list. Remove" : "Add park to bucket list"}
              style={{
                display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px 6px 10px", borderRadius: 100, border: "none",
                cursor: bucketBusy ? "default" : "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700,
                background: bucketListed ? "rgba(224,164,74,0.16)" : "var(--surface-alt)",
                color: bucketListed ? "var(--bucket)" : "var(--ink)",
              }}
            >
              {bucketListed ? <Bookmark size={14} strokeWidth={2.2} fill="currentColor" /> : <Plus size={14} strokeWidth={2.6} />}
              {bucketListed ? "On your list" : "Bucket list"}
            </button>
          ) : null}
        </div>
        )}

        {/* The newest comment, "View all N comments" under it when there's more than one, then Add a comment. */}
        {!isPrivate && !showComments && (commentCount > 0 || user) && (
          <div style={{ padding: "4px 16px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
            {commentCount > 0 && previewComments.map(c => {
              const cname = c.display_name ?? c.username ?? "Explorer";
              const truncated = c.content.length > 100 ? `${c.content.slice(0, 100)}…` : c.content;
              return (
                <div
                  key={c.id}
                  onClick={() => setShowComments(true)}
                  style={{ fontSize: 14, lineHeight: "19px", color: "var(--ink-soft)", cursor: "pointer", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                >
                  {c.username ? (
                    <Link href={`/u/${c.username}`} onClick={e => e.stopPropagation()} className="hover:underline" style={{ fontWeight: 700, color: "var(--ink)", textDecoration: "none" }}>
                      {cname}
                    </Link>
                  ) : (
                    <span style={{ fontWeight: 700, color: "var(--ink)" }}>{cname}</span>
                  )}
                  {" "}{truncated}
                </div>
              );
            })}
            {commentCount > 1 && (
              <button
                onClick={() => setShowComments(true)}
                style={{ alignSelf: "flex-start", marginTop: -2, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit", fontSize: 14, color: "var(--ink-mute)" }}
              >
                View all {commentCount} comments
              </button>
            )}
            {user && (
              <button
                onClick={() => setShowComments(true)}
                style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 2, background: "none", border: "none", padding: 0, cursor: "text", fontFamily: "inherit", textAlign: "left" }}
              >
                <Avatar url={user.imageUrl} name={myName} size={34} />
                <span style={{ flex: 1, height: 34, borderRadius: 17, display: "flex", alignItems: "center", padding: "0 14px", background: "var(--surface-alt)", fontSize: 13, color: "var(--ink-mute)" }}>
                  Add a comment…
                </span>
              </button>
            )}
          </div>
        )}

        {showComments && !isPrivate && (
          <CommentsPanel
            postId={post.id}
            initialRows={allComments}
            onCountChange={delta => setCommentDelta(prev => prev + delta)}
          />
        )}
      </div>

      {showReportDialog && (
        <ReportDialog
          targetType="post"
          targetId={post.id}
          onClose={() => setShowReportDialog(false)}
          onSubmitted={() => { setReported(true); toast("Report submitted. We'll review it."); }}
        />
      )}
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title="Delete post"
        body="Are you sure you want to delete this post?"
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
      <ConfirmDialog
        open={confirm === "block"}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title={`Block ${name}?`}
        body="They won't be able to see your posts or contact you, and you won't see theirs."
        confirmLabel="Block"
        destructive
        onConfirm={handleBlock}
      />
    </div>
  );
}
