"use client";

import { Check, ChevronDown, SlidersHorizontal, Search } from "lucide-react";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PARK_TYPES } from "@/components/desktop/MapParkTypesControl";
import { LABEL_FONT_MAX, LABEL_FONT_MIN } from "@/components/desktop/MapLabelsControl";

// The web map's controls in the v2.1 redesign (session 34; design doc: Web →
// Map): "Showing: … ▾" at the top left (a DropdownMenu of every designation
// with counts), "Find a park" in the middle (opens the ⌘K palette), and the
// Map options Popover from the sliders button atop the right-hand stack
// (Show, and the park-name labels), as in the app's Map options sheet.

const glass: React.CSSProperties = {
  background: "color-mix(in srgb, var(--surface) 88%, transparent)",
  backdropFilter: "blur(20px) saturate(160%)",
  WebkitBackdropFilter: "blur(20px) saturate(160%)",
  border: "0.5px solid var(--hairline)",
  boxShadow: "0 4px 14px rgba(0,0,0,0.1)",
};

/** The round buttons of the right-hand stack and the locate button. */
export const MAP_BUTTON: React.CSSProperties = {
  ...glass,
  width: 42, height: 42, borderRadius: 21, cursor: "pointer", padding: 0,
  display: "flex", alignItems: "center", justifyContent: "center",
  color: "var(--ink)", fontSize: 20, fontWeight: 500, fontFamily: "inherit", lineHeight: 1,
};

