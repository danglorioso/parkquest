"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { Check, Pencil, Search, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SearchPalette } from "@/components/SearchPalette";
import { useToast } from "@/components/ToastProvider";
import { statesLabel } from "@/lib/stateNames";
import { getDefaultVisibility } from "@/lib/settings";
import { npsSized } from "@/components/explore/format";
import { badgeOutcome, showMoment } from "@/lib/moments.client";
import {
  CharCount, CROWD_LABELS, DateRow, DIFF_LABELS, Field, HALF_LABELS, MAX_PHOTOS, MonthCalendar, PhotoGrid, Question,
  RETURN_OPTS, ReturnRow, ScaleSlider, SectionTitle, StarRating, Switch, VisibilityPicker, WeatherGrid,
  fmtDay, stripTime, textField, type Visibility,
} from "@/components/log/fields";
import { ActivityPicker, ALL_ACTIVITIES, CompanionPicker, matchActivities } from "@/components/log/pickers";
import { draftAge, primaryBtn, usePastTrips, type PastPark } from "@/components/log/PastTrips";
import { deleteDraft as removeDraft, getDrafts, onDraftsChanged, saveDraft, syncDrafts, type CachedDraft, type VisitDraftData } from "@/lib/drafts.client";

// Log a visit on the web (v2.1 redesign, session 37), the app's sheet
// (apps/mobile/app/(modals)/log-visit.tsx) as a fixed-size Dialog:
// - "Add past trips" / "Log one visit" under the header. The sidebar's Log a
//   visit opens Add past trips (the app's +); a park, an edit or a draft
//   opens Log one visit.
// - Log one visit is one scrolling form: Saved drafts (N), the park and
//   dates, trip title, rating, difficulty, crowd, weather, would-return,
//   photos, the journal, the caption and who can see it. "Stamp my
//   passport" (or "Save changes") stays pinned at the bottom.
// - Editing a visit with no post yet (a stamp from Add past trips or
//   onboarding) can share it as a post.
// - Closing with picks asks Save as draft? / Discard / Keep editing (Discard
//   changes? when editing); an empty log closes without asking.
// - Logging shows the Stamped moment (and Badge earned), not a toast.

// ── Types ────────────────────────────────────────────────────────────────────

interface DateRange { start: Date | null; end: Date | null }

export interface VisitDraft {
  parkCode: string;
  dates: DateRange;
  /** false: only the month of the start date is known. */
  startExact?: boolean;
  endExact?: boolean;
  /** A past trip logged with just a year. */
  yearOnly?: boolean;
  title: string;
  rating: number;
  crowd: number;
  difficulty: number;
  weather: { conds: string[] };
  activities: string[];
  companions: string[]; // clerk_user_ids
  wouldReturn: string | null;
  highlight: string;
  notes: string;
  /** The first is the cover. */
  photos: string[];
  /** Kept for older callers; the first photo is the cover. */
  cover: string | null;
  visibility: Visibility;
  caption: string;
  /** Editing: the visit, and its post if it has one. */
  visitId?: number;
  postId?: number | null;
  /** Editing a visit with no post: share it as one when saving. */
  shareAsPost?: boolean;
  /** From a draft saved in the app: its hike and companions' names, kept so saving here doesn't drop them. */
  appOnly?: Pick<VisitDraftData, "hikeSource" | "distanceMeters" | "durationSeconds" | "elevationGainMeters" | "routePolyline" | "companionObjs">;
}

interface ParkData extends PastPark { image_url?: string | null }

interface VisitDetail {
  id: number; park_code: string; visited_date: string | null; end_date: string | null;
  visited_date_exact: boolean | null; end_date_exact: boolean | null; visited_date_precision?: "day" | "month" | "year";
  rating: number | null; crowd: number | null; difficulty: number | null; weather_conditions: string[] | null;
  activities: string[] | null; companions: string[] | null; would_return: string | null; highlight: string | null;
  title: string | null; notes: string | null; photos: string[] | null; cover_photo: string | null; visibility: string | null;
  post_id?: number | null;
}

// ── Drafts ───────────────────────────────────────────────────────────────────
// Each account's own, kept on the server and shared with the app
// (lib/drafts.client.ts, design v2.1.1 §2.1.1.2), as VisitDraftData.

interface SavedDraft {
  id: string;
  savedAt: string;
  parkName?: string;
  draft: VisitDraft;
}

function blankDraft(): VisitDraft {
  const dv = getDefaultVisibility();
  return {
    parkCode: "", dates: { start: null, end: null }, startExact: true, endExact: true, yearOnly: false, title: "",
    rating: 0, crowd: 0, difficulty: 0, weather: { conds: [] }, activities: [], companions: [], wouldReturn: null,
    highlight: "", notes: "", photos: [], cover: null, visibility: (dv.charAt(0).toUpperCase() + dv.slice(1)) as Visibility, caption: "",
  };
}

