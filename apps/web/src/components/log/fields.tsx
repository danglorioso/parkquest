"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Calendar, Check, ChevronLeft, ChevronRight, Globe, Heart, Lock, Plus, Repeat, Cloud, Users, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { DatePrecision } from "@parkquest/types";

// The Log a visit form's controls (v2.1 redesign, session 37), the web versions
// of the app's (apps/mobile/app/(modals)/log-visit.tsx): each question is a
// compact row with its live value, then the control. Sentence case, no caps
// kickers.

export const CROWD_LABELS = ["Empty", "Quiet", "Moderate", "Busy", "Packed"];
export const DIFF_LABELS = ["Easy", "Light", "Moderate", "Hard", "Strenuous"];
/** One label per half star: 0 = unset, 0.5 … 5. */
export const HALF_LABELS: Record<number, string> = {
  0: "No rating", 0.5: "Not great", 1: "Rough", 1.5: "Below average", 2: "Meh",
  2.5: "Decent", 3: "Good", 3.5: "Really good", 4: "Great", 4.5: "Amazing", 5: "Unreal",
};
export const WEATHER_OPTS = [
  { id: "clear", label: "Clear", emoji: "☀️" },
  { id: "partly", label: "Partly", emoji: "⛅" },
  { id: "cloudy", label: "Cloudy", emoji: "☁️" },
  { id: "rain", label: "Rain", emoji: "🌧" },
  { id: "storm", label: "Storms", emoji: "⛈" },
  { id: "snow", label: "Snow", emoji: "❄️" },
  { id: "fog", label: "Fog", emoji: "🌫" },
  { id: "wind", label: "Windy", emoji: "💨" },
];
export const RETURN_OPTS = [
  { id: "yes", label: "Definitely", color: "var(--visited)", Icon: Heart },
  { id: "maybe", label: "Maybe", color: "var(--bucket)", Icon: Repeat },
  { id: "no", label: "Probably not", color: "var(--ink-mute)", Icon: Cloud },
] as const;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["S", "M", "T", "W", "T", "F", "S"];
export const stripTime = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// ── Layout ───────────────────────────────────────────────────────────────────

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 style={{ fontSize: 19, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)", margin: "0 0 18px" }}>{children}</h3>;
}

/** A labelled field: "Park  Required", then the control. */
export function Field({ title, tag, hint, children, mb = 24 }: {
  title: string; tag?: "required" | "optional"; hint?: string; children: React.ReactNode; mb?: number;
}) {
  return (
    <div style={{ marginBottom: mb }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: hint ? 2 : 10 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{title}</span>
        {tag && (
          <span style={{ fontSize: 12, fontWeight: 600, color: tag === "required" ? "color-mix(in srgb, var(--primary) 60%, transparent)" : "var(--ink-mute)" }}>
            {tag === "required" ? "Required" : "Optional"}
          </span>
        )}
      </div>
      {hint && <div style={{ fontSize: 13, color: "var(--ink-mute)", marginBottom: 10 }}>{hint}</div>}
      {children}
    </div>
  );
}

/** One question: the question and its live value on one row, then the control. */
export function Question({ title, value, children }: { title: string; value: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 30 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
        <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.3, color: "var(--ink)" }}>{title}</span>
        <span style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)", textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</span>
      </div>
      {children}
    </div>
  );
}

export const textField: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", background: "var(--surface)", borderRadius: 14, padding: "12px 13px",
  fontSize: 15, color: "var(--ink)", fontWeight: 600, border: "0.5px solid var(--hairline)", outline: "none", fontFamily: "inherit",
};

export function CharCount({ n, max }: { n: number; max: number }) {
  return <div style={{ fontSize: 12, color: "var(--ink-mute)", textAlign: "right", marginTop: 5 }}>{n}/{max}</div>;
}

// ── Stars (half steps) ───────────────────────────────────────────────────────

