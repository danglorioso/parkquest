"use client";

import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bucketLabel, dayLabel, fmt } from "@/components/admin/kit";

// The admin dashboard's interactive charts (v2.1 redesign, session 41). The
// bars show a tooltip above the one under the pointer; the others show a
// one-line readout above the chart. Day keys come from the server
// zero-filled; they're only parsed here, never built.

const readout: React.CSSProperties = { fontSize: 13, color: "var(--ink-mute)", minHeight: 18, marginBottom: 8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

// ── Pieces the bar charts share ─────────────────────────────────────────────

/** A tooltip centered on `at` (percent across the chart), nudged only as far as it takes to stay in the window. */
function Tip({ at, bottom, children }: { at: number; bottom: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const chart = el?.offsetParent as HTMLElement | null;
    if (!el || !chart) return;
    const box = chart.getBoundingClientRect();
    const x = (at / 100) * box.width - el.offsetWidth / 2;
    const min = 8 - box.left;
    const max = document.documentElement.clientWidth - 8 - el.offsetWidth - box.left;
    el.style.left = `${Math.max(min, Math.min(x, max))}px`;
  });
  return (
    <div
      ref={ref}
      role="tooltip"
      style={{
        position: "absolute", bottom, zIndex: 20, pointerEvents: "none", whiteSpace: "nowrap", padding: "6px 10px", borderRadius: 9,
        background: "var(--ink)", color: "var(--bg)", fontSize: 13, fontWeight: 650, lineHeight: 1.35, boxShadow: "var(--shadow-card)",
      }}
    >
      {children}
    </div>
  );
}

/** The dot on a line at the hovered bar. `height` is 0 to 1. */
function Point({ at, height, color = "var(--accent)" }: { at: number; height: number; color?: string }) {
  return (
    <div aria-hidden style={{
      position: "absolute", left: `${at}%`, bottom: `${height * 100}%`, width: 11, height: 11, margin: "0 0 -5.5px -5.5px",
      boxSizing: "border-box", borderRadius: 99, background: color, border: "2px solid var(--surface)", pointerEvents: "none", zIndex: 1,
    }} />
  );
}

/** A line over the bars, through the middle of each. Values are 0 to 1. */
function Line({ values, color = "var(--accent)" }: { values: (number | null)[]; color?: string }) {
  return (
    <svg viewBox={`0 0 ${values.length} 1`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }} aria-hidden>
      <polyline
        points={values.map((v, i) => (v == null ? null : `${i + 0.5},${1 - v}`)).filter(Boolean).join(" ")}
        fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
      />
    </svg>
  );
}

