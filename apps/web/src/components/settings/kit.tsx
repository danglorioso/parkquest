"use client";

import React from "react";
import { Check, ChevronRight } from "lucide-react";
import { Switch } from "@/components/log/fields";

// Shared pieces of the web Settings page (v2.1 redesign, session 38), the
// app's components/SettingsKit.tsx: grouped cards with a muted sentence-case
// title above and an optional note below, and the rows inside them.

export function Group({ title, note, right, children }: { title?: string; note?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 26 }}>
      {(title || right) && (
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, margin: "0 4px 8px" }}>
          {title && <h3 style={{ fontSize: 14, fontWeight: 600, color: "var(--ink-mute)", margin: 0 }}>{title}</h3>}
          {right}
        </div>
      )}
      <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 18, overflow: "hidden" }}>
        {React.Children.toArray(children).filter(Boolean).map((child, i) => (
          <div key={i} style={{ borderTop: i ? "0.5px solid var(--hairline-soft)" : "none" }}>{child}</div>
        ))}
      </div>
      {note && <p style={{ fontSize: 13, lineHeight: "18px", color: "var(--ink-mute)", margin: "8px 4px 0" }}>{note}</p>}
    </section>
  );
}

const rowBase: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 52, padding: "11px 16px", boxSizing: "border-box",
  background: "none", border: 0, textAlign: "left", fontFamily: "inherit", color: "var(--ink)",
};

export function RowText({ label, sub, tone }: { label: React.ReactNode; sub?: React.ReactNode; tone?: "danger" }) {
  return (
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: tone === "danger" ? "#E5484D" : "var(--ink)" }}>{label}</span>
      {sub && <span style={{ display: "block", fontSize: 13, lineHeight: "18px", color: "var(--ink-mute)", marginTop: 1 }}>{sub}</span>}
    </span>
  );
}

/** A row that does something: a link-style chevron, or a value on the right. */
export function Row({ label, sub, value, icon, onClick, tone, chevron = true, disabled }: {
  label: React.ReactNode; sub?: React.ReactNode; value?: React.ReactNode; icon?: React.ReactNode;
  onClick?: () => void; tone?: "danger"; chevron?: boolean; disabled?: boolean;
}) {
  const inner = (
    <>
      {icon}
      <RowText label={label} sub={sub} tone={tone} />
      {value && <span style={{ fontSize: 14, color: "var(--ink-mute)", whiteSpace: "nowrap" }}>{value}</span>}
      {onClick && chevron && <ChevronRight size={16} color="var(--ink-mute)" />}
    </>
  );
  return onClick
    ? <button type="button" className="pq-set-row" disabled={disabled} onClick={onClick} style={{ ...rowBase, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1 }}>{inner}</button>
    : <div style={rowBase}>{inner}</div>;
}

export function SwitchRow({ label, sub, checked, onChange, disabled }: {
  label: string; sub?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <div style={{ ...rowBase, opacity: disabled ? 0.45 : 1, pointerEvents: disabled ? "none" : "auto" }}>
      <RowText label={label} sub={sub} />
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/** One choice in a single-choice list: icon tile (green when chosen), text, ✓. */
export function RadioRow({ label, sub, icon, checked, onClick }: {
  label: string; sub?: string; icon?: React.ReactNode; checked: boolean; onClick: () => void;
}) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="pq-set-row" onClick={onClick} style={{ ...rowBase, cursor: "pointer" }}>
      {icon && (
        <span style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: checked ? "var(--visited)" : "var(--surface-alt)", color: checked ? "#FFFFFF" : "var(--ink-soft)" }}>
          {icon}
        </span>
      )}
      <RowText label={label} sub={sub} />
      {checked && <Check size={19} strokeWidth={2.6} color="var(--visited)" />}
    </button>
  );
}

/** A small action pill on the right of a row. */
export function Pill({ children, onClick, tone = "plain", disabled }: { children: React.ReactNode; onClick?: () => void; tone?: "plain" | "danger" | "primary"; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} style={{
      height: 32, padding: "0 13px", borderRadius: 16, cursor: disabled ? "default" : "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0,
      border: tone === "danger" ? "1px solid color-mix(in srgb, #E5484D 55%, transparent)" : tone === "primary" ? "none" : "0.5px solid var(--hairline)",
      background: tone === "primary" ? "var(--primary)" : "var(--bg)", color: tone === "danger" ? "#E5484D" : tone === "primary" ? "#FFFBF1" : "var(--ink)",
      opacity: disabled ? 0.45 : 1,
    }}>{children}</button>
  );
}

export const settingsCss = `.pq-set-row:hover:not(:disabled) { background: color-mix(in srgb, var(--primary) 5%, transparent) !important }`;