export function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const at = (e: React.MouseEvent<HTMLButtonElement>, i: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX - r.left < r.width / 2 ? i + 0.5 : i + 1;
  };
  return (
    <div style={{ display: "flex", gap: 10 }} onMouseLeave={() => setHover(0)}>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = shown >= i + 1 ? "full" : shown >= i + 0.5 ? "half" : "empty";
        return (
          <button
            key={i}
            type="button"
            aria-label={`${i + 1} star${i ? "s" : ""}`}
            onMouseMove={e => setHover(at(e, i))}
            onClick={e => { const v = at(e, i); onChange(v === value ? 0 : v); }}
            style={{ position: "relative", width: 48, height: 48, padding: 0, border: 0, background: "none", cursor: "pointer" }}
          >
            <svg viewBox="0 0 24 24" width={48} height={48} style={{ position: "absolute", inset: 0 }}>
              <path d={STAR_PATH} fill="var(--surface-alt)" stroke="var(--hairline)" strokeWidth={1} />
            </svg>
            {fill !== "empty" && (
              <svg viewBox="0 0 24 24" width={48} height={48} style={{ position: "absolute", inset: 0, clipPath: fill === "half" ? "inset(0 50% 0 0)" : undefined }}>
                <path d={STAR_PATH} fill="#E0A44A" stroke="#C98B2E" strokeWidth={1} />
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}
const STAR_PATH = "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z";

// ── Five-step slider ─────────────────────────────────────────────────────────

const THUMB = 28;

/**
 * A track with five stops; click or drag. 0 = unset. Clicking the stop that's
 * already set clears it (Backspace or Delete too). `color` fills the track and
 * rings the thumb: gold for crowd, visited green for trail (v2.1.1 §2.1.1.1).
 */
export function ScaleSlider({ value, onChange, labels, color = "var(--primary)" }: {
  value: number; onChange: (v: number) => void; labels: string[]; color?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const clearOnUp = useRef(false);
  const stepAt = useCallback((clientX: number) => {
    const el = ref.current;
    if (!el) return value;
    const r = el.getBoundingClientRect();
    const pct = (clientX - r.left - THUMB / 2) / (r.width - THUMB);
    return Math.max(1, Math.min(labels.length, Math.round(pct * (labels.length - 1)) + 1));
  }, [labels.length, value]);
  const pos = value > 0 ? (value - 1) / (labels.length - 1) : 0;
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-valuemin={1}
      aria-valuemax={labels.length}
      aria-valuenow={value || undefined}
      aria-valuetext={value ? labels[value - 1] : "Not set"}
      onKeyDown={e => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(labels.length, (value || 0) + 1)); }
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(Math.max(1, (value || 2) - 1)); }
        if ((e.key === "Backspace" || e.key === "Delete") && value) { e.preventDefault(); onChange(0); }
      }}
      onPointerDown={e => {
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        const v = stepAt(e.clientX);
        clearOnUp.current = value > 0 && v === value;
        if (!clearOnUp.current) onChange(v);
      }}
      onPointerMove={e => {
        if (!dragging) return;
        const v = stepAt(e.clientX);
        if (v !== value) { clearOnUp.current = false; onChange(v); }
      }}
      onPointerUp={() => {
        setDragging(false);
        if (clearOnUp.current) { clearOnUp.current = false; onChange(0); }
      }}
      onPointerCancel={() => { setDragging(false); clearOnUp.current = false; }}
      style={{ position: "relative", height: THUMB + 16, cursor: "pointer", touchAction: "none", outline: "none" }}
    >
      <div style={{ position: "absolute", left: 0, right: 0, top: (THUMB + 16) / 2 - 6, height: 12, borderRadius: 6, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", overflow: "hidden" }}>
        {value > 0 && <div style={{ height: "100%", width: `calc(${THUMB / 2}px + ${pos} * (100% - ${THUMB}px))`, background: color, borderRadius: 6, transition: "width 160ms ease" }} />}
      </div>
      <div style={{ position: "absolute", left: THUMB / 2, right: THUMB / 2, top: (THUMB + 16) / 2 - 3, display: "flex", justifyContent: "space-between", pointerEvents: "none" }}>
        {labels.map((l, i) => (
          <span key={l} style={{ width: 6, height: 6, borderRadius: 3, marginLeft: i === 0 ? -3 : 0, marginRight: i === labels.length - 1 ? -3 : 0, background: value >= i + 1 ? "#FFFBF1" : "var(--hairline)" }} />
        ))}
      </div>
      <div style={{
        position: "absolute", top: 8, left: `calc(${pos} * (100% - ${THUMB}px))`, width: THUMB, height: THUMB, borderRadius: THUMB / 2,
        background: "var(--surface)", border: `2px solid ${value > 0 ? color : "var(--hairline)"}`, boxShadow: "0 1px 3px rgba(0,0,0,0.18)",
        transition: dragging ? "none" : "left 160ms ease", boxSizing: "border-box",
      }} />
    </div>
  );
}

// ── Weather, would-return, visibility ────────────────────────────────────────

export function WeatherGrid({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
      {WEATHER_OPTS.map(w => {
        const on = value.includes(w.id);
        return (
          <button
            key={w.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter(x => x !== w.id) : [...value, w.id])}
            className="pq-press"
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 4px 10px", borderRadius: 16, cursor: "pointer", fontFamily: "inherit",
              background: on ? "var(--primary)" : "var(--surface-alt)", border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
            }}
          >
            <span style={{ fontSize: 28, lineHeight: "34px" }}>{w.emoji}</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: on ? "#FFFBF1" : "var(--ink-soft)" }}>{w.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ReturnRow({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
      {RETURN_OPTS.map(o => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : o.id)}
            className="pq-press"
            style={{
              display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 16, cursor: "pointer", fontFamily: "inherit",
              background: on ? o.color : "var(--surface)", border: `1px solid ${on ? o.color : "var(--hairline)"}`,
            }}
          >
            <span style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: on ? "rgba(255,255,255,0.25)" : "var(--surface-alt)" }}>
              <o.Icon size={17} strokeWidth={2.2} fill={on ? "#FFFBF1" : "none"} color={on ? "#FFFBF1" : "var(--ink-mute)"} />
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, color: on ? "#FFFBF1" : "var(--ink-soft)", whiteSpace: "nowrap" }}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export type Visibility = "Private" | "Friends" | "Public";
const VIS_OPTS: { v: Visibility; Icon: typeof Lock; desc: string }[] = [
  { v: "Private", Icon: Lock, desc: "Just for you" },
  { v: "Friends", Icon: Users, desc: "Visible to friends" },
  { v: "Public", Icon: Globe, desc: "Visible to everyone" },
];

export function VisibilityPicker({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <div role="radiogroup" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {VIS_OPTS.map(o => {
        const on = value === o.v;
        return (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.v)}
            style={{
              display: "flex", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 16, cursor: "pointer", textAlign: "left", fontFamily: "inherit",
              background: on ? "var(--surface)" : "var(--surface-alt)", border: `1.5px solid ${on ? "var(--primary)" : "transparent"}`,
            }}
          >
            <span style={{ width: 36, height: 36, borderRadius: 11, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: on ? "var(--primary)" : "var(--surface)", border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}` }}>
              <o.Icon size={17} strokeWidth={2.1} color={on ? "#FFFBF1" : "var(--ink-soft)"} />
            </span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 14.5, fontWeight: 700, color: "var(--ink)" }}>{o.v}</span>
              <span style={{ display: "block", fontSize: 13, color: "var(--ink-mute)", marginTop: 1 }}>{o.desc}</span>
            </span>
            <span style={{ width: 20, height: 20, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: `2px solid ${on ? "var(--primary)" : "var(--hairline)"}`, background: on ? "var(--primary)" : "transparent" }}>
              {on && <Check size={11} strokeWidth={3} color="#FFFBF1" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={{ width: 51, height: 31, borderRadius: 16, border: 0, padding: 2, cursor: "pointer", flexShrink: 0, background: checked ? "var(--primary)" : "var(--hairline)", transition: "background 160ms" }}
    >
      <span style={{ display: "block", width: 27, height: 27, borderRadius: 14, background: "#FFFFFF", boxShadow: "0 1px 3px rgba(0,0,0,0.25)", transform: `translateX(${checked ? 20 : 0}px)`, transition: "transform 160ms ease" }} />
    </button>
  );
}

// ── Dates ────────────────────────────────────────────────────────────────────

/** "Jun 27, 2026", or "June 2026" when only the month is known. */
export function fmtDay(d: Date, exact = true) {
  return exact
    ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

const YEARS_SHOWN = 12;

/**
 * An exact day, a month, or just a year. One month at a time, with year steps;
 * days after `max` or before `min` are off. An end date can't be just a year.
 */
export function MonthCalendar({ value, precision, opensOn = precision, allowYear = true, min, max, onPick }: {
  value: Date | null; precision: DatePrecision;
  /** The choice it opens on, when that isn't the picked date's own. */
  opensOn?: DatePrecision;
  allowYear?: boolean; min?: Date | null; max?: Date | null;
  onPick: (d: Date, precision: DatePrecision) => void;
}) {
  const [view, setView] = useState(() => { const d = value ?? max ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [choice, setChoice] = useState<DatePrecision>(opensOn);
  const choices: { key: DatePrecision; label: string }[] = [
    { key: "day", label: "Exact day" }, { key: "month", label: "Month" }, ...(allowYear ? [{ key: "year" as const, label: "Year" }] : []),
  ];
  // The years shown end on the latest one, then step back twelve at a time.
  const maxYear = (max ?? new Date()).getFullYear();
  const [yearsBack, setYearsBack] = useState(() => Math.max(0, Math.floor((maxYear - (value ?? max ?? new Date()).getFullYear()) / YEARS_SHOWN)));
  const lastYear = maxYear - yearsBack * YEARS_SHOWN;
  const first = new Date(view.getFullYear(), view.getMonth(), 1).getDay();
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1))];
  while (cells.length < 42) cells.push(null);
  const off = (d: Date) => (!!max && stripTime(d) > stripTime(max)) || (!!min && stripTime(d) < stripTime(min));
  const monthOff = (y: number, m: number) => (!!max && new Date(y, m, 1) > max) || (!!min && new Date(y, m + 1, 0) < new Date(min.getFullYear(), min.getMonth(), 1));
  const nav = (dm: number) => setView(v => new Date(v.getFullYear(), v.getMonth() + dm, 1));
  const navBtn = (disabled: boolean): React.CSSProperties => ({
    width: 30, height: 30, borderRadius: 15, border: "0.5px solid var(--hairline)", background: "var(--bg)", color: "var(--ink-soft)",
    display: "flex", alignItems: "center", justifyContent: "center", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.35 : 1,
  });
  const nextOff = monthOff(view.getFullYear(), view.getMonth() + 1);
  const prevOff = monthOff(view.getFullYear(), view.getMonth() - 1);

  return (
    <div style={{ width: 288 }}>
      <div role="group" aria-label="How much of the date you know" style={{ display: "flex", gap: 3, padding: 3, borderRadius: 12, background: "var(--surface-alt)", marginBottom: 12 }}>
        {choices.map(c => {
          const on = c.key === choice;
          return (
            <button key={c.key} type="button" aria-pressed={on} onClick={() => setChoice(c.key)} style={{
              flex: 1, height: 30, borderRadius: 9, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: on ? 800 : 600,
              background: on ? "var(--surface)" : "transparent", color: on ? "var(--primary)" : "var(--ink-soft)", boxShadow: on ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
            }}>{c.label}</button>
          );
        })}
      </div>
      {choice === "year" ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <button type="button" aria-label="Earlier years" onClick={() => setYearsBack(n => n + 1)} style={navBtn(false)}><ChevronLeft size={15} strokeWidth={2.4} /></button>
            <div style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>{lastYear - YEARS_SHOWN + 1}–{lastYear}</div>
            <button type="button" aria-label="Later years" disabled={yearsBack === 0} onClick={() => setYearsBack(n => Math.max(0, n - 1))} style={navBtn(yearsBack === 0)}><ChevronRight size={15} strokeWidth={2.4} /></button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
            {Array.from({ length: YEARS_SHOWN }, (_, i) => lastYear - YEARS_SHOWN + 1 + i).map(y => {
              const on = !!value && precision === "year" && value.getFullYear() === y;
              return (
                <button key={y} type="button" aria-pressed={on} onClick={() => onPick(new Date(y, 0, 1, 12), "year")} style={{
                  height: 38, borderRadius: 10, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 800 : 600,
                  background: on ? "var(--primary)" : "var(--surface-alt)", color: on ? "#FFFBF1" : "var(--ink)",
                }}>{y}</button>
              );
            })}
          </div>
        </>
      ) : (<>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
        <button type="button" aria-label="Previous year" onClick={() => nav(-12)} style={navBtn(false)}><ChevronLeft size={13} strokeWidth={2.4} /><ChevronLeft size={13} strokeWidth={2.4} style={{ marginLeft: -9 }} /></button>
        <button type="button" aria-label="Previous month" disabled={prevOff} onClick={() => nav(-1)} style={navBtn(prevOff)}><ChevronLeft size={15} strokeWidth={2.4} /></button>
        <div style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>{MONTHS[view.getMonth()]} {view.getFullYear()}</div>
        <button type="button" aria-label="Next month" disabled={nextOff} onClick={() => nav(1)} style={navBtn(nextOff)}><ChevronRight size={15} strokeWidth={2.4} /></button>
        <button type="button" aria-label="Next year" disabled={monthOff(view.getFullYear() + 1, view.getMonth())} onClick={() => nav(12)} style={navBtn(monthOff(view.getFullYear() + 1, view.getMonth()))}><ChevronRight size={13} strokeWidth={2.4} /><ChevronRight size={13} strokeWidth={2.4} style={{ marginLeft: -9 }} /></button>
      </div>
      {choice === "month" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
          {MONTHS.map((m, i) => {
            const disabled = monthOff(view.getFullYear(), i);
            const on = !!value && precision === "month" && value.getFullYear() === view.getFullYear() && value.getMonth() === i;
            return (
              <button key={m} type="button" disabled={disabled} onClick={() => onPick(new Date(view.getFullYear(), i, 1, 12), "month")} style={{
                height: 38, borderRadius: 10, border: 0, cursor: disabled ? "default" : "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 800 : 600,
                background: on ? "var(--primary)" : "var(--surface-alt)", color: on ? "#FFFBF1" : "var(--ink)", opacity: disabled ? 0.35 : 1,
              }}>{m.slice(0, 3)}</button>
            );
          })}
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", marginBottom: 2 }}>
            {DOW.map((d, i) => <div key={i} style={{ textAlign: "center", fontSize: 11.5, fontWeight: 600, color: "var(--ink-mute)", padding: "2px 0" }}>{d}</div>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 2 }}>
            {cells.map((d, i) => {
              if (!d) return <div key={i} style={{ height: 36 }} />;
              const on = !!value && precision === "day" && stripTime(d) === stripTime(value);
              const disabled = off(d);
              const today = stripTime(d) === stripTime(new Date());
              return (
                <button key={i} type="button" disabled={disabled} onClick={() => onPick(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12), "day")} style={{
                  height: 36, width: 36, margin: "0 auto", borderRadius: 18, cursor: disabled ? "default" : "pointer", fontFamily: "inherit", fontSize: 14,
                  border: today && !on ? "1.5px solid color-mix(in srgb, var(--primary) 45%, transparent)" : 0,
                  background: on ? "var(--primary)" : "transparent", color: on ? "#FFFBF1" : "var(--ink)", fontWeight: on ? 800 : 500, opacity: disabled ? 0.3 : 1,
                }}>{d.getDate()}</button>
              );
            })}
          </div>
        </>
      )}
      </>)}
    </div>
  );
}

/** A date row that opens the calendar in a popover. */
export function DateRow({ icon, label, value, placeholder, disabled, onClear, children, open, onOpenChange, last }: {
  icon: "start" | "end"; label: string; value: string | null; placeholder: string; disabled?: boolean;
  onClear?: () => void; children: React.ReactNode; open: boolean; onOpenChange: (o: boolean) => void; last?: boolean;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild disabled={disabled}>
        <button type="button" style={{
          display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 14px", background: "none", border: 0,
          borderBottom: last ? "none" : "0.5px solid var(--hairline-soft)", cursor: disabled ? "default" : "pointer", textAlign: "left", fontFamily: "inherit", opacity: disabled ? 0.4 : 1,
        }}>
          <span style={{ width: 32, height: 32, borderRadius: 10, background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Calendar size={16} strokeWidth={2.1} color={icon === "start" ? "var(--primary)" : "var(--ink-mute)"} />
          </span>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "var(--ink-mute)" }}>{label}</span>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: value ? "var(--ink)" : "var(--ink-mute)" }}>{value ?? placeholder}</span>
          </span>
          {value && onClear ? (
            <span role="button" tabIndex={0} aria-label={`Clear ${label.toLowerCase()}`} onClick={e => { e.stopPropagation(); onClear(); }} style={{ color: "var(--ink-mute)", display: "flex" }}>
              <X size={16} strokeWidth={2.2} />
            </span>
          ) : <ChevronRight size={15} color="var(--ink-mute)" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" hideWhenDetached onOpenAutoFocus={e => e.preventDefault()} className="w-auto rounded-[18px] border-[var(--hairline)] bg-[var(--surface)] p-4">
        {children}
      </PopoverContent>
    </Popover>
  );
}

// ── Photos ───────────────────────────────────────────────────────────────────

const PHOTO_MAX_DIMENSION = 1600; // longest edge, px; the server's cap
export const MAX_PHOTOS = 10;

// Downscale and recompress to JPEG in the browser: keeps uploads under
// Vercel's 4.5 MB body limit and skips storing full-size originals.
async function resizeImageFile(file: File, maxDim = PHOTO_MAX_DIMENSION, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  return blob ?? file;
}

/** Thumbnails three across (drag to reorder, the first is the cover), then Add photos. */
export function PhotoGrid({ photos, onAdd, onRemove, onReorder, onUploadingChange }: {
  photos: string[];
  onAdd: (urls: string[]) => void;
  onRemove: (url: string) => void;
  onReorder: (next: string[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropOver, setDropOver] = useState(false);

  useEffect(() => { onUploadingChange?.(uploading > 0); }, [uploading, onUploadingChange]);

  const upload = async (files: FileList | File[] | null) => {
    const list = Array.from(files ?? []).filter(f => f.type.startsWith("image/")).slice(0, MAX_PHOTOS - photos.length);
    if (!list.length) return;
    setError(null);
    setUploading(list.length);
    const urls: string[] = [];
    let failed = 0;
    for (const file of list) {
      try {
        const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: await resizeImageFile(file) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        urls.push((await res.json()).publicUrl);
      } catch {
        failed++;
      }
      setUploading(n => n - 1);
    }
    if (urls.length) onAdd(urls);
    if (failed) setError(`${failed} photo${failed > 1 ? "s" : ""} couldn't be uploaded. Try again.`);
  };

  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...photos];
    const [p] = next.splice(from, 1);
    next.splice(to, 0, p);
    onReorder(next);
  };

  return (
    <div>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}
        onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropOver(true); } }}
        onDragLeave={() => setDropOver(false)}
        onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); setDropOver(false); upload(e.dataTransfer.files); } }}
      >
        {photos.map((url, i) => (
          <div
            key={url}
            draggable
            onDragStart={e => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; }}
            onDragOver={e => { if (dragFrom != null) e.preventDefault(); }}
            onDrop={e => { if (dragFrom != null) { e.preventDefault(); e.stopPropagation(); move(dragFrom, i); setDragFrom(null); } }}
            onDragEnd={() => setDragFrom(null)}
            style={{ position: "relative", aspectRatio: "1", borderRadius: 14, overflow: "hidden", cursor: "grab", opacity: dragFrom === i ? 0.4 : 1, background: "var(--surface-alt)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            {i === 0 && (
              <span style={{ position: "absolute", left: 7, bottom: 7, fontSize: 11.5, fontWeight: 700, color: "#FFFBF1", background: "rgba(20,17,12,0.62)", padding: "3px 8px", borderRadius: 100 }}>Cover</span>
            )}
            <button type="button" aria-label="Remove photo" onClick={() => onRemove(url)} style={{ position: "absolute", top: 7, right: 7, width: 26, height: 26, borderRadius: 13, border: 0, cursor: "pointer", background: "rgba(20,17,12,0.6)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <X size={14} strokeWidth={2.4} />
            </button>
          </div>
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <div key={`up${i}`} style={{ aspectRatio: "1", borderRadius: 14, background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "var(--ink-mute)" }}>Uploading…</div>
        ))}
        {photos.length + uploading < MAX_PHOTOS && (
          <button type="button" onClick={() => fileRef.current?.click()} style={{
            aspectRatio: "1", borderRadius: 14, cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6,
            border: `1.5px dashed ${dropOver ? "var(--primary)" : "var(--hairline)"}`, background: dropOver ? "color-mix(in srgb, var(--primary) 8%, transparent)" : "var(--surface)", color: "var(--ink-soft)",
          }}>
            <Plus size={22} strokeWidth={2.2} color="var(--primary)" />
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>Add photos</span>
            <span style={{ fontSize: 12, color: "var(--ink-mute)" }}>or drop them here</span>
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { upload(e.target.files); e.target.value = ""; }} />
      {error && <div style={{ marginTop: 10, fontSize: 13, color: "#E5484D" }}>{error}</div>}
    </div>
  );
}
