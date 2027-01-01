"use client";

import { useState } from "react";
import { ChevronDown, CircleMinus, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { ALERT_LABELS, ALERTS_SHOWN, type AlertKind, type ParkAlert } from "@parkquest/types";

// A park's NPS alerts, the app's list (apps/mobile/components/AlertList.tsx):
// each shows its title, and opens to the details. Used for the banner at the
// top of the park page (dangers and closures) and its Alerts section (the rest).

const LOOK: Record<AlertKind, { Icon: LucideIcon; color: string }> = {
  danger: { Icon: TriangleAlert, color: "#C0453A" },
  closure: { Icon: CircleMinus, color: "#C0453A" },
  caution: { Icon: TriangleAlert, color: "var(--status-warning)" },
  info: { Icon: Info, color: "var(--ink-mute)" },
};

export function AlertList({ alerts }: { alerts: readonly ParkAlert[] }) {
  const [all, setAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // One more than the limit shows as is: "Show 1 more" would take its place.
  const limit = alerts.length <= ALERTS_SHOWN + 1 ? alerts.length : ALERTS_SHOWN;
  const shown = all ? alerts : alerts.slice(0, limit);

  return (
    <div style={{ background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 14, padding: "4px 16px" }}>
      {shown.map((a, i) => {
        const { Icon, color } = LOOK[a.kind];
        const open = openId === a.id;
        const hasMore = !!(a.description || a.url);
        return (
          <div key={a.id} style={{ borderTop: i > 0 ? "0.5px solid var(--hairline)" : undefined }}>
            <button
              onClick={() => setOpenId(open ? null : a.id)}
              disabled={!hasMore}
              aria-expanded={hasMore ? open : undefined}
              style={{ display: "flex", alignItems: "flex-start", gap: 12, width: "100%", padding: "12px 0", background: "none", border: 0, textAlign: "left", fontFamily: "inherit", cursor: hasMore ? "pointer" : "default" }}
            >
              <Icon size={19} strokeWidth={2.2} aria-hidden style={{ color, flexShrink: 0, marginTop: 1 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 700, lineHeight: 1.35, color: "var(--ink)", overflowWrap: "anywhere" }}>{a.title}</span>
                <span style={{ display: "block", fontSize: 13, marginTop: 2, color: "var(--ink-mute)" }}>{ALERT_LABELS[a.kind]}</span>
              </span>
              {hasMore && (
                <ChevronDown size={15} strokeWidth={2.2} aria-hidden style={{ color: "var(--ink-mute)", flexShrink: 0, marginTop: 3, transform: open ? "rotate(180deg)" : undefined, transition: "transform 0.15s ease" }} />
              )}
            </button>
            {open && (
              <div style={{ padding: "0 0 14px 31px", fontSize: 14, lineHeight: 1.55, color: "var(--ink-soft)", overflowWrap: "anywhere" }}>
                {a.description && <div style={{ whiteSpace: "pre-line" }}>{a.description}</div>}
                {a.url && (
                  <a href={a.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: a.description ? 8 : 0, fontWeight: 600, color: "var(--primary)" }}>
                    More from NPS
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}
      {alerts.length > limit && (
        <button
          onClick={() => setAll(v => !v)}
          style={{ display: "block", width: "100%", padding: "11px 0", background: "none", border: 0, borderTop: "0.5px solid var(--hairline)", textAlign: "left", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "var(--primary)", cursor: "pointer" }}
        >
          {all ? "Show less" : `Show ${alerts.length - limit} more`}
        </button>
      )}
    </div>
  );
}
