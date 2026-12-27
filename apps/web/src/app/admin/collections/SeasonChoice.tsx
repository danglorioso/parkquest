"use client";

import { DAYS_IN_MONTH, inSeason, monthDayText, type Season } from "@/lib/season";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");
const select: React.CSSProperties = {
  height: 40, borderRadius: 10, border: "0.5px solid var(--hairline)", background: "var(--surface)", padding: "0 10px", fontSize: 14, color: "var(--ink)", cursor: "pointer",
};

function MonthDay({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  const [m, d] = value.split("-").map(Number);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: 14, color: "var(--ink-soft)" }}>{name}</span>
      <select aria-label={`${name} month`} style={select} value={m}
        onChange={e => { const next = Number(e.target.value); onChange(`${pad(next)}-${pad(Math.min(d, DAYS_IN_MONTH[next - 1]))}`); }}>
        {MONTHS.map((t, i) => <option key={t} value={i + 1}>{t}</option>)}
      </select>
      <select aria-label={`${name} day`} style={select} value={d} onChange={e => onChange(`${pad(m)}-${pad(Number(e.target.value))}`)}>
        {Array.from({ length: DAYS_IN_MONTH[m - 1] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
    </span>
  );
}

/** All year, or the same part of every year. */
export function SeasonChoice({ value, onChange }: { value: Season; onChange: (s: Season) => void }) {
  const { season_start: from, season_end: to } = value;
  const on = !!from && !!to;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--ink)", cursor: "pointer" }}>
        <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked ? { season_start: "03-01", season_end: "05-31" } : { season_start: null, season_end: null })} />
        Only show it for part of the year
      </label>
      {on && (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px" }}>
            <MonthDay name="From" value={from} onChange={v => onChange({ season_start: v, season_end: to })} />
            <MonthDay name="Through" value={to} onChange={v => onChange({ season_start: from, season_end: v })} />
          </div>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "var(--ink-mute)" }}>
            On Explore {monthDayText(from)} through {monthDayText(to)}, every year. {inSeason(value) ? "Today is in its season." : "Today is out of its season."} The rest of the year it leaves Explore, but shared links to it still open.
          </p>
        </>
      )}
    </div>
  );
}
