"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, Check, ChevronRight, Globe, Lock, Search, Trash2, Users, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/components/ToastProvider";
import { fullStateName } from "@/lib/stateNames";
import { getDefaultVisibility, type DefaultVisibility } from "@/lib/settings";
import { npsSized, shortPark } from "@/components/explore/format";
import { badgeOutcome, showMoment } from "@/lib/moments.client";
import { MonthCalendar, fmtDay } from "@/components/log/fields";
import type { DatePrecision } from "@parkquest/types";
import { deleteDraft, getDrafts, onDraftsChanged, saveDraft as storeDraft, syncDrafts, type PastTripsDraftData } from "@/lib/drafts.client";

// Add past trips on the web (v2.1 redesign, session 37), the other mode of the
// Log a visit dialog, as in the app (apps/mobile/components/PastTrips.tsx):
// 1. "Where have you been?": a search field (every Park Area), saved drafts,
//    then every National Park you haven't logged to tick.
// 2. "Roughly when?": a year for each (this year back three, or Earlier), or
//    an exact date from the calendar.
// Who can see them is one choice for the whole batch, above the Stamp button,
// starting on your default. Then all of them are stamped at once, and no posts
// are made. Parks you've already logged aren't offered: logging one
// again would overwrite its visit.
//
// A hook, not a component: the dialog owns the header, the footer and the
// close prompt, and fills them in from what this returns.

export interface PastPark {
  park_code: string;
  name: string;
  states: string;
  image_url?: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

/** A year ("2023"), or a date from the calendar (a day, or a month and year). */
type PastDate = { kind: "year"; year: number } | { kind: "date"; date: string; exact: boolean };

interface PastDraft { id: string; savedAt: string; picked: string[]; dates: Record<string, PastDate>; visibility?: DefaultVisibility }

// Drafts belong to the signed-in account and are kept on the server, in one
// list with Log one visit's and the app's (lib/drafts.client.ts, design v2.1.1 §2.1.1.2).
function loadPastDrafts(): PastDraft[] {
  return getDrafts("past_trips").map(d => {
    const data = d.draft as Partial<PastTripsDraftData>;
    return { id: d.id, savedAt: d.saved_at, picked: data.picked ?? [], dates: data.dates ?? {}, visibility: data.visibility };
  });
}

export function draftAge(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

const newId = () => `past-${Date.now().toString(36)}`;

const VISIBILITY: { v: DefaultVisibility; label: string; Icon: typeof Lock }[] = [
  { v: "private", label: "Private", Icon: Lock },
  { v: "friends", label: "Friends", Icon: Users },
  { v: "public", label: "Public", Icon: Globe },
];

export function usePastTrips({ open, parks, onDone }: {
  open: boolean;
  parks: PastPark[];
  /** Called after the parks are stamped (the dialog closes). */
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [dates, setDates] = useState<Record<string, PastDate>>({});
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<PastDraft[]>([]);
  const [saving, setSaving] = useState(false);
  // Who can see the trips: your default from Settings until you pick here.
  const [defaultVis, setDefaultVis] = useState<DefaultVisibility>(getDefaultVisibility);
  const [pickedVis, setPickedVis] = useState<DefaultVisibility | undefined>();
  const visibility = pickedVis ?? defaultVis;
  const [query, setQuery] = useState("");
  // Whose calendar is open, and whether on a day, a month, or just a year.
  const [calendarFor, setCalendarFor] = useState<{ code: string; opensOn: DatePrecision } | null>(null);
  const [draftId, setDraftId] = useState(newId);

  // Fresh each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setStep(1); setPicked([]); setDates({}); setQuery(""); setCalendarFor(null);
    setDraftId(newId());
    setDefaultVis(getDefaultVisibility()); setPickedVis(undefined);
    setDrafts(loadPastDrafts());
    syncDrafts();
    fetch("/api/visits")
      .then(r => (r.ok ? r.json() : []))
      .then((rows: { park_code: string; is_bucket_list: boolean; visited_date: string | null }[]) =>
        setVisited(new Set(rows.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code))))
      .catch(() => {});
  }, [open]);

  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  // National Parks you haven't logged, plus any other Park Area added from search.
  const grid = useMemo(() => {
    const extra = picked.map(c => byCode.get(c)).filter((p): p is PastPark => !!p && !p.is_national_park);
    const nps = parks.filter(p => p.is_national_park && !visited.has(p.park_code)).sort((a, b) => a.name.localeCompare(b.name));
    return [...extra, ...nps];
  }, [parks, picked, byCode, visited]);