/** The first, middle, and last dates under a chart. */
function Ends({ points, unit }: { points: { bucket: string }[]; unit: "day" | "week" | "hour" }) {
  const n = points.length;
  return (
    <>
      {n > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--ink-mute)", marginTop: 6 }}>
          {unit === "hour" ? (
            <><span>12 am</span><span>12 pm</span><span>11 pm</span></>
          ) : (
            <>
              <span>{bucketLabel(points[0].bucket, unit)}</span>
              {n > 6 && <span>{bucketLabel(points[Math.floor(n / 2)].bucket, unit)}</span>}
              <span>{unit === "day" && n > 1 ? "Today" : bucketLabel(points[n - 1].bucket, unit)}</span>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ── Members: who was active, with the new ones striped ──────────────────────

const NEW_STRIPES = "repeating-linear-gradient(45deg, var(--accent) 0 2px, color-mix(in srgb, var(--accent) 25%, var(--surface)) 2px 4.5px)";
const ACTIVE_FILL = "color-mix(in srgb, var(--primary) 42%, var(--surface))";

/** The left axis for a count: whole-number steps, at most four, and a top the bars scale to. */
function countAxis(max: number) {
  let step = 1;
  for (let i = 0; max / step > 4; i++) step = [1, 2, 5][i % 3] * 10 ** Math.floor(i / 3);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

/**
 * Active members per day or week. The striped part is who joined, and the line
 * is the active average, on the same scale as the bars. Green is active and
 * orange is new. The member total only ever creeps up, so it's in the tooltip.
 */
export function MembersChart({ points, unit }: {
  points: { bucket: string; members: number; active: number; signups: number; activeAvg: number | null }[];
  unit: "day" | "week";
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const { top: max, ticks } = countAxis(Math.max(1, ...points.map(p => p.active)));
  const h = hover != null ? points[hover] : null;
  const at = hover != null ? ((hover + 0.5) / n) * 100 : 0;
  const average = unit === "week" ? "4-week average" : "7-day average";
  const part = (v: number): React.CSSProperties => ({ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(v / max) * 100}%`, minHeight: v > 0 ? 3 : 0 });

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 13, color: "var(--ink-soft)", marginBottom: 12 }}>
        {[[`Active that ${unit}`, ACTIVE_FILL], ["New", NEW_STRIPES]].map(([label, bg]) => (
          <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: bg }} />{label}
          </span>
        ))}
        <span title={`Active members. The current ${unit} isn't in it until it's over.`} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 14, height: 2, borderRadius: 2, background: "var(--ink)" }} />{average}
        </span>
      </div>
      <div style={{ marginLeft: `calc(${String(max).length}ch + 10px)`, paddingTop: 6, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
      <div style={{ position: "relative", height: 190 }} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <div key={t} aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: `${(t / max) * 100}%`, borderBottom: t ? "0.5px solid var(--hairline-soft)" : undefined, pointerEvents: "none" }}>
            <span style={{ position: "absolute", right: "calc(100% + 8px)", bottom: 0, transform: "translateY(50%)", lineHeight: 1, color: "var(--ink-mute)" }}>{fmt(t)}</span>
          </div>
        ))}
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-end", gap: n > 60 ? 1 : 2, borderBottom: "0.5px solid var(--hairline)" }}>
          {points.map((p, i) => (
            <div key={p.bucket} onMouseEnter={() => setHover(i)} style={{ position: "relative", flex: 1, minWidth: 0, height: "100%", cursor: "default" }}>
              <div style={{ ...part(p.active), background: ACTIVE_FILL, borderRadius: "3px 3px 0 0", overflow: "hidden", boxShadow: hover === i ? "inset 0 0 0 1.5px var(--primary)" : undefined }}>
                <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${p.active > 0 ? (p.signups / p.active) * 100 : 0}%`, background: NEW_STRIPES }} />
              </div>
            </div>
          ))}
        </div>
        <Line values={points.map(p => (p.activeAvg == null ? null : p.activeAvg / max))} color="var(--ink)" />
        {h?.activeAvg != null && <Point at={at} height={h.activeAvg / max} color="var(--ink)" />}
        {h && (
          <Tip at={at} bottom={`calc(${(Math.max(h.active, h.activeAvg ?? 0) / max) * 100}% + 10px)`}>
            {bucketLabel(h.bucket, unit)}
            {/* The legend's own squares, then the number for each. */}
            <div style={{ display: "grid", gridTemplateColumns: "14px 1fr auto", alignItems: "center", gap: "3px 7px", marginTop: 4, fontSize: 12, fontWeight: 500 }}>
              {([
                ["Active", fmt(h.active), { height: 12, width: 12, borderRadius: 3, background: ACTIVE_FILL }],
                ["New", fmt(h.signups), { height: 12, width: 12, borderRadius: 3, background: NEW_STRIPES }],
                ...(h.activeAvg != null ? [[average, h.activeAvg.toFixed(1), { height: 2, width: 14, borderRadius: 2, background: "currentColor" }]] : []),
                ["All members", fmt(h.members), {}],
              ] as [string, string, React.CSSProperties][]).map(([label, value, mark]) => (
                <Fragment key={label}>
                  <span style={{ justifySelf: "center", ...mark }} />
                  <span style={{ opacity: 0.85 }}>{label}</span>
                  <span style={{ fontWeight: 700, textAlign: "right", paddingLeft: 10, fontVariantNumeric: "tabular-nums" }}>{value}</span>
                </Fragment>
              ))}
            </div>
          </Tip>
        )}
      </div>
      <Ends points={points} unit={unit} />
      </div>
    </div>
  );
}

// ── Columns: daily (or weekly) bars, optional trailing-average line ──────────

export function Columns({
  points, unit, noun, height = 120, color = "var(--primary)", average, idle,
}: {
  points: { bucket: string; value: number | null }[];
  unit: "day" | "week" | "hour";
  /** "active members", "downloads". */
  noun: string;
  height?: number;
  color?: string;
  /** Draw a trailing average over this many buckets. */
  average?: number;
  /** The line above the chart. */
  idle?: React.ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const max = Math.max(1, ...points.map(p => p.value ?? 0));

  const avg = useMemo(() => {
    if (!average) return null;
    return points.map((_, i) => {
      const win = points.slice(Math.max(0, i - average + 1), i + 1).map(p => p.value).filter((v): v is number => v != null);
      return win.length ? win.reduce((a, b) => a + b, 0) / win.length : null;
    });
  }, [points, average]);

  const h = hover != null ? points[hover] : null;
  const hoverAvg = hover != null ? avg?.[hover] ?? null : null;
  const at = hover != null ? ((hover + 0.5) / n) * 100 : 0;
  const gap = n > 60 ? 1 : 2;

  return (
    <div>
      <div style={readout}>{idle}</div>
      <div style={{ position: "relative", height }} onMouseLeave={() => setHover(null)}>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "flex-end", gap, borderBottom: "0.5px solid var(--hairline)" }}>
          {points.map((p, i) => (
            <div
              key={p.bucket}
              onMouseEnter={() => setHover(i)}
              style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", alignItems: "flex-end", cursor: "default" }}
            >
              <div
                style={{
                  width: "100%",
                  height: p.value == null ? 0 : `${Math.max((p.value / max) * 100, p.value > 0 ? 2 : 0)}%`,
                  // See-through color rather than opacity: fading opacity can make
                  // Safari redraw the average line slightly out of place.
                  background: `color-mix(in srgb, ${color} ${hover == null || hover === i ? (average ? 55 : 90) : 30}%, transparent)`,
                  borderRadius: "3px 3px 0 0",
                }}
              />
            </div>
          ))}
        </div>
        {avg && <Line values={avg.map(v => (v == null ? null : v / max))} />}
        {hoverAvg != null && <Point at={at} height={hoverAvg / max} />}
        {h && (
          // Above the bar, or above the average's point when that's higher.
          <Tip at={at} bottom={`calc(${(Math.max(h.value ?? 0, hoverAvg ?? 0) / max) * 100}% + ${hoverAvg != null ? 10 : 7}px)`}>
            {bucketLabel(h.bucket, unit)} • {h.value == null
              ? (unit === "hour" ? "still to come" : "not reported yet")
              : `${fmt(h.value)} ${h.value === 1 ? noun.replace(/s$/, "") : noun}`}
            {hoverAvg != null && (
              <div style={{ fontSize: 12, fontWeight: 500, opacity: 0.75 }}>
                {hover! >= average! - 1 ? `${average}-${unit} average` : "Average so far"}: {hoverAvg.toFixed(1)}
              </div>
            )}
          </Tip>
        )}
      </div>
      <Ends points={points} unit={unit} />
    </div>
  );
}

