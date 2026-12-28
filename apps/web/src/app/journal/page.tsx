"use client";

import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, X, PenLine, Search, SlidersHorizontal } from "lucide-react";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { LightboxModal } from "@/components/LightboxModal";
import { LogVisitModal, type VisitDraft } from "@/components/LogVisitModal";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { useTheme } from "@/components/ThemeProvider";
import { useDistanceUnit } from "@/lib/distance.client";
import { DISTANCE_UNIT_WORD, fmtDistance, fmtDistanceNumber, fmtElevation } from "@parkquest/types";
import {
  Avatar, Meter, CROWD_LABELS, DIFF_LABELS, STAR, WEATHER_CHIPS, parkStampColorIdx,
} from "@/components/PostCard";

// ── Types ─────────────────────────────────────────────────────────────────────

interface JournalEntry {
  id: number;
  park_code: string;
  park_name: string | null;
  states: string | null;
  visited_date: string | null;
  /** 'year' for a past trip logged with just a year: shown as "2023" (v2.1 redesign). */
  visited_date_precision?: "day" | "month" | "year";
  end_date: string | null;
  is_bucket_list: boolean;
  rating: number | null;
  crowd: number | null;
  difficulty: number | null;
  weather_conditions: string[] | null;
  activities: string[] | null;
  companions: string[] | null;
  would_return: string | null;
  highlight: string | null;
  title: string | null;
  notes: string | null;
  photos: string[] | null;
  cover_photo: string | null;
  visibility: string | null;
  created_at: string | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  elevation_gain_meters?: number | null;
  external_source?: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTHS     = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MONTHS_ABB = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const STATE_NAMES: Record<string, string> = {
  AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",
  CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",
  HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",
  KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",
  MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",
  NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",
  NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",
  OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",
  SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",
  VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",
};


function stateLabel(code: string): string {
  return code.split("/").map(s => STATE_NAMES[s.trim()] ?? s.trim()).join(" / ");
}

function photos(entry: JournalEntry): string[] {
  return entry.photos ?? [];
}

/** A rough date at its precision: "2023" or "June 2023"; null for an exact day. */
function roughDate(iso: string, precision?: "day" | "month" | "year"): string | null {
  const d = new Date(iso);
  if (precision === "year") return String(d.getUTCFullYear());
  if (precision === "month") return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return null;
}

function fmtDate(iso: string | null, precision?: "day" | "month" | "year"): string {
  if (!iso) return "";
  const rough = roughDate(iso, precision);
  if (rough) return rough;
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function fmtRange(start: string | null, end: string | null, precision?: "day" | "month" | "year"): string {
  if (!start) return "";
  // A rough start date is shown on its own.
  const rough = roughDate(start, precision);
  if (rough) return rough;
  const s = new Date(start);
  if (!end) return `${MONTHS[s.getMonth()]} ${s.getDate()}, ${s.getFullYear()}`;
  const e = new Date(end);
  if (s.getFullYear() === e.getFullYear()) {
    if (s.getMonth() === e.getMonth())
      return `${MONTHS[s.getMonth()]} ${s.getDate()}–${e.getDate()}, ${e.getFullYear()}`;
    return `${MONTHS_ABB[s.getMonth()]} ${s.getDate()} – ${MONTHS_ABB[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
  }
  return `${MONTHS_ABB[s.getMonth()]} ${s.getDate()}, ${s.getFullYear()} – ${MONTHS_ABB[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
}

function dayCount(start: string | null, end: string | null): number {
  if (!start) return 0;
  if (!end) return 1;
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
}

function entryYear(e: JournalEntry): number {
  if (!e.visited_date) return 0;
  return new Date(e.visited_date).getFullYear();
}

const GRADIENTS = [
  "linear-gradient(160deg,#1F3D2E 0%,#2F7A4A 55%,#C56B3D 130%)",
  "linear-gradient(160deg,#2D4F66 0%,#1F3D2E 55%,#D89A3A 130%)",
  "linear-gradient(160deg,#7B3A1F 0%,#C56B3D 55%,#1F3D2E 130%)",
  "linear-gradient(160deg,#3A2E5C 0%,#6E97A3 55%,#D89A3A 130%)",
  "linear-gradient(160deg,#2F7A4A 0%,#1F3D2E 55%,#2D4F66 130%)",
];
function parkGradient(code: string): string {
  const idx = code.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length;
  return GRADIENTS[idx];
}

const VIS_LABELS: Record<string, string> = { private: "Only you", friends: "Friends", public: "Public" };
const RETURN_ANSWERS: Record<string, string> = { yes: "Yes", maybe: "Maybe", no: "No" };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function ratingText(r: number) {
  return r % 1 === 0 ? r.toFixed(0) : r.toFixed(1);
}

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// ── Entry card ────────────────────────────────────────────────────────────────

function EntryCard({ entry, selected, showLogged, onClick }: { entry: JournalEntry; selected: boolean; /** Sorted by when visits were logged: the card says when. */ showLogged: boolean; onClick: () => void }) {
  const imgs = photos(entry);
  const cover = entry.cover_photo ?? imgs[0] ?? null;
  const days = entry.visited_date_precision && entry.visited_date_precision !== "day" ? 0 : dayCount(entry.visited_date, entry.end_date);
  const line = [
    fmtRange(entry.visited_date, entry.end_date, entry.visited_date_precision),
    days > 1 ? plural(days, "day") : null,
  ].filter(Boolean).join(" · ");

  return (
    <button
      onClick={onClick}
      style={{
        width: "100%", display: "flex", gap: 0,
        background: "var(--surface)",
        border: `0.5px solid ${selected ? "var(--primary)" : "var(--hairline)"}`,
        borderRadius: 18, overflow: "hidden", cursor: "pointer", textAlign: "left",
        transition: "border-color 120ms", fontFamily: "inherit",
        boxShadow: selected ? "0 0 0 1.5px var(--primary)" : "none",
      }}
    >
      <div style={{ width: 96, minHeight: 96, flexShrink: 0, position: "relative", background: parkGradient(entry.park_code) }}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: "13px 16px", display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {entry.park_name ?? entry.park_code}
        </div>
        <div style={{ fontWeight: 800, fontSize: 16, color: "var(--ink)", letterSpacing: -0.3, lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {entry.title || fmtDate(entry.visited_date, entry.visited_date_precision)}
        </div>
        <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {entry.title ? line : (days > 1 ? plural(days, "day") : null)}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: "auto", paddingTop: 4, fontSize: 13, color: "var(--ink-mute)" }}>
          {entry.rating ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontWeight: 700, color: "var(--ink)" }}>
              <span style={{ color: STAR }}>★</span>{ratingText(entry.rating)}
            </span>
          ) : null}
          {imgs.length > 0 && <span>{plural(imgs.length, "photo")}</span>}
          {showLogged && entry.created_at && <span>Logged {fmtDate(entry.created_at)}</span>}
          <span style={{ marginLeft: "auto" }}>{VIS_LABELS[(entry.visibility ?? "private").toLowerCase()] ?? entry.visibility}</span>
        </div>
      </div>
    </button>
  );
}

// ── Entry detail (v2.1 redesign, the app's journal entry page) ──────────────────

interface EntryPost { id: number; caption: string | null; like_count: number; comment_count: number; visibility: string }
interface Companion { clerk_user_id: string; username: string; display_name: string | null; avatar_url: string | null }

// One of the park page's section cards.
function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, padding: 16, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "var(--ink)", letterSpacing: -0.3 }}>{title}</h3>
        {aside && <span style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

// A labelled line in a section: the label above, what was logged under.
function Fact({ label, first, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 0", borderTop: first ? 0 : "0.5px solid var(--hairline)" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>{label}</div>
      {children}
    </div>
  );
}

// A Strava-style strip: big numbers on one left edge, plain labels under.
function StatStrip({ items }: { items: { value: string; label: string; star?: boolean }[] }) {
  if (items.length === 0) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: 32, rowGap: 12 }}>
      {items.map(it => (
        <div key={it.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 28, lineHeight: "32px", fontWeight: 800, letterSpacing: -0.6, color: "var(--ink)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {it.star && <span style={{ color: STAR, fontSize: 20 }}>★</span>}
            {it.value}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-mute)" }}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

const chip: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 13px",
  borderRadius: 16, background: "var(--surface-alt)", fontSize: 14, fontWeight: 500, color: "var(--ink)", whiteSpace: "nowrap",
};

function LinkRow({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} style={{ display: "flex", alignItems: "center", gap: 14, padding: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, color: "inherit", textDecoration: "none" }}>
      {children}
      <ChevronRight style={{ width: 18, height: 18, color: "var(--ink-mute)", flexShrink: 0, marginLeft: "auto" }} strokeWidth={2} />
    </a>
  );
}

function EntryDetail({
  entry, onClose, onEdit, onShare, onDelete,
}: {
  entry: JournalEntry;
  onClose: () => void;
  onEdit: () => void;
  /** A stamp with no post (onboarding, Add past trips): write it up as one. */
  onShare: () => void;
  onDelete: () => void;
}) {
  const { dark } = useTheme();
  const distanceUnit = useDistanceUnit();
  const imgs = photos(entry);
  const cover = entry.cover_photo ?? imgs[0] ?? null;
  const coverIdx = cover ? Math.max(0, imgs.indexOf(cover)) : 0;
  const [photoIdx, setPhotoIdx] = useState(coverIdx);
  // Bumped whenever you pick a photo, so the slideshow restarts its wait.
  const [pickEpoch, setPickEpoch] = useState(0);
  const pickPhoto = useCallback((i: number) => { setPhotoIdx(i); setPickEpoch(e => e + 1); }, []);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [people, setPeople] = useState<Companion[]>([]);
  // undefined until known; null when the entry has no post.
  const [post, setPost] = useState<EntryPost | null | undefined>(undefined);

  useEffect(() => { setPhotoIdx(coverIdx); setConfirmDelete(false); }, [entry.id, coverIdx]);

  // The park page's slideshow: a new photo every 5 seconds, held while the
  // photo viewer is open.
  useEffect(() => {
    if (imgs.length < 2 || lightboxOpen) return;
    const tid = setInterval(() => setPhotoIdx(i => (i + 1) % imgs.length), 5000);
    return () => clearInterval(tid);
  }, [imgs.length, lightboxOpen, pickEpoch, entry.id]);

  useEffect(() => {
    if (!entry.companions?.length) { setPeople([]); return; }
    fetch(`/api/users?ids=${entry.companions.join(",")}`)
      .then(r => r.ok ? r.json() : [])
      .then(setPeople)
      .catch(() => {});
  }, [entry.companions]);

  // Its post, if it's been shared as one: the caption, likes and comments.
  useEffect(() => {
    let live = true;
    setPost(undefined);
    fetch(`/api/visits/${entry.id}`)
      .then(r => r.ok ? r.json() : null)
      .then(async (v: { post_id?: number | null } | null) => {
        if (!v?.post_id) { if (live) setPost(v && v.post_id === null ? null : undefined); return; }
        const p = await fetch(`/api/posts/${v.post_id}`).then(r => r.ok ? r.json() : null);
        if (live) setPost(p ? {
          id: v.post_id, caption: p.caption ?? null,
          like_count: Number(p.like_count ?? 0), comment_count: Number(p.comment_count ?? 0),
          visibility: p.visibility ?? entry.visibility ?? "private",
        } : undefined);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [entry.id, entry.visibility]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (lightboxOpen) return;
      if (e.key === "Escape") onClose();
      if (imgs.length > 1 && e.key === "ArrowRight") { setPhotoIdx(i => (i + 1) % imgs.length); setPickEpoch(n => n + 1); }
      if (imgs.length > 1 && e.key === "ArrowLeft") { setPhotoIdx(i => (i - 1 + imgs.length) % imgs.length); setPickEpoch(n => n + 1); }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose, imgs.length, lightboxOpen]);

  const handleDelete = async () => {
    setDeleting(true);
    await onDelete();
    setDeleting(false);
  };

  const precision = entry.visited_date_precision ?? "day";
  const days = entry.visited_date && precision === "day" ? dayCount(entry.visited_date, entry.end_date) : 0;
  const parkName = entry.park_name ?? entry.park_code;
  const title = entry.title || fmtDate(entry.visited_date, precision);
  const visKey = (post?.visibility ?? entry.visibility ?? "private").toLowerCase();
  const hasHike = !!entry.external_source && entry.distance_meters != null;

  // When, how long, and who can see it. The date is already the title when
  // the trip has no name.
  const metaLine = [
    entry.title ? fmtRange(entry.visited_date, entry.end_date, precision) : null,
    days > 1 ? plural(days, "day") : null,
    VIS_LABELS[visKey] ?? visKey,
  ].filter(Boolean).join(" · ");

  const stats = [
    ...(entry.rating ? [{ value: ratingText(entry.rating), label: "Rating", star: true }] : []),
    ...(days > 0 ? [{ value: String(days), label: days === 1 ? "Day" : "Days" }] : []),
    ...(hasHike ? [{ value: fmtDistanceNumber(entry.distance_meters!, distanceUnit), label: DISTANCE_UNIT_WORD[distanceUnit] }] : []),
    ...(imgs.length > 0 ? [{ value: String(imgs.length), label: imgs.length === 1 ? "Photo" : "Photos" }] : []),
  ];

  const tripFacts: { label: string; node: React.ReactNode }[] = [
    ...(entry.weather_conditions?.length ? [{
      label: "Weather",
      node: (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {entry.weather_conditions.map(w => {
            const c = WEATHER_CHIPS[w];
            return <span key={w} style={chip}>{c && <c.Icon size={14} strokeWidth={2} style={{ color: "var(--ink-soft)" }} />}{c?.label ?? w}</span>;
          })}
        </div>
      ),
    }] : []),
    ...(entry.activities?.length ? [{
      label: "Activities",
      node: (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {entry.activities.map(a => <span key={a} style={chip}>{a.charAt(0).toUpperCase() + a.slice(1)}</span>)}
        </div>
      ),
    }] : []),
    ...(entry.crowd || entry.difficulty ? [{
      label: "How it was",
      node: (
        <div style={{ display: "flex", flexWrap: "wrap", columnGap: 22, rowGap: 6 }}>
          {entry.crowd ? <Meter label="Crowds" value={entry.crowd} labels={CROWD_LABELS} color="var(--bucket)" /> : null}
          {entry.difficulty ? <Meter label="Trail" value={entry.difficulty} labels={DIFF_LABELS} color="var(--visited)" /> : null}
        </div>
      ),
    }] : []),
    ...(entry.would_return ? [{
      label: "Would go back",
      node: <div style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)" }}>{RETURN_ANSWERS[entry.would_return] ?? entry.would_return}</div>,
    }] : []),
  ];

  const hike = hasHike ? [
    { value: fmtDistance(entry.distance_meters!, distanceUnit), label: "Distance" },
    ...(entry.duration_seconds != null ? [{ value: fmtDuration(entry.duration_seconds), label: "Time" }] : []),
    ...(entry.elevation_gain_meters != null ? [{ value: fmtElevation(entry.elevation_gain_meters, distanceUnit), label: "Elevation" }] : []),
  ] : [];

  const roundBtn: React.CSSProperties = {
    width: 36, height: 36, borderRadius: "50%", border: 0, cursor: "pointer",
    background: "rgba(20,17,12,0.5)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)",
    display: "flex", alignItems: "center", justifyContent: "center",
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(10px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <style>{`@keyframes pqDetailIn { from { transform: scale(0.97); opacity: 0 } to { transform: scale(1); opacity: 1 } } @keyframes pqThumbIn { from { opacity: 0 } to { opacity: 1 } }`}</style>
      <div
        role="dialog"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        style={{
          width: 720, maxWidth: "100%", maxHeight: "92vh", background: "var(--bg)", borderRadius: 22,
          border: "0.5px solid var(--hairline)", boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
          display: "flex", flexDirection: "column", overflow: "hidden",
          animation: "pqDetailIn 200ms cubic-bezier(.2,.7,.3,1)",
        }}
      >
        <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
          {/* The photos with the park and title over the bottom, as in the app. */}
          <div style={{ position: "relative", height: 380, background: parkGradient(entry.park_code), flexShrink: 0 }}>
            {/* Every photo stays mounted and cross-fades by opacity, as on the
                park page, so a change never blanks to the park's color. */}
            {imgs.map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={url + i}
                src={url}
                alt=""
                aria-hidden={i !== photoIdx}
                onClick={() => setLightboxOpen(true)}
                style={{
                  position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", cursor: "zoom-in",
                  opacity: i === photoIdx ? 1 : 0, transition: "opacity 1s ease", pointerEvents: i === photoIdx ? "auto" : "none",
                }}
              />
            ))}
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "60%", background: "linear-gradient(to bottom, transparent, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0.72))", pointerEvents: "none" }} />
            <button onClick={onClose} aria-label="Close" style={{ ...roundBtn, position: "absolute", top: 14, right: 14 }}>
              <X style={{ width: 16, height: 16, color: "#FFFBF1" }} strokeWidth={2.4} />
            </button>
            {imgs.length > 1 && (
              <>
                <button onClick={() => pickPhoto((photoIdx - 1 + imgs.length) % imgs.length)} aria-label="Previous photo" style={{ ...roundBtn, position: "absolute", left: 14, top: "42%" }}>
                  <ChevronLeft style={{ width: 18, height: 18, color: "#FFFBF1" }} strokeWidth={2.4} />
                </button>
                <button onClick={() => pickPhoto((photoIdx + 1) % imgs.length)} aria-label="Next photo" style={{ ...roundBtn, position: "absolute", right: 14, top: "42%" }}>
                  <ChevronRight style={{ width: 18, height: 18, color: "#FFFBF1" }} strokeWidth={2.4} />
                </button>
              </>
            )}
            <div style={{ position: "absolute", left: 24, right: 24, bottom: 22, display: "flex", flexDirection: "column", gap: 4, pointerEvents: "none" }}>
              <a href={`/parks/${entry.park_code}`} style={{ alignSelf: "flex-start", pointerEvents: "auto", fontSize: 15, fontWeight: 700, color: "rgba(255,251,241,0.88)", textDecoration: "none" }}>
                {parkName} ›
              </a>
              <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: -0.8, lineHeight: "36px", color: "#FFFBF1", textShadow: "0 1px 8px rgba(0,0,0,0.3)" }}>
                {title}
              </div>
              {imgs.length > 1 && (
                <div style={{ display: "flex", gap: 5, marginTop: 8 }}>
                  {imgs.slice(0, 9).map((_, i) => (
                    <span key={i} style={{ width: i === Math.min(photoIdx, 8) ? 26 : 14, height: 4, borderRadius: 2, background: i === Math.min(photoIdx, 8) ? "#FFFBF1" : "rgba(255,251,241,0.45)", transition: "width 160ms" }} />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* The next photos up, as on the park page: they move along with
              the slideshow, and a click shows one up top. */}
          {imgs.length > 1 && (
            <div style={{ padding: "12px 20px 0", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {Array.from({ length: Math.min(4, imgs.length - 1) }, (_, i) => {
                const at = (photoIdx + 1 + i) % imgs.length;
                return (
                  <button
                    key={i}
                    onClick={() => pickPhoto(at)}
                    aria-label={`Show photo ${at + 1} of ${imgs.length}`}
                    style={{ position: "relative", height: 96, padding: 0, border: 0, borderRadius: 10, overflow: "hidden", cursor: "pointer", background: parkGradient(entry.park_code) }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img key={imgs[at] + at} src={imgs[at]} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", animation: "pqThumbIn 0.8s ease both" }} />
                  </button>
                );
              })}
            </div>
          )}

          <div style={{ position: "relative", isolation: "isolate", padding: "18px 20px 8px", display: "flex", flexDirection: "column", gap: 12 }}>
            {/* The park's stamp, big and faint, tilted and cropped by the
                dialog's right edge, behind everything else. One ink, like the
                feed card's watermark. */}
            <div aria-hidden style={{ position: "absolute", zIndex: -1, top: -4, right: -48, transform: "rotate(-14deg)", opacity: dark ? 0.14 : 0.1, color: "var(--ink)", pointerEvents: "none" }}>
              <ParkStamp
                parkCode={entry.park_code}
                name={parkName}
                states={entry.states ?? ""}
                colorIdx={parkStampColorIdx(entry.park_code)}
                size={210}
                rotated={false}
                inkColor="currentColor"
                idSuffix="-entry-wm"
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "0 4px 6px" }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>{metaLine}</div>
              {post?.caption && <div style={{ fontSize: 17, lineHeight: "24px", color: "var(--ink)" }}>{post.caption}</div>}
              <StatStrip items={stats} />
              {entry.highlight && (
                <div style={{ borderLeft: "3px solid var(--accent)", paddingLeft: 14, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-mute)" }}>Highlight</div>
                  <div style={{ fontSize: 19, lineHeight: "26px", fontWeight: 600, fontStyle: "italic", color: "var(--ink)" }}>{entry.highlight}</div>
                </div>
              )}
            </div>

            {entry.notes && (
              <Section title="Notes">
                <div style={{ fontSize: 16, lineHeight: "24px", color: "var(--ink)", whiteSpace: "pre-wrap" }}>{entry.notes}</div>
              </Section>
            )}

            {tripFacts.length > 0 && (
              <Section title="The trip">
                <div style={{ margin: "-12px 0 -12px" }}>
                  {tripFacts.map((f, i) => <Fact key={f.label} label={f.label} first={i === 0}>{f.node}</Fact>)}
                </div>
              </Section>
            )}

            {people.length > 0 && (
              <Section title="Who came along">
                <div style={{ margin: "-10px 0" }}>
                  {people.map((u, i) => {
                    const name = u.display_name ?? u.username;
                    return (
                      <a key={u.clerk_user_id} href={`/u/${u.username}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i === 0 ? 0 : "0.5px solid var(--hairline)", color: "inherit", textDecoration: "none" }}>
                        <Avatar url={u.avatar_url} name={name} size={40} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{name}</div>
                          <div style={{ fontSize: 14, color: "var(--ink-mute)" }}>@{u.username}</div>
                        </div>
                        <ChevronRight style={{ width: 18, height: 18, color: "var(--ink-mute)" }} strokeWidth={2} />
                      </a>
                    );
                  })}
                </div>
              </Section>
            )}

            {hike.length > 0 && (
              <Section title="Hike">
                <StatStrip items={hike} />
              </Section>
            )}

            {imgs.length > 1 && (
              <Section title="Photos" aside={String(imgs.length)}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                  {imgs.map((url, i) => (
                    <button
                      key={url + i}
                      onClick={() => { setPhotoIdx(i); setLightboxOpen(true); }}
                      aria-label={`Photo ${i + 1} of ${imgs.length}`}
                      style={{ padding: 0, border: 0, borderRadius: 10, overflow: "hidden", cursor: "zoom-in", background: "var(--surface-alt)", aspectRatio: "1" }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    </button>
                  ))}
                </div>
              </Section>
            )}

            {post && (
              <LinkRow href={`/p/${post.id}`}>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>Your post</div>
                  <div style={{ fontSize: 14, color: "var(--ink-mute)" }}>
                    {[VIS_LABELS[post.visibility] ?? post.visibility, plural(post.like_count, "like"), plural(post.comment_count, "comment")].join(" · ")}
                  </div>
                </div>
              </LinkRow>
            )}

            <LinkRow href={`/parks/${entry.park_code}`}>
              <ParkStamp
                parkCode={entry.park_code}
                name={parkName}
                states={entry.states ?? ""}
                colorIdx={parkStampColorIdx(entry.park_code)}
                size={56}
                idSuffix="-entry"
                dark={dark}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{parkName}</div>
                {entry.states && <div style={{ fontSize: 14, color: "var(--ink-mute)" }}>{stateLabel(entry.states)}</div>}
              </div>
            </LinkRow>

            {entry.created_at && (
              <div style={{ fontSize: 13, color: "var(--ink-mute)", padding: "2px 4px 0" }}>Logged {fmtDate(entry.created_at)}</div>
            )}
          </div>
        </div>

        {/* Edit and delete stay in reach while the entry scrolls. */}
        <div style={{ padding: "12px 20px", borderTop: "0.5px solid var(--hairline)", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, gap: 8, background: "var(--bg)" }}>
          {confirmDelete ? (
            <>
              <span style={{ fontSize: 14, color: "var(--ink-soft)", fontWeight: 600 }}>Delete this visit? This can&rsquo;t be undone.</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => setConfirmDelete(false)} style={{ padding: "9px 16px", borderRadius: 12, border: "0.5px solid var(--hairline)", background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 600, color: "var(--ink-soft)", fontFamily: "inherit" }}>
                  Cancel
                </button>
                <button onClick={handleDelete} disabled={deleting} style={{ padding: "9px 16px", borderRadius: 12, border: 0, background: "#C0392B", color: "#FFFBF1", cursor: deleting ? "default" : "pointer", fontSize: 14, fontWeight: 700, fontFamily: "inherit", opacity: deleting ? 0.7 : 1 }}>
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              </div>
            </>
          ) : (
            <>
              <button onClick={() => setConfirmDelete(true)} style={{ padding: "9px 4px", border: 0, background: "transparent", cursor: "pointer", fontSize: 15, fontWeight: 700, color: "#C0392B", fontFamily: "inherit" }}>
                Delete visit
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                {post === null && (
                  <button onClick={onShare} style={{ padding: "9px 16px", borderRadius: 12, border: "0.5px solid var(--hairline)", background: "var(--surface)", cursor: "pointer", fontSize: 14, fontWeight: 700, color: "var(--ink)", fontFamily: "inherit" }}>
                    Share as a post
                  </button>
                )}
                <button onClick={onEdit} style={{ padding: "9px 18px", borderRadius: 12, border: 0, background: "var(--primary)", color: "#FFFBF1", cursor: "pointer", fontSize: 14, fontWeight: 700, fontFamily: "inherit" }}>
                  Edit visit
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {lightboxOpen && (
        <LightboxModal
          images={imgs.map(url => ({ url }))}
          startIndex={photoIdx}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "60px 24px", gap: 12, textAlign: "center" }}>
      <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <PenLine style={{ width: 22, height: 22, color: "var(--ink-mute)" }} strokeWidth={1.8} />
      </div>
      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--ink)", letterSpacing: -0.2 }}>
        {filtered ? "No matching visits" : "No visits yet"}
      </div>
      <div style={{ fontSize: 13, color: "var(--ink-mute)", maxWidth: 260, lineHeight: 1.5 }}>
        {filtered ? "Try adjusting your search or filters." : "Each visit you log shows up here."}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function JournalPage() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<JournalEntry | null>(null);
  const [logVisitOpen, setLogVisitOpen] = useState(false);
  const [logVisitDraft, setLogVisitDraft] = useState<Partial<VisitDraft> | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "logged" | "rating">("newest");
  const [yearFilter, setYearFilter] = useState<number | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.push("/");
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    fetch("/api/visits")
      .then(r => r.ok ? r.json() : [])
      .then((data: JournalEntry[]) => {
        setEntries(data.filter(e => !e.is_bucket_list && e.visited_date));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, []);

  const years = useMemo(() => {
    const set = new Set<number>();
    entries.forEach(e => { if (e.visited_date) set.add(new Date(e.visited_date).getFullYear()); });
    return Array.from(set).sort((a, b) => b - a);
  }, [entries]);

  const filtered = useMemo(() => {
    let list = entries;
    if (yearFilter) list = list.filter(e => entryYear(e) === yearFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(e =>
        (e.park_name ?? e.park_code).toLowerCase().includes(q) ||
        (e.title ?? "").toLowerCase().includes(q) ||
        (e.notes ?? "").toLowerCase().includes(q)
      );
    }
    if (sortBy === "oldest") list = [...list].sort((a, b) => (a.visited_date ?? "").localeCompare(b.visited_date ?? ""));
    else if (sortBy === "newest") list = [...list].sort((a, b) => (b.visited_date ?? "").localeCompare(a.visited_date ?? ""));
    // Trips logged at the same moment (Add past trips) go newest trip first.
    else if (sortBy === "logged") list = [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || (b.visited_date ?? "").localeCompare(a.visited_date ?? ""));
    else if (sortBy === "rating") list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    return list;
  }, [entries, query, yearFilter, sortBy]);

  const totalPhotos = useMemo(() => entries.reduce((n, e) => n + photos(e).length, 0), [entries]);

  // ── Open edit modal ──
  // The dialog loads the whole visit itself.
  const openEdit = useCallback((entry: JournalEntry, shareAsPost = false) => {
    setLogVisitDraft({ visitId: entry.id, parkCode: entry.park_code, ...(shareAsPost ? { shareAsPost: true } : {}) });
    setLogVisitOpen(true);
    setSelected(null);
  }, []);

  // ── Refresh after edit / post ──
  const refreshEntries = useCallback(() => {
    fetch("/api/visits")
      .then(r => r.ok ? r.json() : [])
      .then((data: JournalEntry[]) => setEntries(data.filter(e => !e.is_bucket_list && e.visited_date)))
      .catch(() => {});
  }, []);

  // ── Delete handler ──
  const handleDelete = useCallback(async () => {
    if (!selected) return;
    await fetch(`/api/visits?park_code=${selected.park_code}`, { method: "DELETE" });
    setEntries(prev => prev.filter(e => e.id !== selected.id));
    setSelected(null);
  }, [selected]);

  const SORT_LABELS: Record<string, string> = { newest: "Newest visits first", oldest: "Oldest visits first", logged: "Date logged", rating: "Highest rated" };

  return (
    <DesktopShell>
      <div style={{ padding: "28px 32px 32px", height: "100%", display: "flex", flexDirection: "column", overflowY: "auto" }}>

        {/* ── Header ── */}
        <div style={{ marginBottom: 22 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)", marginBottom: 2 }}>Your passport</div>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 32, color: "var(--ink)", letterSpacing: -0.7, lineHeight: 1 }}>Journal</div>
              {!loading && (
                <div style={{ fontSize: 13.5, color: "var(--ink-mute)", marginTop: 6 }}>
                  <strong style={{ color: "var(--ink)", fontWeight: 700 }}>{entries.length}</strong> {entries.length === 1 ? "visit" : "visits"}
                  {totalPhotos > 0 && <> · <strong style={{ color: "var(--ink)", fontWeight: 700 }}>{totalPhotos}</strong> {totalPhotos === 1 ? "photo" : "photos"}</>}
                  {years.length > 0 && <> · spanning <strong style={{ color: "var(--ink)", fontWeight: 700 }}>{years.length}</strong> {years.length === 1 ? "year" : "years"}</>}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Filter bar ── */}
        {entries.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
            <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 11, padding: "8px 12px" }}>
              <Search style={{ width: 14, height: 14, color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search parks, titles, notes…"
                style={{ flex: 1, border: 0, outline: "none", background: "transparent", fontSize: 13.5, color: "var(--ink)", fontFamily: "inherit" }}
              />
              {query && (
                <button onClick={() => setQuery("")} style={{ background: "none", border: 0, cursor: "pointer", padding: 0, lineHeight: 0, color: "var(--ink-mute)" }}>
                  <X style={{ width: 12, height: 12 }} strokeWidth={2.4} />
                </button>
              )}
            </div>

            {years.length > 1 && (
              <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                {[null, ...years].map(y => (
                  <button key={y ?? "all"} onClick={() => setYearFilter(y)} style={{ padding: "7px 11px", borderRadius: 9, border: `0.5px solid ${yearFilter === y ? "var(--primary)" : "var(--hairline)"}`, background: yearFilter === y ? "var(--primary)" : "var(--surface)", color: yearFilter === y ? "#FFFBF1" : "var(--ink-soft)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                    {y ?? "All"}
                  </button>
                ))}
              </div>
            )}

            <div ref={sortRef} style={{ position: "relative", flexShrink: 0 }}>
              <button
                onClick={() => setSortOpen(o => !o)}
                style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 9, border: "0.5px solid var(--hairline)", background: "var(--surface)", cursor: "pointer", fontSize: 12.5, color: "var(--ink-soft)", fontWeight: 600, fontFamily: "inherit" }}
              >
                <SlidersHorizontal style={{ width: 13, height: 13 }} strokeWidth={2} />
                {SORT_LABELS[sortBy]}
              </button>
              {sortOpen && (
                <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 10, overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,0.18)", zIndex: 50, minWidth: 160 }}>
                  {(["newest", "oldest", "logged", "rating"] as const).map(s => (
                    <button key={s} onClick={() => { setSortBy(s); setSortOpen(false); }} style={{ width: "100%", padding: "9px 14px", border: 0, background: sortBy === s ? "rgba(31,61,46,0.07)" : "transparent", color: sortBy === s ? "var(--primary)" : "var(--ink)", fontWeight: sortBy === s ? 700 : 500, fontSize: 12.5, cursor: "pointer", textAlign: "left", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      {SORT_LABELS[s]}
                      {sortBy === s && <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--primary)", flexShrink: 0 }} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Loading ── */}
        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{ height: 88, borderRadius: 14, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", opacity: 1 - i * 0.15 }} />
            ))}
          </div>
        )}

        {/* ── Entry grid ── */}
        {!loading && filtered.length === 0 && <EmptyState filtered={!!query || !!yearFilter} />}

        {!loading && filtered.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 10 }}>
            {filtered.map(entry => (
              <EntryCard
                key={entry.id}
                entry={entry}
                selected={selected?.id === entry.id}
                showLogged={sortBy === "logged"}
                onClick={() => setSelected(selected?.id === entry.id ? null : entry)}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Detail overlay ── */}
      {selected && (
        <EntryDetail
          entry={selected}
          onClose={() => setSelected(null)}
          onEdit={() => openEdit(selected)}
          onShare={() => openEdit(selected, true)}
          onDelete={handleDelete}
        />
      )}

      {/* ── Log / edit modal ── */}
      <LogVisitModal
        open={logVisitOpen}
        onClose={() => { setLogVisitOpen(false); setLogVisitDraft(undefined); }}
        onPosted={refreshEntries}
        initialDraft={logVisitDraft}
        editMode={!!logVisitDraft}
      />
    </DesktopShell>
  );
}
