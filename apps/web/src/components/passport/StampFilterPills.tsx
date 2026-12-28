"use client";

import { stampFilterOptions, type StampFilter } from "@parkquest/types";

/** All, National Parks, or Other areas over a passport's stamps. Nothing when they're all one kind. */
export function StampFilterPills({ stamps, value, onChange }: {
  stamps: { is_national_park: boolean }[];
  value: StampFilter;
  onChange: (f: StampFilter) => void;
}) {
  const options = stampFilterOptions(stamps);
  if (!options) return null;
  return (
    <div role="radiogroup" aria-label="Which stamps to show" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map(o => {
        const on = value === o.key;
        return (
          <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.key)} style={{
            padding: "7px 13px", borderRadius: 100, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700,
            border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`, background: on ? "var(--primary)" : "var(--surface)", color: on ? "#FFFBF1" : "var(--ink-soft)",
          }}>{o.label} {o.count}</button>
        );
      })}
    </div>
  );
}