function hasContent(d: VisitDraft) {
  return !!(d.parkCode || d.title || d.notes || d.highlight || d.caption || d.activities.length || d.photos.length
    || d.rating || d.crowd || d.difficulty || d.weather.conds.length || d.wouldReturn || d.companions.length || d.dates.start);
}

const APP_ONLY = ["hikeSource", "distanceMeters", "durationSeconds", "elevationGainMeters", "routePolyline", "companionObjs"] as const;

function draftToData(d: VisitDraft): VisitDraftData {
  return {
    ...d.appOnly,
    parkCode: d.parkCode, startDate: d.dates.start?.toISOString() ?? null, endDate: d.dates.end?.toISOString() ?? null,
    startDateExact: d.startExact !== false, endDateExact: d.endExact !== false, startYearOnly: !!d.yearOnly,
    shareAsPost: d.shareAsPost, title: d.title, rating: d.rating, crowd: d.crowd, difficulty: d.difficulty,
    weather: d.weather.conds, activities: d.activities, companions: d.companions,
    wouldReturn: (d.wouldReturn ?? null) as VisitDraftData["wouldReturn"], highlight: d.highlight, notes: d.notes,
    photos: d.photos, visibility: d.visibility, caption: d.caption,
  };
}

function savedFromEntry(e: CachedDraft): SavedDraft {
  const data = e.draft as VisitDraftData;
  const blank = blankDraft();
  const appOnly = Object.fromEntries(APP_ONLY.filter(k => data[k] != null).map(k => [k, data[k]]));
  // Photos the app saved with no signal are files on that phone (file://), which a browser can't open.
  const webPhotos = (data.photos ?? []).filter(p => /^https?:/.test(p));
  return {
    id: e.id,
    savedAt: e.saved_at,
    parkName: e.park_name ?? undefined,
    draft: {
      ...blank,
      parkCode: data.parkCode ?? "",
      dates: { start: data.startDate ? new Date(data.startDate) : null, end: data.endDate ? new Date(data.endDate) : null },
      startExact: data.startDateExact ?? true, endExact: data.endDateExact ?? true, yearOnly: !!data.startYearOnly,
      title: data.title ?? "", rating: data.rating ?? 0, crowd: data.crowd ?? 0, difficulty: data.difficulty ?? 0,
      weather: { conds: data.weather ?? [] }, activities: data.activities ?? [], companions: data.companions ?? [],
      wouldReturn: data.wouldReturn ?? null, highlight: data.highlight ?? "", notes: data.notes ?? "",
      photos: webPhotos, cover: webPhotos[0] ?? null, visibility: data.visibility ?? blank.visibility,
      caption: data.caption ?? "", shareAsPost: data.shareAsPost,
      ...(e.edit_visit_id != null ? { visitId: e.edit_visit_id, postId: e.edit_post_id } : {}),
      ...(Object.keys(appOnly).length ? { appOnly } : {}),
    },
  };
}

const loadDrafts = (): SavedDraft[] => getDrafts("visit").map(savedFromEntry);

function upsertDraft(d: VisitDraft, parkName: string | undefined, id: string) {
  // Saving a sixth removes the oldest, and the server deletes its photos.
  saveDraft({
    id, kind: "visit", park_name: parkName ?? null,
    edit_visit_id: d.visitId ?? null, edit_post_id: d.visitId != null ? d.postId ?? null : null,
    draft: draftToData(d) as Record<string, unknown>,
  });
}

function deleteDraft(id: string) {
  removeDraft(id);
}

