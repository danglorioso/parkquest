"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { INTERESTS, type InterestId } from "@parkquest/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { LineIcon } from "@/components/LineIcon";
import { useToast } from "@/components/ToastProvider";
import {
  activeInterests, cachedInterests, loadInterests, onOpenInterestsDialog, saveInterests,
} from "@/lib/interests.client";

// Interests (v2.1 redesign, web): a Dialog opened from Explore's "Edit", the
// interests check-in, and the account menu's Interests row (design doc: Web →
// Interests). The same tiles as the app, three to a row. Changes save when
// it closes, however it closes; answering from the check-in also dismisses
// the check-in card. Mounted once by the signed-in shell.

export function InterestsDialogHost() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<InterestId>>(new Set());
  const initial = useRef<string>("");
  const fromCheckIn = useRef(false);

  useEffect(() => onOpenInterestsDialog(async (opts) => {
    fromCheckIn.current = !!opts.fromCheckIn;
    const s = cachedInterests() ?? (await loadInterests());
    const ids = new Set(activeInterests(s));
    initial.current = [...ids].sort().join();
    setPicked(ids);
    setOpen(true);
  }), []);

  const close = () => {
    setOpen(false);
    const ids = INTERESTS.map(i => i.id).filter(id => picked.has(id));
    const changed = ids.slice().sort().join() !== initial.current;
    if (!changed && !fromCheckIn.current) return;
    saveInterests({
      interests: ids,
      ...(fromCheckIn.current && { check_in_dismissed: true as const }),
    }).then(ok => {
      if (!ok) toast("Could not save your interests", "error");
      else if (changed) toast("Interests saved");
    });
  };

  const toggle = (id: InterestId) => setPicked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) close(); }}>
      <DialogContent
        className="pq-sheet max-h-[88vh] overflow-y-auto rounded-[20px] border-[var(--hairline)] bg-[var(--bg)] p-0 sm:max-w-[760px]"
        overlayClassName="pq-sheet-overlay"
        showCloseButton={false}
      >
        <div style={{ padding: "26px 26px 0", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
          <div>
            <DialogTitle style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)" }}>Interests</DialogTitle>
            <DialogDescription style={{ fontSize: 14.5, color: "var(--ink-soft)", marginTop: 4 }}>
              These shape Picked for you on Explore. Pick as many as you like.
            </DialogDescription>
          </div>
          <button
            onClick={close}
            aria-label="Save interests"
            style={{
              width: 40, height: 40, borderRadius: 20, border: 0, cursor: "pointer", flexShrink: 0,
              background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Check size={20} strokeWidth={2.4} />
          </button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10, padding: 26 }}>
          {INTERESTS.map(i => {
            const on = picked.has(i.id);
            return (
              <button
                key={i.id}
                onClick={() => toggle(i.id)}
                role="checkbox"
                aria-checked={on}
                style={{
                  position: "relative", textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                  borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 12,
                  background: on ? "color-mix(in srgb, var(--visited) 10%, var(--surface))" : "var(--surface)",
                  border: on ? "1.5px solid var(--visited)" : "0.5px solid var(--hairline)",
                }}
              >
                <span style={{
                  width: 42, height: 42, borderRadius: 13, display: "flex", alignItems: "center", justifyContent: "center",
                  background: on ? "var(--visited)" : "var(--surface-alt)",
                }}>
                  <LineIcon name={i.icon} size={21} color={on ? "#FFFBF1" : "var(--ink-soft)"} />
                </span>
                <span>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>{i.label}</span>
                  <span style={{ display: "block", fontSize: 12.5, lineHeight: "17px", color: "var(--ink-mute)", marginTop: 2 }}>{i.description}</span>
                </span>
                <span style={{
                  position: "absolute", top: 12, right: 12, width: 22, height: 22, borderRadius: 11,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  border: on ? "none" : "1.5px solid var(--hairline)", background: on ? "var(--visited)" : "transparent",
                }}>
                  {on && <Check size={13} strokeWidth={3} color="#FFFBF1" />}
                </span>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