export function MapShowingMenu({ enabled, counts, onToggle, onToggleAll }: {
  enabled: Set<string>;
  counts: Record<string, number>;
  onToggle: (key: string) => void;
  onToggleAll: () => void;
}) {
  const allOn = enabled.size === PARK_TYPES.length;
  const label = allOn
    ? "All Park Areas"
    : enabled.size === 1
      ? (PARK_TYPES.find(t => enabled.has(t.key))?.label ?? "1 park type")
      : `${enabled.size} park types`;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button style={{
          ...glass, height: 40, borderRadius: 20, padding: "0 14px", cursor: "pointer", fontFamily: "inherit",
          display: "flex", alignItems: "center", gap: 6, fontSize: 14.5, color: "var(--ink)",
        }}>
          <span style={{ color: "var(--ink-mute)" }}>Showing:</span>
          <span style={{ fontWeight: 700 }}>{label}</span>
          <ChevronDown size={15} strokeWidth={2.2} style={{ color: "var(--ink-mute)" }} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[280px]">
        <DropdownMenuCheckboxItem checked={allOn} onSelect={e => { e.preventDefault(); onToggleAll(); }}>
          <span style={{ flex: 1 }}>All Park Areas</span>
          <span style={{ color: "var(--ink-mute)", fontSize: 13 }}>{total}</span>
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {PARK_TYPES.map(t => (
          <DropdownMenuCheckboxItem
            key={t.key}
            checked={enabled.has(t.key)}
            onSelect={e => { e.preventDefault(); onToggle(t.key); }}
          >
            <span style={{ flex: 1 }}>{t.label}</span>
            <span style={{ color: "var(--ink-mute)", fontSize: 13 }}>{counts[t.key] ?? 0}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FindAParkButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        ...glass, height: 40, borderRadius: 20, padding: "0 16px", cursor: "pointer", fontFamily: "inherit",
        display: "flex", alignItems: "center", gap: 8, fontSize: 14.5, color: "var(--ink-mute)", minWidth: 240,
      }}
    >
      <Search size={16} strokeWidth={2.1} />
      <span style={{ flex: 1, minWidth: 0, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Find a park</span>
      <kbd className="pq-kbd-hint" style={{ fontFamily: "inherit", fontSize: 11.5, fontWeight: 600, padding: "1px 6px", borderRadius: 5, background: "var(--surface-alt)" }}>⌘K</kbd>
    </button>
  );
}

export interface StatusChoice { key: string; label: string; count: number; dot: string }

/**
 * The status filter at the top left (design, Web → Map): one glass bar of
 * "64 All · 16 Visited · 1 Bucket list · 48 To go", each with its dot, the
 * chosen one on a lighter segment. The same choice as Map options' Show.
 * On a narrow screen it scrolls sideways rather than wrapping.
 */
export function MapStatusBar({ statuses, status, onStatus }: {
  statuses: StatusChoice[];
  status: string;
  onStatus: (key: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Show"
      className="pq-status-bar"
      style={{
        ...glass, height: 40, boxSizing: "border-box", borderRadius: 14, padding: 4,
        display: "flex", gap: 2, maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none",
      }}
    >
      {statuses.map(s => {
        const on = s.key === status;
        return (
          <button
            key={s.key}
            role="radio"
            aria-checked={on}
            data-on={on || undefined}
            onClick={() => { if (!on) onStatus(s.key); }}
            className="pq-status-seg"
            style={{
              display: "flex", alignItems: "center", gap: 7, padding: "0 11px", borderRadius: 10, border: 0, flexShrink: 0,
              cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap",
              background: on ? "color-mix(in srgb, var(--ink) 10%, transparent)" : "transparent",
            }}
          >
            <span style={{ width: 9, height: 9, borderRadius: 5, background: s.dot, flexShrink: 0 }} />
            <span><span style={{ fontVariantNumeric: "tabular-nums" }}>{s.count}</span> {s.label}</span>
          </button>
        );
      })}
      <style>{`.pq-status-bar::-webkit-scrollbar { display: none } .pq-status-seg:not([data-on]):hover { background: color-mix(in srgb, var(--ink) 5%, transparent) !important }`}</style>
    </div>
  );
}

export function MapOptionsPopover({
  statuses, status, onStatus, labelsEnabled, onLabelsEnabled, labelSize, onLabelSize,
}: {
  statuses: StatusChoice[];
  status: string;
  onStatus: (key: string) => void;
  labelsEnabled: boolean;
  onLabelsEnabled: (v: boolean) => void;
  labelSize: number;
  onLabelSize: (v: number) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button style={MAP_BUTTON} aria-label="Map options">
          <SlidersHorizontal size={18} strokeWidth={2} />
        </button>
      </PopoverTrigger>
      <PopoverContent side="left" align="end" sideOffset={10} className="w-[300px] rounded-[18px] border-[var(--hairline)] bg-[var(--bg)] p-0">
        <div style={{ padding: "14px 16px 6px", fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>Map options</div>
        <div style={{ padding: "4px 12px 14px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ padding: "0 6px 6px", fontSize: 13.5, fontWeight: 600, color: "var(--ink-mute)" }}>Show</div>
            <div style={{ borderRadius: 14, background: "var(--surface)", border: "0.5px solid var(--hairline)", overflow: "hidden" }}>
              {statuses.map((s, i) => (
                <button
                  key={s.key}
                  onClick={() => onStatus(s.key)}
                  role="menuitemradio"
                  aria-checked={s.key === status}
                  className="pq-opt-row"
                  style={{
                    width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "0 12px", minHeight: 42,
                    background: "transparent", border: 0, borderTop: i ? "0.5px solid var(--hairline)" : "none",
                    cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: 5, background: s.dot, flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: 14.5, color: "var(--ink)" }}>{s.label}</span>
                  <span style={{ fontSize: 13, color: "var(--ink-mute)", fontVariantNumeric: "tabular-nums" }}>{s.count}</span>
                  <span style={{ width: 16, color: "var(--primary)" }}>{s.key === status && <Check size={16} strokeWidth={2.4} />}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div style={{ padding: "0 6px 6px", fontSize: 13.5, fontWeight: 600, color: "var(--ink-mute)" }}>Labels</div>
            <div style={{ borderRadius: 14, background: "var(--surface)", border: "0.5px solid var(--hairline)", overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px", minHeight: 44 }}>
                <span style={{ flex: 1, fontSize: 14.5, color: "var(--ink)" }}>Show park names</span>
                <button
                  role="switch"
                  aria-checked={labelsEnabled}
                  aria-label="Show park names"
                  onClick={() => onLabelsEnabled(!labelsEnabled)}
                  style={{
                    width: 42, height: 25, borderRadius: 13, border: 0, cursor: "pointer", padding: 2,
                    background: labelsEnabled ? "var(--primary)" : "var(--surface-alt)", transition: "background 150ms",
                    display: "flex", justifyContent: labelsEnabled ? "flex-end" : "flex-start",
                  }}
                >
                  <span style={{ width: 21, height: 21, borderRadius: 11, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" }} />
                </button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 12px 10px", borderTop: "0.5px solid var(--hairline)", opacity: labelsEnabled ? 1 : 0.4 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-mute)" }}>A</span>
                <input
                  type="range"
                  min={LABEL_FONT_MIN}
                  max={LABEL_FONT_MAX}
                  step={0.5}
                  value={labelSize}
                  disabled={!labelsEnabled}
                  onChange={e => onLabelSize(parseFloat(e.target.value))}
                  aria-label="Label size"
                  style={{ flex: 1, accentColor: "var(--primary)" }}
                />
                <span style={{ fontSize: 18, fontWeight: 600, color: "var(--ink-mute)" }}>A</span>
              </div>
            </div>
          </div>
        </div>
        <style>{`.pq-opt-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
      </PopoverContent>
    </Popover>
  );
}

/** The status legend beside the locate button: what the pin colors mean. */
export function MapLegend() {
  const items = [["var(--visited)", "Stamped"], ["var(--bucket)", "Bucket list"], ["var(--unvisited)", "To go"]];
  return (
    <div style={{ ...glass, height: 42, borderRadius: 21, padding: "0 14px", display: "flex", alignItems: "center", gap: 12, fontSize: 13, color: "var(--ink-soft)" }}>
      {items.map(([c, l]) => (
        <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 5, background: c }} />{l}
        </span>
      ))}
    </div>
  );
}