// Best effort: a failed cleanup only leaves an unused file.
function deletePhotos(urls: string[]) {
  if (!urls.length) return;
  fetch("/api/upload/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls }) }).catch(() => {});
}

/** A saved visit as the form's draft (the cover first). */
export function visitToDraft(v: VisitDetail): Partial<VisitDraft> {
  const photos = v.photos ?? [];
  const cover = v.cover_photo && photos.includes(v.cover_photo) ? v.cover_photo : photos[0] ?? null;
  return {
    visitId: v.id,
    postId: v.post_id ?? null,
    parkCode: v.park_code,
    dates: { start: v.visited_date ? new Date(v.visited_date) : null, end: v.end_date ? new Date(v.end_date) : null },
    startExact: v.visited_date_precision ? v.visited_date_precision === "day" : v.visited_date_exact !== false,
    endExact: v.end_date_exact !== false,
    yearOnly: v.visited_date_precision === "year",
    title: v.title ?? "",
    rating: v.rating ?? 0,
    crowd: v.crowd ?? 0,
    difficulty: v.difficulty ?? 0,
    weather: { conds: v.weather_conditions ?? [] },
    activities: v.activities ?? [],
    companions: v.companions ?? [],
    wouldReturn: v.would_return ?? null,
    highlight: v.highlight ?? "",
    notes: v.notes ?? "",
    photos: cover ? [cover, ...photos.filter(p => p !== cover)] : photos,
    cover,
    visibility: (v.visibility ? v.visibility.charAt(0).toUpperCase() + v.visibility.slice(1) : "Private") as Visibility,
    caption: "",
    shareAsPost: v.post_id == null ? false : undefined,
  };
}

// ── Main dialog ──────────────────────────────────────────────────────────────

type SetFn = <K extends keyof VisitDraft>(k: K, v: VisitDraft[K]) => void;

interface LogVisitModalProps {
  open: boolean;
  onClose: () => void;
  onPosted?: () => void;
  /** A park to log, or (with editMode) the visit to edit: its visitId, or at least its parkCode. */
  initialDraft?: Partial<VisitDraft>;
  editMode?: boolean;
}

export function LogVisitModal({ open, onClose, onPosted, initialDraft, editMode = false }: LogVisitModalProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<"one" | "past">("one");
  const [draft, setDraft] = useState<VisitDraft>(blankDraft);
  const [parks, setParks] = useState<ParkData[]>([]);
  const [saved, setSaved] = useState<SavedDraft[]>([]);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState<"start" | "end" | null>(null);
  const [prompt, setPrompt] = useState<"save" | "discard" | null>(null);
  const [npsNames, setNpsNames] = useState<{ code: string; names: string[] } | null>(null);
  const [draftId, setDraftId] = useState("");
  const snapshot = useRef("");
  // Photos already saved on the visit being edited: kept until the edit is saved.
  const originalPhotos = useRef<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  // A restored draft of an edit still updates that visit.
  const editing = editMode || draft.visitId != null;

  const set: SetFn = useCallback((k, v) => setDraft(d => ({ ...d, [k]: v })), []);

  // Fresh on every open: a park or a draft opens Log one visit; otherwise Add past trips (the app's +).
  useEffect(() => {
    if (!open) return;
    setDraftId(`draft-${Date.now()}`);
    setSaved(loadDrafts());
    syncDrafts();
    setPrompt(null);
    setDateOpen(null);
    setMode(editMode || initialDraft?.parkCode ? "one" : "past");
    const start = { ...blankDraft(), ...initialDraft };
    setDraft(start);
    snapshot.current = JSON.stringify(start);
    originalPhotos.current = new Set();
    if (!editMode) return;
    // Editing: load the whole visit (callers may only know its park), so nothing is lost on save.
    let cancelled = false;
    setLoadingEdit(true);
    (async () => {
      try {
        let id = initialDraft?.visitId;
        if (!id && initialDraft?.parkCode) {
          const rows: { id: number; park_code: string; is_bucket_list: boolean; visited_date: string | null }[] =
            await fetch("/api/visits").then(r => (r.ok ? r.json() : []));
          id = rows.find(v => v.park_code === initialDraft.parkCode && !v.is_bucket_list && v.visited_date)?.id;
        }
        if (!id) return;
        const v: VisitDetail = await fetch(`/api/visits/${id}`).then(r => { if (!r.ok) throw new Error(); return r.json(); });
        if (cancelled) return;
        const loaded = { ...blankDraft(), ...visitToDraft(v) };
        originalPhotos.current = new Set(loaded.photos);
        setDraft(loaded);
        snapshot.current = JSON.stringify(loaded);
      } catch {
        if (!cancelled) toast("Couldn't load this visit", "error");
      } finally {
        if (!cancelled) setLoadingEdit(false);
      }
    })();
    return () => { cancelled = true; };
  // Each open starts from the props it was opened with.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The list follows drafts from the server (the app, another tab) while open.
  useEffect(() => {
    if (!open) return;
    return onDraftsChanged(() => setSaved(loadDrafts()));
  }, [open]);

  useEffect(() => {
    if (!open || parks.length) return;
    fetch("/api/parks").then(r => (r.ok ? r.json() : [])).then(setParks).catch(() => {});
  }, [open, parks.length]);

  // The park's own activities (from NPS) narrow the activity chips.
  useEffect(() => {
    const code = draft.parkCode;
    if (!code || npsNames?.code === code) return;
    let cancelled = false;
    fetch(`/api/parks/${code}/nps`)
      .then(r => (r.ok ? r.json() : null))
      .then((d: { activities?: string[] } | null) => { if (!cancelled) setNpsNames({ code, names: d?.activities ?? [] }); })
      .catch(() => { if (!cancelled) setNpsNames({ code, names: [] }); });
    return () => { cancelled = true; };
  }, [draft.parkCode, npsNames?.code]);

  const park = parks.find(p => p.park_code === draft.parkCode);
  const activities = (() => {
    if (!npsNames || npsNames.code !== draft.parkCode) return ALL_ACTIVITIES;
    const m = matchActivities(npsNames.names);
    return m.length ? m : ALL_ACTIVITIES;
  })();

  const close = useCallback(() => {
    setPrompt(null);
    onClose();
  }, [onClose]);

  const past = usePastTrips({ open, parks, onDone: () => { onPosted?.(); close(); } });

  // Uploaded in this session and not kept anywhere: delete when leaving without saving.
  const dropNewPhotos = () => deletePhotos(draft.photos.filter(p => !originalPhotos.current.has(p)));

  const requestClose = () => {
    if (submitting) return;
    if (mode === "past") { if (past.dirty) setPrompt("save"); else close(); return; }
    if (editing) { if (JSON.stringify(draft) !== snapshot.current) setPrompt("discard"); else close(); return; }
    if (hasContent(draft)) setPrompt("save"); else close();
  };

  const saveAsDraft = () => {
    if (mode === "past") past.saveDraft();
    else upsertDraft(draft, park?.name, draftId);
    toast("Saved as a draft");
    close();
  };

  const discard = () => {
    if (mode === "past") past.discardDraft();
    // A restored draft of an edit goes too, like in the app; editing a visit directly has no draft.
    else { dropNewPhotos(); if (!editMode) deleteDraft(draftId); }
    close();
  };

  const restore = (sd: SavedDraft) => {
    setDraft({ ...blankDraft(), ...sd.draft });
    setDraftId(sd.id);
    // A draft of an edit: the visit's own photos stay if it's discarded. Until
    // they've loaded, every photo in the draft counts as the visit's.
    const visitId = sd.draft.visitId;
    originalPhotos.current = new Set(visitId != null ? sd.draft.photos : []);
    if (visitId != null) {
      fetch(`/api/visits/${visitId}`)
        .then(r => (r.ok ? r.json() : null))
        .then((v: VisitDetail | null) => { if (v) originalPhotos.current = new Set(v.photos ?? []); })
        .catch(() => {});
    }
    scrollRef.current?.scrollTo({ top: 0 });
    toast("Draft restored");
  };

  const removeSaved = (sd: SavedDraft) => {
    // A draft of an edit lists the visit's own photos too: those stay.
    if (sd.draft.visitId == null) deletePhotos(sd.draft.photos);
    deleteDraft(sd.id);
    setSaved(s => s.filter(x => x.id !== sd.id));
  };

  const canSave = !!draft.parkCode && !!draft.dates.start;
  // A private stamp's post shows only in your own feed (v2.1.1 §2.1.1.5).
  const sharingNow = editing && draft.visitId != null && draft.postId == null && !!draft.shareAsPost;

  const visitBody = () => ({
    park_code: draft.parkCode,
    visited_date: draft.dates.start!.toISOString(),
    end_date: draft.dates.end?.toISOString() ?? null,
    visited_date_exact: draft.yearOnly ? false : draft.startExact !== false,
    visited_date_precision: draft.yearOnly ? "year" : null,
    end_date_exact: draft.dates.end ? draft.endExact !== false : true,
    rating: draft.rating > 0 ? draft.rating : null,
    crowd: draft.crowd > 0 ? draft.crowd : null,
    difficulty: draft.difficulty > 0 ? draft.difficulty : null,
    weather_conditions: draft.weather.conds.length ? draft.weather.conds : null,
    activities: draft.activities.length ? draft.activities : null,
    companions: draft.companions.length ? draft.companions : null,
    would_return: draft.wouldReturn ?? null,
    highlight: draft.highlight || null,
    title: draft.title || null,
    notes: draft.notes || null,
    photos: draft.photos.length ? draft.photos : null,
    cover_photo: draft.photos[0] ?? null,
    visibility: draft.visibility.toLowerCase(),
    // A hike from a draft saved in the app.
    ...(draft.appOnly?.hikeSource ? {
      distance_meters: draft.appOnly.distanceMeters ?? null,
      duration_seconds: draft.appOnly.durationSeconds ?? null,
      elevation_gain_meters: draft.appOnly.elevationGainMeters ?? null,
      route_polyline: draft.appOnly.routePolyline ?? null,
      external_source: draft.appOnly.hikeSource,
    } : {}),
  });

  const submit = async () => {
    if (!canSave || submitting || uploading) return;
    setSubmitting(true);
    const json = (body: unknown) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      if (draft.visitId != null) {
        const res = await fetch(`/api/visits/${draft.visitId}`, { method: "PATCH", ...json(visitBody()) });
        if (res.status === 409) { toast("You already have a visit for that park. Edit that one instead.", "error"); return; }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (draft.postId != null) {
          await fetch(`/api/posts/${draft.postId}`, { method: "PATCH", ...json({ caption: draft.caption || null, photos: draft.photos.length ? draft.photos : null, park_code: draft.parkCode }) });
        } else if (sharingNow) {
          // A past trip written up as a post: the feed puts it on top, marked with the trip's date.
          await fetch("/api/posts", { method: "POST", ...json({ caption: draft.caption || null, photos: draft.photos.length ? draft.photos : null, park_code: draft.parkCode, visit_id: draft.visitId }) });
        }
        deletePhotos([...originalPhotos.current].filter(p => !draft.photos.includes(p)));
        deleteDraft(draftId);
        toast(sharingNow ? "Shared as a post" : "Visit updated");
        onPosted?.();
        close();
        // An edit can earn a badge too.
        badgeOutcome().then(o => { if (o.badges.length) showMoment({ kind: "badge", badges: o.badges }); });
        return;
      }

      const res = await fetch("/api/visits", { method: "POST", ...json(visitBody()) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { visit, message } = await res.json() as { visit?: { id: number }; message?: string };
      // Private visits get a post too: it inherits the visit's visibility, so it
      // shows only in your own feed, Journal and park page (v2.1.1 §2.1.1.5).
      if (visit?.id) {
        await fetch("/api/posts", { method: "POST", ...json({ caption: draft.caption || null, photos: draft.photos.length ? draft.photos : null, park_code: draft.parkCode, visit_id: visit.id }) });
      }
      deleteDraft(draftId);
      const outcome = await badgeOutcome();
      onPosted?.();
      close();
      // The Stamped moment replaces the old toast. Its new tick is only for a first visit to a National Park.
      showMoment({
        kind: "stamped",
        parks: [{ park_code: draft.parkCode, name: park?.name ?? draft.parkCode, states: park?.states ?? "", is_national_park: park?.is_national_park }],
        date: { iso: draft.dates.start!.toISOString(), precision: draft.yearOnly ? "year" : draft.startExact === false ? "month" : "day" },
        npVisited: outcome.npVisited,
        npTotal: outcome.npTotal,
        newNp: message !== "Visit updated" && park?.is_national_park ? 1 : 0,
        badges: outcome.badges,
      });
    } catch {
      // Nothing is lost: it's kept as a draft (an edit's draft still updates that visit when restored).
      upsertDraft(draft, park?.name, draftId);
      toast("Couldn't save. It's kept as a draft.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const visibleDrafts = editing ? [] : saved.filter(sd => sd.id !== draftId);
  const days = draft.dates.start && draft.dates.end ? Math.round((stripTime(draft.dates.end) - stripTime(draft.dates.start)) / 86400000) + 1 : 0;
  const r = draft.rating;
  const startLabel = draft.dates.start
    ? draft.yearOnly ? String(draft.dates.start.getFullYear()) : fmtDay(draft.dates.start, draft.startExact !== false)
    : null;

  const kicker = mode === "past" ? past.kicker : editing ? "Edit visit" : "Log one visit";
  const title = mode === "past" ? past.title : "How was it?";

  const oneVisit = loadingEdit ? (
    <div style={{ padding: "80px 0", textAlign: "center", fontSize: 14, color: "var(--ink-mute)" }}>Loading your visit…</div>
  ) : (
    <>
      {visibleDrafts.length > 0 && (
        <div style={{ borderRadius: 14, padding: "11px 14px", marginBottom: 26, background: "color-mix(in srgb, var(--primary) 7%, transparent)", border: "0.5px solid color-mix(in srgb, var(--primary) 20%, transparent)" }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--ink)" }}>Saved drafts ({visibleDrafts.length})</div>
          {visibleDrafts.map((sd, i) => (
            <div key={sd.id} style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 8, marginTop: i ? 8 : 0, borderTop: i ? "0.5px solid color-mix(in srgb, var(--primary) 20%, transparent)" : "none" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: "var(--ink-soft)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {sd.parkName ?? "No park selected"}{sd.draft.title ? ` · ${sd.draft.title}` : ""}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-mute)" }}>{draftAge(sd.savedAt)}</div>
              </div>
              <button type="button" onClick={() => restore(sd)} style={{ padding: "7px 14px", borderRadius: 14, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, color: "#FFFBF1", background: "var(--primary)" }}>Restore</button>
              <button type="button" aria-label="Delete draft" onClick={() => removeSaved(sd)} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", display: "flex", padding: 4 }}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
      )}

      <SectionTitle>Where &amp; when</SectionTitle>
      <Field title="Park" tag="required" mb={28}>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="pq-press"
          style={{
            position: "relative", width: "100%", minHeight: 76, borderRadius: 16, overflow: "hidden", cursor: "pointer", textAlign: "left", fontFamily: "inherit", padding: 16,
            background: park ? "var(--primary-deep, #2C5240)" : "var(--surface-alt)", border: park ? "none" : "1.5px dashed var(--hairline)",
          }}
        >
          {park && npsSized(park.image_url, 1200) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={npsSized(park.image_url, 1200)!} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          )}
          {park && <span style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(0,0,0,0.6), rgba(0,0,0,0.16))" }} />}
          {park ? (
            <span style={{ position: "relative", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 19, fontWeight: 800, letterSpacing: -0.3, color: "#FFFBF1" }}>{park.name}</span>
                <span style={{ display: "block", fontSize: 13, color: "rgba(255,251,241,0.8)", marginTop: 1 }}>{statesLabel(park.states, 30)}</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "rgba(255,251,241,0.92)", color: "#1B1A16", padding: "5px 10px", borderRadius: 100, fontSize: 13, fontWeight: 700 }}>
                <Pencil size={11} strokeWidth={2.4} /> Change
              </span>
            </span>
          ) : (
            <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ width: 44, height: 44, borderRadius: 12, background: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Search size={20} color="#FFFBF1" />
              </span>
              <span>
                <span style={{ display: "block", fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>Select a park</span>
                <span style={{ display: "block", fontSize: 13, color: "var(--ink-mute)", marginTop: 2 }}>Search national parks and more</span>
              </span>
            </span>
          )}
        </button>
      </Field>

      {/* Everything else waits for a park. */}
      <div style={{ opacity: park || draft.parkCode ? 1 : 0.35, pointerEvents: park || draft.parkCode ? "auto" : "none", transition: "opacity 220ms" }}>
        <Field title="Dates" tag="required" mb={28}>
          <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 16 }}>
            <DateRow
              icon="start" label="Start" value={startLabel} placeholder="Select"
              open={dateOpen === "start"} onOpenChange={o => setDateOpen(o ? "start" : null)}
            >
              <MonthCalendar
                value={draft.dates.start} precision={draft.yearOnly ? "year" : draft.startExact === false ? "month" : "day"} max={new Date()}
                onPick={(d, precision) => {
                  setDraft(x => ({
                    ...x, startExact: precision === "day", yearOnly: precision === "year",
                    // Keep the range valid: an end before the new start is dropped, and any end after just a year.
                    dates: { start: d, end: precision === "year" || x.dates.end && stripTime(x.dates.end) < stripTime(d) ? null : x.dates.end },
                  }));
                  setDateOpen(null);
                }}
              />
            </DateRow>
            <DateRow
              icon="end" label="End" last disabled={!draft.dates.start || draft.yearOnly}
              value={draft.dates.end ? fmtDay(draft.dates.end, draft.endExact !== false) : null} placeholder="Optional"
              onClear={() => set("dates", { ...draft.dates, end: null })}
              open={dateOpen === "end"} onOpenChange={o => setDateOpen(o ? "end" : null)}
            >
              <MonthCalendar
                value={draft.dates.end} precision={draft.endExact === false ? "month" : "day"} allowYear={false} min={draft.dates.start} max={new Date()}
                onPick={(d, precision) => { setDraft(x => ({ ...x, endExact: precision === "day", dates: { ...x.dates, end: d } })); setDateOpen(null); }}
              />
            </DateRow>
          </div>
          {days > 1 && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--accent)", marginTop: 6 }}>{days} day trip</div>}
        </Field>

        <Field title="Trip title" mb={30}>
          <input value={draft.title} onChange={e => set("title", e.target.value.slice(0, 80))} placeholder="Give this trip a name" style={textField} />
        </Field>

        <Question title="Your rating" value={r > 0 ? `${r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)} / 5 · ${HALF_LABELS[r]}` : "Click a star to rate"}>
          <StarRating value={r} onChange={v => set("rating", v)} />
        </Question>
        <Question title="How tough was the trail?" value={draft.difficulty ? DIFF_LABELS[draft.difficulty - 1] : "Drag or click to set"}>
          <ScaleSlider value={draft.difficulty} onChange={v => set("difficulty", v)} labels={DIFF_LABELS} color="var(--visited)" />
        </Question>
        <Question title="How crowded was it?" value={draft.crowd ? CROWD_LABELS[draft.crowd - 1] : "Drag or click to set"}>
          <ScaleSlider value={draft.crowd} onChange={v => set("crowd", v)} labels={CROWD_LABELS} color="var(--bucket)" />
        </Question>
        <Question title="What was the weather like?" value={draft.weather.conds.length ? `${draft.weather.conds.length} selected` : "Pick all that apply"}>
          <WeatherGrid value={draft.weather.conds} onChange={v => set("weather", { conds: v })} />
        </Question>
        <Question title="Would you go back?" value={RETURN_OPTS.find(o => o.id === draft.wouldReturn)?.label ?? "Pick one"}>
          <ReturnRow value={draft.wouldReturn} onChange={v => set("wouldReturn", v)} />
        </Question>

        <div style={{ marginBottom: 30 }}>
          <SectionTitle>Add your photos</SectionTitle>
          <p style={{ fontSize: 14, color: "var(--ink-mute)", margin: "-10px 0 16px" }}>
            {draft.photos.length ? `${draft.photos.length} of ${MAX_PHOTOS}. Drag to reorder; the first is the cover.` : "Pick your best shots to show off the trip"}
          </p>
          <PhotoGrid
            photos={draft.photos}
            onAdd={urls => setDraft(x => ({ ...x, photos: [...x.photos, ...urls].slice(0, MAX_PHOTOS) }))}
            onRemove={url => {
              setDraft(x => ({ ...x, photos: x.photos.filter(p => p !== url) }));
              // Only this session's uploads go now; a saved visit's photos stay until the edit is saved.
              if (!originalPhotos.current.has(url)) deletePhotos([url]);
            }}
            onReorder={next => set("photos", next)}
            onUploadingChange={setUploading}
          />
        </div>

        <div style={{ marginBottom: 30 }}>
          <SectionTitle>Journal</SectionTitle>
          <Field title="Highlight">
            <input value={draft.highlight} onChange={e => set("highlight", e.target.value.slice(0, 90))} placeholder="The one moment you'll remember…" style={textField} />
            <CharCount n={draft.highlight.length} max={90} />
          </Field>
          <Field title="Who came along?">
            <CompanionPicker value={draft.companions} onChange={v => set("companions", v)} />
          </Field>
          <Field title="Notes">
            <textarea value={draft.notes} onChange={e => set("notes", e.target.value.slice(0, 2000))} placeholder="What did you see, hear, feel?" rows={5} style={{ ...textField, resize: "vertical", lineHeight: 1.5, fontWeight: 500 }} />
            <CharCount n={draft.notes.length} max={2000} />
          </Field>
          <Field title="Activities" mb={0}>
            <ActivityPicker value={draft.activities} onChange={v => set("activities", v)} options={activities} npsActivityNames={npsNames?.names ?? []} />
          </Field>
        </div>

        {/* A stamp with no post yet: sharing it is a choice, and the caption only matters once it's on. */}
        {editing && draft.postId == null && draft.visitId != null && (
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)", marginBottom: 24 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>Share as a post</div>
              <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--ink-mute)", marginTop: 2 }}>
                {draft.visibility === "Private"
                  ? "Only you will see it, in your own feed. Pick Friends or Public below to share it."
                  : "With your photos and a caption. It goes to the top of friends' feeds, marked with the trip's date."}
              </div>
            </div>
            <Switch checked={!!draft.shareAsPost} onChange={v => set("shareAsPost", v)} label="Share as a post" />
          </div>
        )}
        {(!editing || draft.postId != null || draft.shareAsPost) && (
          <Field title="Add a caption">
            <textarea value={draft.caption} onChange={e => set("caption", e.target.value.replace(/\n/g, "").slice(0, 500))} placeholder="Share what made this trip special…" rows={3} style={{ ...textField, resize: "vertical", lineHeight: 1.5, fontWeight: 500 }} />
            <CharCount n={draft.caption.length} max={500} />
          </Field>
        )}
        <Field title="Who can see this?" mb={8}>
          <VisibilityPicker value={draft.visibility} onChange={v => set("visibility", v)} />
        </Field>
      </div>
    </>
  );

  const oneFooter = (
    <button type="button" disabled={!canSave || submitting || uploading} onClick={submit} style={primaryBtn(canSave && !uploading)}>
      {!submitting && canSave && !uploading && <Check size={19} strokeWidth={2.6} />}
      {submitting ? "Saving…"
        : uploading ? "Uploading photos…"
        : editing ? (sharingNow ? "Save and share" : "Save changes")
        : canSave ? "Stamp my passport" : "Pick a park and a date"}
    </button>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={o => { if (!o) requestClose(); }}>
        <DialogContent
          showCloseButton={false}
          className="flex flex-col gap-0 overflow-hidden rounded-[26px] border-[var(--hairline)] bg-[var(--bg)] p-0 sm:max-w-[640px]"
          style={{ height: "min(860px, calc(100vh - 48px))" }}
        >
          <style>{`.pq-press { transition: transform 120ms ease } .pq-press:active { transform: scale(0.97) }`}</style>
          {/* Header */}
          <div style={{ padding: "22px 24px 14px", borderBottom: "0.5px solid var(--hairline)", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)", marginBottom: 3 }}>{kicker}</div>
                <DialogTitle style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.6, color: "var(--ink)", margin: 0 }}>{title}</DialogTitle>
                <DialogDescription className="sr-only">Log a visit to a park, or add past trips.</DialogDescription>
              </div>
              <button type="button" aria-label="Close" onClick={requestClose} style={{ width: 38, height: 38, borderRadius: 19, flexShrink: 0, cursor: "pointer", border: "0.5px solid var(--hairline)", background: "var(--surface)", color: "var(--ink-soft)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <X size={18} strokeWidth={2.2} />
              </button>
            </div>
            {!editing && (
              <div role="tablist" style={{ display: "flex", padding: 3, borderRadius: 13, background: "var(--surface-alt)", marginTop: 14 }}>
                {([["past", "Add past trips"], ["one", "Log one visit"]] as const).map(([k, label]) => {
                  const on = mode === k;
                  return (
                    <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { setMode(k); scrollRef.current?.scrollTo({ top: 0 }); }} style={{
                      flex: 1, height: 34, borderRadius: 10, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: on ? 700 : 600,
                      color: on ? "var(--ink)" : "var(--ink-soft)", background: on ? "var(--surface)" : "transparent", boxShadow: on ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
                    }}>{label}</button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Body */}
          <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: `22px 24px ${mode === "past" && past.step === 2 ? 186 : 110}px` }}>
            {mode === "past" ? past.content : oneVisit}
          </div>

          {/* The button stays at the bottom, over a fade. */}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, pointerEvents: "none" }}>
            <div style={{ height: 28, background: "linear-gradient(color-mix(in srgb, var(--bg) 0%, transparent), var(--bg))" }} />
            <div style={{ padding: "0 24px 20px", background: "var(--bg)", pointerEvents: "auto" }}>
              {mode === "past" ? past.footer : oneFooter}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <SearchPalette
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        parksOnly
        title="Pick a park"
        onPickPark={code => { set("parkCode", code); setPickerOpen(false); }}
      />

      {/* Save as draft? / Discard changes? */}
      <AlertDialogPrimitive.Root open={prompt !== null} onOpenChange={o => { if (!o) setPrompt(null); }}>
        <AlertDialogPrimitive.Portal>
          <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <AlertDialogPrimitive.Content
            className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-32px)] max-w-[360px] -translate-x-1/2 -translate-y-1/2 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
            style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 22, padding: "22px 22px 18px", boxShadow: "0 24px 60px rgba(0,0,0,0.25)" }}
          >
            <AlertDialogPrimitive.Title style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)", margin: 0 }}>
              {prompt === "discard" ? "Discard changes?" : "Save as draft?"}
            </AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "6px 0 0" }}>
              {prompt === "discard" ? "Your edits won't be saved." : "Pick up where you left off next time."}
            </AlertDialogPrimitive.Description>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 18 }}>
              {prompt === "save" && (
                <AlertDialogPrimitive.Action onClick={saveAsDraft} style={promptBtn("primary")}>Save draft</AlertDialogPrimitive.Action>
              )}
              <AlertDialogPrimitive.Action onClick={discard} style={promptBtn("danger")}>Discard</AlertDialogPrimitive.Action>
              <AlertDialogPrimitive.Cancel style={promptBtn("plain")}>Keep editing</AlertDialogPrimitive.Cancel>
            </div>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Portal>
      </AlertDialogPrimitive.Root>
    </>
  );
}

const promptBtn = (kind: "primary" | "danger" | "plain"): React.CSSProperties => ({
  height: 44, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700,
  border: kind === "plain" ? "0.5px solid var(--hairline)" : "none",
  background: kind === "primary" ? "var(--primary)" : kind === "danger" ? "color-mix(in srgb, #E5484D 12%, transparent)" : "var(--bg)",
  color: kind === "primary" ? "#FFFBF1" : kind === "danger" ? "#E5484D" : "var(--ink)",
});
