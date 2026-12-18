"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

// All parks filters on the web Explore (v2.1 redesign, session 33): a Dialog
// laid out like the app's filters sheet (components/ParkFiltersSheet.tsx,
// itself Map options' Mail-style rows): Show (status, with counts), Region,
// Activities and Topics. The long lists show a handful plus what you've
// picked, with "Show all" for the rest. Changes apply at once.

const PREVIEW = 6;

export interface StatusOption { key: string; label: string; count: number; dot?: string }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  statuses: StatusOption[];
  status: string;
  onStatus: (key: string) => void;
  regions: string[];
  region: string;
  onRegion: (r: string) => void;
  activities: string[];
  pickedActivities: string[];
  onToggleActivity: (a: string) => void;
  topics: string[];
  pickedTopics: string[];
  onToggleTopic: (t: string) => void;
  listsLoading: boolean;
  hasFilter: boolean;
  onReset: () => void;
}

function Row({ label, count, checked, onClick, first, dot }: {
  label: string; count?: number; checked: boolean; onClick: () => void; first: boolean; dot?: string;
}) {
  return (
    <button
      onClick={onClick}
      role="menuitemcheckbox"
      aria-checked={checked}
      className="pq-filter-row"
      style={{
        width: "100%", display: "flex", alignItems: "center", gap: 12, background: "transparent", border: 0,
        cursor: "pointer", fontFamily: "inherit", textAlign: "left", padding: "0 16px",
      }}
    >
      {dot && <span style={{ width: 10, height: 10, borderRadius: 5, background: dot, flexShrink: 0 }} />}
      <span style={{
        flex: 1, display: "flex", alignItems: "center", gap: 10, minHeight: 46,
        borderTop: first ? "none" : "0.5px solid var(--hairline)",
      }}>
        <span style={{ flex: 1, fontSize: 15.5, color: "var(--ink)" }}>{label}</span>
        {count != null && <span style={{ fontSize: 14, color: "var(--ink-mute)", fontVariantNumeric: "tabular-nums" }}>{count}</span>}
        <span style={{ width: 20, display: "flex", justifyContent: "center", color: "var(--primary)" }}>
          {checked && <Check size={18} strokeWidth={2.4} />}
        </span>
      </span>
    </button>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ padding: "0 16px", fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>{title}</div>
      <div style={{ borderRadius: 18, background: "var(--surface)", overflow: "hidden", border: "0.5px solid var(--hairline)" }}>{children}</div>
    </div>
  );
}

function LongList({ title, all, picked, onToggle, loading }: {
  title: string; all: string[]; picked: string[]; onToggle: (v: string) => void; loading: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const ordered = [...picked.filter(p => all.includes(p)), ...all.filter(a => !picked.includes(a))];
  const shown = expanded ? ordered : ordered.slice(0, Math.max(PREVIEW, picked.length));
  return (
    <Group title={`${title}${picked.length ? ` · ${picked.length}` : ""}`}>
      {loading ? (
        <div style={{ padding: "13px 16px", fontSize: 15, color: "var(--ink-mute)" }}>Loading…</div>
      ) : (
        <>
          {shown.map((v, i) => (
            <Row key={v} label={v} checked={picked.includes(v)} onClick={() => onToggle(v)} first={i === 0} />
          ))}
          {ordered.length > PREVIEW && (
            <button
              onClick={() => setExpanded(e => !e)}
              style={{
                width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "13px 16px", border: 0, borderTop: "0.5px solid var(--hairline)", background: "transparent",
                cursor: "pointer", fontFamily: "inherit", fontSize: 15.5, fontWeight: 600, color: "var(--primary)",
              }}
            >
              {expanded ? "Show fewer" : `Show all ${ordered.length}`}
              {expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </button>
          )}
        </>
      )}
    </Group>
  );
}

export function ParkFiltersDialog(p: Props) {
  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[86vh] overflow-y-auto rounded-[22px] border-[var(--hairline)] bg-[var(--bg)] p-0 sm:max-w-[520px]"
      >
        <div style={{
          position: "sticky", top: 0, zIndex: 1, background: "var(--bg)",
          display: "flex", alignItems: "center", padding: "16px 16px 10px",
        }}>
          <div style={{ width: 64 }}>
            {p.hasFilter && (
              <button onClick={p.onReset} style={{ background: "none", border: 0, cursor: "pointer", fontSize: 15, fontWeight: 600, color: "var(--accent)", fontFamily: "inherit", padding: 0 }}>
                Reset
              </button>
            )}
          </div>
          <DialogTitle style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 700, color: "var(--ink)" }}>Filters</DialogTitle>
          <div style={{ width: 64, display: "flex", justifyContent: "flex-end" }}>
            <button
              onClick={() => p.onOpenChange(false)}
              aria-label="Done"
              style={{ width: 40, height: 40, borderRadius: 20, border: 0, cursor: "pointer", background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <Check size={20} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <style>{`.pq-filter-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
        <div style={{ display: "flex", flexDirection: "column", gap: 22, padding: "8px 16px 24px" }}>
          {p.statuses.length > 0 && (
            <Group title="Show">
              {p.statuses.map((s, i) => (
                <Row key={s.key} label={s.label} count={s.count} dot={s.dot} checked={s.key === p.status} onClick={() => p.onStatus(s.key)} first={i === 0} />
              ))}
            </Group>
          )}
          <Group title="Region">
            <Row label="Anywhere" checked={p.region === "all"} onClick={() => p.onRegion("all")} first />
            {p.regions.map(r => (
              <Row key={r} label={r} checked={p.region === r} onClick={() => p.onRegion(r)} first={false} />
            ))}
          </Group>
          <LongList title="Activities" all={p.activities} picked={p.pickedActivities} onToggle={p.onToggleActivity} loading={p.listsLoading} />
          <LongList title="Topics" all={p.topics} picked={p.pickedTopics} onToggle={p.onToggleTopic} loading={p.listsLoading} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
