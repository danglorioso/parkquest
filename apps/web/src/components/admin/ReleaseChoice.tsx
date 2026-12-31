"use client";

import { useId } from "react";

// When a badge or collection goes live: one choice in the form, two columns in
// the database (enabled + release_at). The day and time are separate fields
// because a browser's combined one reads as empty until every part is filled
// in, which used to save a half-entered date as no date at all.

export type Live = "now" | "date" | "off";
export interface Release {
  live: Live;
  /** YYYY-MM-DD in this browser's time zone, or "" until one is picked. */
  day: string;
  /** HH:mm */
  time: string;
}

const DEFAULT_TIME = "09:00";
const pad = (n: number) => String(n).padStart(2, "0");

export function releaseFrom(row: { enabled: boolean; release_at: string | null } | null, whenNew: Live): Release {
  const at = row?.release_at ? new Date(row.release_at) : null;
  return {
    live: !row ? whenNew : !row.enabled ? "off" : at && at.getTime() > Date.now() ? "date" : "now",
    day: at ? `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` : "",
    time: at ? `${pad(at.getHours())}:${pad(at.getMinutes())}` : DEFAULT_TIME,
  };
}

export function releaseDate(r: Pick<Release, "day" | "time">): Date | null {
  const at = r.day ? new Date(`${r.day}T${r.time || DEFAULT_TIME}`) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
}

/** "Thu, Jan 14, 2027, 9:00 AM", or null when no day is picked. */
export function releaseText(r: Release): string | null {
  return releaseDate(r)?.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) ?? null;
}

/** What the release still needs before saving, or null. `now` is when the editor opened. */
export function releaseMissing(r: Release, now: number): string | null {
  if (r.live !== "date") return null;
  const at = releaseDate(r);
  if (!at) return "a release date";
  return at.getTime() > now ? null : "a release date that hasn’t passed";
}

/** The two fields to save. */
export function releaseFields(r: Release, saved: string | null, now: number): { enabled: boolean; release_at: string | null } {
  // Out now: a date already in the past stays as the day it came out.
  if (r.live === "now") return { enabled: true, release_at: saved && new Date(saved).getTime() <= now ? saved : null };
  return { enabled: r.live === "date", release_at: releaseDate(r)?.toISOString() ?? null };
}

const field: React.CSSProperties = {
  height: 40, borderRadius: 10, border: "0.5px solid var(--hairline)", background: "var(--surface)", padding: "0 12px", fontSize: 14, color: "var(--ink)",
};
const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 650, color: "var(--ink-soft)", marginBottom: 6 };

export function ReleaseChoice({ value, onChange, text }: { value: Release; onChange: (r: Release) => void; text: Record<Live, { title: string; note: string }> }) {
  const id = useId();
  const when = releaseText(value);
  return (
    <>
      <div role="radiogroup" aria-label="When it goes live" className="grid gap-2 sm:grid-cols-3">
        {(["now", "date", "off"] as Live[]).map(k => {
          const on = value.live === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, live: k })}
              style={{
                padding: "12px 14px", borderRadius: 12, textAlign: "left", display: "flex", flexDirection: "column", justifyContent: "flex-start", gap: 3,
                cursor: "pointer", border: "none", boxShadow: on ? "inset 0 0 0 2px var(--primary)" : "inset 0 0 0 1px var(--hairline)",
                background: on ? "color-mix(in srgb, var(--primary) 8%, var(--surface))" : "var(--surface)", color: on ? "var(--ink)" : "var(--ink-soft)",
              }}>
              <span style={{ fontSize: 14.5, fontWeight: 700 }}>{text[k].title}</span>
              <span style={{ fontSize: 13, lineHeight: 1.4, color: "var(--ink-mute)" }}>{text[k].note}</span>
            </button>
          );
        })}
      </div>
      {value.live === "date" && (
        <div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <div>
              <label style={label} htmlFor={`${id}-day`}>Date</label>
              <input id={`${id}-day`} type="date" style={field} value={value.day} onChange={e => onChange({ ...value, day: e.target.value })} />
            </div>
            <div>
              <label style={label} htmlFor={`${id}-time`}>Time</label>
              <input id={`${id}-time`} type="time" style={field} value={value.time} onChange={e => onChange({ ...value, time: e.target.value })} />
            </div>
          </div>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: when ? "var(--ink-soft)" : "var(--ink-mute)" }}>
            {when ? `Goes live ${when}, your time` : "No date picked yet"}
          </p>
        </div>
      )}
    </>
  );
}