  // Every Park Area: each word has to match the name, a state or the type.
  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return parks
      .filter(p => {
        if (visited.has(p.park_code)) return false;
        const codes = p.states.split(",").map(x => x.trim());
        const hay = [p.name, p.states, ...codes.map(fullStateName), p.designation ?? ""].join(" ").toLowerCase();
        return words.every(w => hay.includes(w));
      })
      .sort((a, b) => Number(!!b.is_national_park) - Number(!!a.is_national_park) || a.name.localeCompare(b.name))
      .slice(0, 60);
  }, [query, parks, visited]);
  const tiles = results ?? grid;

  const toggle = (code: string) => setPicked(prev => (prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]));
  const dirty = picked.length > 0;
  const allDated = picked.length > 0 && picked.every(c => dates[c]);
  const otherDrafts = drafts.filter(d => d.id !== draftId);

  const saveDraft = useCallback(() => {
    if (!picked.length) return;
    storeDraft({
      id: draftId, kind: "past_trips", park_name: null, edit_visit_id: null, edit_post_id: null,
      draft: { picked, dates, visibility: pickedVis } satisfies PastTripsDraftData,
    });
  }, [draftId, picked, dates, pickedVis]);

  const discardDraft = useCallback(() => {
    deleteDraft(draftId);
  }, [draftId]);

  const restore = (d: PastDraft) => {
    const keep = d.picked.filter(c => !visited.has(c) && byCode.has(c));
    setPicked(keep);
    setDates(Object.fromEntries(Object.entries(d.dates).filter(([c]) => keep.includes(c))));
    setPickedVis(d.visibility);
    setDraftId(d.id);
    setStep(1);
    toast("Draft restored");
  };

  const removeDraft = (d: PastDraft) => {
    setDrafts(prev => prev.filter(x => x.id !== d.id));
    deleteDraft(d.id);
  };

  const stamp = async () => {
    if (!allDated || saving) return;
    setSaving(true);
    const failed: string[] = [];
    for (const code of picked) {
      const d = dates[code];
      const body = d.kind === "year"
        ? { visited_date: new Date(d.year, 0, 1, 12).toISOString(), visited_date_exact: false, visited_date_precision: "year" }
        : { visited_date: d.date, visited_date_exact: d.exact };
      try {
        const res = await fetch("/api/visits", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ park_code: code, visibility, ...body }),
        });
        if (!res.ok) failed.push(code);
      } catch {
        failed.push(code);
      }
    }
    // Badge awards are worked out on this fetch.
    const outcome = await badgeOutcome();
    setSaving(false);
    if (failed.length) {
      setPicked(failed);
      toast(`Couldn't stamp ${failed.length} ${failed.length === 1 ? "park" : "parks"}. Try again.`, "error");
      return;
    }
    discardDraft();
    const done = picked.map(c => byCode.get(c)).filter((p): p is PastPark => !!p);
    const only = done.length === 1 ? dates[done[0].park_code] : undefined;
    onDone();
    // Every park lands on the page in turn. They were all unlogged, so each National Park is a new tick.
    showMoment({
      kind: "stamped",
      parks: done.map(p => ({ park_code: p.park_code, name: p.name, states: p.states, is_national_park: p.is_national_park })),
      date: only
        ? only.kind === "year"
          ? { iso: new Date(only.year, 0, 1, 12).toISOString(), precision: "year" }
          : { iso: only.date, precision: only.exact ? "day" : "month" }
        : undefined,
      npVisited: outcome.npVisited,
      npTotal: outcome.npTotal,
      newNp: done.filter(p => p.is_national_park).length,
      badges: outcome.badges,
    });
  };

  const thisYear = new Date().getFullYear();
  const years = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3];

  const content = step === 1 ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 8, height: 44, borderRadius: 22, padding: "0 14px", background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
        <Search size={16} color="var(--ink-mute)" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search parks, monuments, states"
          aria-label="Search parks"
          style={{ flex: 1, border: 0, outline: "none", background: "transparent", fontSize: 15, color: "var(--ink)", fontFamily: "inherit" }}
        />
        {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--ink-mute)", display: "flex" }}><X size={15} /></button>}
      </label>

      {otherDrafts.length > 0 && (
        <div style={{ borderRadius: 18, background: "var(--surface)", border: "0.5px solid var(--hairline)", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>Saved drafts ({otherDrafts.length})</span>
            <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>Pick up where you left off</span>
          </div>
          {otherDrafts.map(d => (
            <div key={d.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {d.picked.slice(0, 2).map(c => shortPark(byCode.get(c)?.name ?? c)).join(", ")}{d.picked.length > 2 ? ` +${d.picked.length - 2}` : ""}
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-mute)" }}>{draftAge(d.savedAt)}</div>
              </div>
              <button type="button" onClick={() => restore(d)} style={restoreBtn}>Restore</button>
              <button type="button" aria-label="Delete draft" onClick={() => removeDraft(d)} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", display: "flex" }}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)" }}>
          {results ? `${results.length} ${results.length === 1 ? "match" : "matches"}` : "Tick every park you've been to"}
        </span>
        <span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>{picked.length ? `${picked.length} selected` : "None yet"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {tiles.map(p => {
          const on = picked.includes(p.park_code);
          const img = npsSized(p.image_url, 400);
          return (
            <button
              key={p.park_code}
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-label={p.name}
              onClick={() => toggle(p.park_code)}
              className="pq-press"
              style={{ position: "relative", aspectRatio: "1 / 1.1", borderRadius: 14, overflow: "hidden", border: 0, padding: 0, cursor: "pointer", background: "var(--surface-alt)", textAlign: "left", fontFamily: "inherit" }}
            >
              {img && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="" loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
              )}
              <span style={{ position: "absolute", inset: 0, background: "linear-gradient(transparent 35%, rgba(0,0,0,0.62))" }} />
              {on && <span style={{ position: "absolute", inset: 0, borderRadius: 14, border: "3px solid var(--visited)" }} />}
              <span style={{
                position: "absolute", top: 7, right: 7, width: 22, height: 22, borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center",
                border: `1.5px solid ${on ? "var(--visited)" : "rgba(255,251,241,0.85)"}`, background: on ? "var(--visited)" : "rgba(0,0,0,0.15)",
              }}>
                {on && <Check size={13} strokeWidth={3} color="#FFFBF1" />}
              </span>
              <span style={{ position: "absolute", left: 10, right: 10, bottom: 9, fontSize: 13, fontWeight: 800, lineHeight: "16px", color: "#FFFBF1" }}>{shortPark(p.name)}</span>
            </button>
          );
        })}
      </div>
      <p style={{ fontSize: 13, lineHeight: "18px", color: "var(--ink-mute)", textAlign: "center", margin: 0 }}>
        {results && results.length === 0
          ? "No parks match. Parks already in your passport aren't listed."
          : !results ? "Monuments, historic sites and every other Park Area are in the search above." : null}
      </p>
    </div>
  ) : (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ fontSize: 14.5, lineHeight: "20px", color: "var(--ink-soft)", margin: 0 }}>A rough year is fine. Pick a year, or the exact date on the calendar.</p>
      {picked.map(code => {
        const p = byCode.get(code);
        if (!p) return null;
        const d = dates[code];
        const custom = d?.kind === "date" || (d?.kind === "year" && !years.includes(d.year));
        const calendar = (
          <MonthCalendar
            value={d?.kind === "date" ? new Date(d.date) : d?.kind === "year" ? new Date(d.year, 0, 1, 12) : null}
            precision={d?.kind === "date" ? (d.exact ? "day" : "month") : d?.kind === "year" ? "year" : "day"}
            opensOn={calendarFor?.opensOn}
            max={new Date()}
            onPick={(date, precision) => {
              setDates(prev => ({
                ...prev,
                [code]: precision === "year"
                  ? { kind: "year", year: date.getFullYear() }
                  : { kind: "date", date: date.toISOString(), exact: precision === "day" },
              }));
              setCalendarFor(null);
            }}
          />
        );
        return (
          <div key={code} style={{ borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {npsSized(p.image_url, 200)
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={npsSized(p.image_url, 200)!} alt="" style={{ width: 30, height: 30, borderRadius: 8, objectFit: "cover" }} />
                : <span style={{ width: 30, height: 30, borderRadius: 8, background: "var(--surface-alt)" }} />}
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{shortPark(p.name)}</span>
              <Popover open={calendarFor?.code === code} onOpenChange={o => setCalendarFor(o ? { code, opensOn: "day" } : null)}>
                <PopoverTrigger asChild>
                  <button type="button" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, color: "var(--primary)" }}>
                    <Calendar size={14} /> Exact date
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" hideWhenDetached onOpenAutoFocus={e => e.preventDefault()} className="w-auto rounded-[18px] border-[var(--hairline)] bg-[var(--surface)] p-4">{calendar}</PopoverContent>
              </Popover>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {years.map(y => {
                const on = d?.kind === "year" && d.year === y;
                return (
                  <button key={y} type="button" aria-pressed={on} onClick={() => setDates(prev => ({ ...prev, [code]: { kind: "year", year: y } }))} style={chip(on)}>{y}</button>
                );
              })}
              <button type="button" aria-pressed={custom} onClick={() => setCalendarFor({ code, opensOn: d?.kind === "date" ? (d.exact ? "day" : "month") : "year" })} style={chip(custom)}>
                {d?.kind === "date" ? fmtDay(new Date(d.date), d.exact) : custom && d?.kind === "year" ? String(d.year) : "Earlier"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const footer = step === 1 ? (
    <button type="button" disabled={!picked.length} onClick={() => setStep(2)} style={primaryBtn(!!picked.length)}>
      {picked.length ? <>Next · {picked.length} {picked.length === 1 ? "park" : "parks"} <ChevronRight size={18} /></> : "Pick at least one"}
    </button>
  ) : (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span id="past-visibility" style={{ fontSize: 13.5, fontWeight: 700, color: "var(--ink-mute)" }}>{picked.length === 1 ? "Who can see this trip?" : "Who can see these trips?"}</span>
        <div role="radiogroup" aria-labelledby="past-visibility" style={{ display: "flex", gap: 8 }}>
          {VISIBILITY.map(({ v, label, Icon }) => (
            <button key={v} type="button" role="radio" aria-checked={visibility === v} onClick={() => setPickedVis(v)}
              style={{ ...chip(visibility === v), flex: 1, height: 40, borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
              <Icon size={15} strokeWidth={2.2} /> {label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button type="button" onClick={() => setStep(1)} style={{ height: 52, padding: "0 24px", borderRadius: 26, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700, color: "var(--ink)", background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
          Back
        </button>
        <button type="button" disabled={!allDated || saving} onClick={stamp} style={{ ...primaryBtn(allDated), flex: 1 }}>
          <Check size={18} strokeWidth={2.6} />
          {saving ? "Stamping…" : allDated ? `Stamp ${picked.length} into my passport` : "Pick a year for each park"}
        </button>
      </div>
    </div>
  );

  return {
    step,
    kicker: `Add past trips · Step ${step} of 2`,
    title: step === 1 ? "Where have you been?" : "Roughly when?",
    dirty,
    content,
    footer,
    saveDraft,
    discardDraft,
  };
}

const restoreBtn: React.CSSProperties = {
  padding: "7px 13px", borderRadius: 14, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, color: "#FFFBF1", background: "var(--primary)",
};

const chip = (on: boolean): React.CSSProperties => ({
  padding: "7px 13px", borderRadius: 100, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700,
  border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`, background: on ? "var(--primary)" : "var(--surface-alt)", color: on ? "#FFFBF1" : "var(--ink-soft)",
});

export const primaryBtn = (enabled: boolean): React.CSSProperties => ({
  display: "flex", alignItems: "center", justifyContent: "center", gap: 7, width: "100%", height: 52, borderRadius: 26, border: 0,
  cursor: enabled ? "pointer" : "default", fontFamily: "inherit", fontSize: 16, fontWeight: 800,
  background: enabled ? "var(--primary)" : "var(--surface-alt)", color: enabled ? "#FFFBF1" : "var(--ink-mute)",
});