// ── Day × hour heatmap (Eastern) ────────────────────────────────────────────

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DOW_LONG = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

function hourName(h: number) {
  const ampm = h < 12 ? "am" : "pm";
  const v = h % 12 === 0 ? 12 : h % 12;
  return `${v} ${ampm}`;
}
/** "8–9 pm", "11 am–12 pm". */
function hourSpan(h: number) {
  const [an, ap] = hourName(h).split(" ");
  const [bn, bp] = hourName((h + 1) % 24).split(" ");
  return ap === bp ? `${an}–${bn} ${bp}` : `${an} ${ap}–${bn} ${bp}`;
}

function heatLevel(v: number, max: number) {
  if (v <= 0) return 0;
  return Math.min(5, Math.max(1, Math.ceil((v / max) * 5)));
}

export function DayHourHeatmap({ cells }: { cells: { dow: number; hour: number; count: number }[] }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const { grid, max, byDay, byHour, total } = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
    for (const c of cells) if (c.dow >= 1 && c.dow <= 7 && c.hour >= 0 && c.hour < 24) grid[c.dow - 1][c.hour] = c.count;
    const byDay = grid.map(r => r.reduce((a, b) => a + b, 0));
    const byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0));
    return { grid, max: Math.max(1, ...grid.flat()), byDay, byHour, total: byDay.reduce((a, b) => a + b, 0) };
  }, [cells]);

  let best = { d: 0, h: 0, v: -1 };
  grid.forEach((r, d) => r.forEach((v, h) => { if (v > best.v) best = { d, h, v }; }));
  const busiestDay = byDay.indexOf(Math.max(...byDay));
  const quietHour = byHour.indexOf(Math.min(...byHour));

  const callouts = total > 0 ? [
    { label: "Busiest hour", value: `${DOW_LONG[best.d]}, ${hourSpan(best.h)}` },
    { label: "Busiest day", value: DOW_LONG[busiestDay] },
    { label: "Quietest hour", value: hourSpan(quietHour) },
  ] : [];

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 520px", minWidth: 0 }}>
        <div style={readout}>
          {hover ? (
            <>
              <span style={{ color: "var(--ink)", fontWeight: 650 }}>{DOW_LONG[hover.d]}, {hourSpan(hover.h)}</span>
              {" · "}{fmt(grid[hover.d][hover.h])} action{grid[hover.d][hover.h] === 1 ? "" : "s"}
            </>
          ) : total > 0 ? `${fmt(total)} actions and app opens, Eastern time` : "Nothing in this range yet"}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "30px repeat(24, minmax(0, 1fr))", gap: 2 }} onMouseLeave={() => setHover(null)}>
          {grid.map((row, d) => (
            <div key={d} style={{ display: "contents" }}>
              <div style={{ fontSize: 11.5, color: "var(--ink-mute)", lineHeight: "16px" }}>{DOW[d]}</div>
              {row.map((v, h) => (
                <div
                  key={h}
                  onMouseEnter={() => setHover({ d, h })}
                  style={{
                    height: 16, borderRadius: 3, background: `var(--heat-${heatLevel(v, max)})`,
                    outline: hover?.d === d && hover?.h === h ? "1.5px solid var(--ink)" : "none", outlineOffset: -1,
                  }}
                />
              ))}
            </div>
          ))}
          <div />
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} style={{ fontSize: 11, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "visible" }}>
              {h % 6 === 0 ? hourName(h).replace(" ", "") : ""}
            </div>
          ))}
        </div>
      </div>
      {callouts.length > 0 && (
        <div style={{ flex: "0 1 200px", display: "flex", flexDirection: "column", gap: 14 }}>
          {callouts.map(c => (
            <div key={c.label}>
              <div style={{ fontSize: 13, color: "var(--ink-mute)" }}>{c.label}</div>
              <div style={{ fontSize: 15.5, fontWeight: 700, color: "var(--ink)" }}>{c.value}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 12-month calendar: active days and streaks ──────────────────────────────

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function YearCalendar({ days, noun = ["active member", "active members"], idle = "Members active each day, Eastern time" }: {
  days: { day: string; count: number }[];
  /** Singular and plural for a day's count. */
  noun?: [string, string];
  idle?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { months, max, stats } = useMemo(() => {
    const parsed = days.map((d, i) => {
      const [y, m, dd] = d.day.split("-").map(Number);
      return { ...d, i, y, m, dd, wd: new Date(Date.UTC(y, m - 1, dd)).getUTCDay() };
    });
    const months: { key: string; name: string; lead: number; cells: typeof parsed }[] = [];
    for (const p of parsed) {
      const key = `${p.y}-${p.m}`;
      let mo = months.at(-1);
      if (!mo || mo.key !== key) {
        mo = { key, name: MONTH_NAMES[p.m - 1].slice(0, 3), lead: p.wd, cells: [] };
        months.push(mo);
      }
      mo.cells.push(p);
    }
    let longest = 0, run = 0;
    for (const p of parsed) { run = p.count > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
    // Current streak: back from today, or from yesterday if today is still empty.
    let current = 0;
    let k = parsed.length - 1;
    if (k >= 0 && parsed[k].count === 0) k--;
    for (; k >= 0 && parsed[k].count > 0; k--) current++;
    const activeDays = parsed.filter(p => p.count > 0).length;
    const peak = parsed.reduce((a, b) => (b.count > a.count ? b : a), parsed[0] ?? { count: 0, day: "" } as (typeof parsed)[number]);
    return {
      months,
      max: Math.max(1, ...parsed.map(p => p.count)),
      stats: { activeDays, total: parsed.length, longest, current, peak },
    };
  }, [days]);

  const h = hover != null ? days[hover] : null;
  const hw = h ? (() => { const [y, m, d] = h.day.split("-").map(Number); return WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; })() : "";

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 32px", marginBottom: 16 }}>
        {[
          { label: "Active days", value: `${fmt(stats.activeDays)} of ${fmt(stats.total)}` },
          { label: "Current streak", value: `${stats.current} day${stats.current === 1 ? "" : "s"}` },
          { label: "Longest streak", value: `${stats.longest} day${stats.longest === 1 ? "" : "s"}` },
          ...(stats.peak && stats.peak.count > 0 ? [{ label: "Busiest day", value: `${dayLabel(stats.peak.day, true)} · ${stats.peak.count}` }] : []),
        ].map(s => (
          <div key={s.label}>
            <div style={{ fontSize: 13, color: "var(--ink-mute)" }}>{s.label}</div>
            <div style={{ fontSize: 17, fontWeight: 750, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{s.value}</div>
          </div>
        ))}
      </div>
      <div style={readout}>
        {h ? (
          <><span style={{ color: "var(--ink)", fontWeight: 650 }}>{hw}, {dayLabel(h.day, true)}</span> · {h.count} {h.count === 1 ? noun[0] : noun[1]}</>
        ) : idle}
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))", gap: "16px 18px" }}
        onMouseLeave={() => setHover(null)}
      >
        {months.map(mo => (
          <div key={mo.key}>
            <div style={{ fontSize: 13, fontWeight: 650, color: "var(--ink-soft)", marginBottom: 5 }}>{mo.name}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 14px)", gap: 3 }}>
              {Array.from({ length: mo.lead }, (_, i) => <div key={`b${i}`} />)}
              {mo.cells.map(c => (
                <div
                  key={c.day}
                  onMouseEnter={() => setHover(c.i)}
                  style={{
                    width: 14, height: 14, borderRadius: 3, background: `var(--heat-${heatLevel(c.count, max)})`,
                    outline: hover === c.i ? "1.5px solid var(--ink)" : "none", outlineOffset: -1,
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
