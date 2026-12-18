"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, History, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Change, DesignationDrift } from "@/app/api/admin/parks/sync/route";
import { BareSections } from "../CollapsibleCard";
import SyncParksPanel from "./SyncParksPanel";
import { FullStampsButton, FullStampSection } from "./FullStamps";
import { AddParkPanel, EditParkPanel, ParkChangeLogPanel } from "./ParkEditor";

// The v2.1 redesign admin Parks page's dialogs (session 43): the NPS sync
// banner and its review, Add park and Change log from the header, and the
// per-park editor (fields, full stamp, history) a table row
// opens. Upload stamps (FullStamps.tsx) sits with them in the header.

const contentClass = "max-h-[88vh] overflow-y-auto sm:max-w-3xl bg-[var(--surface)] border-[var(--hairline)]";

const headerBtn: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 10, cursor: "pointer",
  border: "0.5px solid var(--hairline)", background: "var(--surface)", color: "var(--ink-soft)", fontSize: 13.5, fontWeight: 600,
};

export function ParksHeaderActions() {
  const [open, setOpen] = useState<"add" | "log" | null>(null);
  return (
    <>
      <FullStampsButton />
      <button type="button" style={headerBtn} onClick={() => setOpen("log")}><History style={{ width: 15, height: 15 }} /> Change log</button>
      <button type="button" style={{ ...headerBtn, background: "var(--primary)", color: "#fff", border: "none" }} onClick={() => setOpen("add")}>
        <Plus style={{ width: 15, height: 15 }} /> Add park
      </button>
      <Dialog open={open != null} onOpenChange={o => !o && setOpen(null)}>
        <DialogContent className={contentClass}>
          <DialogTitle className="sr-only">{open === "add" ? "Add park" : "Park change log"}</DialogTitle>
          <DialogDescription className="sr-only">{open === "add" ? "Add a new park" : "Every park change, newest first"}</DialogDescription>
          <BareSections>{open === "add" ? <AddParkPanel /> : open === "log" ? <ParkChangeLogPanel /> : null}</BareSections>
        </DialogContent>
      </Dialog>
    </>
  );
}

type Check = { state: "checking" } | { state: "error"; message: string } | { state: "done"; changes: Change[]; drift: DesignationDrift[] };

/** "3 updates waiting from NPS · Review changes", checked when the page opens. */
export function SyncBanner() {
  const router = useRouter();
  const [check, setCheck] = useState<Check>({ state: "checking" });
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/parks/sync")
      .then(async res => {
        const body = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok) setCheck({ state: "error", message: body?.error ?? "Couldn’t reach NPS" });
        else setCheck({ state: "done", changes: body.changes ?? [], drift: body.drift ?? [] });
      })
      .catch(() => alive && setCheck({ state: "error", message: "Couldn’t reach NPS" }));
    return () => { alive = false; };
  }, [run]);

  const again = () => { setCheck({ state: "checking" }); setRun(r => r + 1); };
  const n = check.state === "done" ? check.changes.length : 0;
  const drift = check.state === "done" ? check.drift.length : 0;
  const waiting = n + drift > 0;

  return (
    <>
      <div
        style={{
          display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 14px", padding: "11px 16px", borderRadius: 14,
          border: `0.5px solid ${waiting ? "color-mix(in srgb, var(--admin-gold) 55%, transparent)" : "var(--hairline)"}`,
          background: waiting ? "color-mix(in srgb, var(--admin-gold) 12%, var(--surface))" : "var(--surface)",
        }}
      >
        <RefreshCw className={check.state === "checking" ? "animate-spin" : undefined} style={{ width: 16, height: 16, color: waiting ? "var(--admin-gold-ink)" : "var(--ink-mute)" }} />
        <span style={{ flex: 1, minWidth: 200, fontSize: 14, color: "var(--ink-soft)" }}>
          {check.state === "checking" && "Checking NPS for updates…"}
          {check.state === "error" && <>NPS check failed: {check.message}</>}
          {check.state === "done" && (waiting ? (
            <><b style={{ color: "var(--ink)" }}>{n} {n === 1 ? "update" : "updates"} waiting from NPS</b>{drift > 0 && <> · {drift} designation {drift === 1 ? "mismatch" : "mismatches"}</>}</>
          ) : "Up to date with NPS")}
        </span>
        {check.state === "done" && waiting && (
          <button type="button" onClick={() => setOpen(true)} style={{ ...headerBtn, padding: "5px 12px", color: "var(--admin-gold-ink)", fontWeight: 700 }}>Review changes</button>
        )}
        {/* Always there (disabled while checking) so the banner keeps one height. */}
        <button
          type="button" onClick={again} disabled={check.state === "checking"}
          style={{ ...headerBtn, padding: "5px 12px", ...(check.state === "checking" && { opacity: 0.5, cursor: "default" }) }}
        >Check again</button>
      </div>
      <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) { router.refresh(); again(); } }}>
        <DialogContent className={contentClass}>
          <DialogTitle className="sr-only">Sync from NPS</DialogTitle>
          <DialogDescription className="sr-only">Review NPS changes before applying them</DialogDescription>
          {check.state === "done" && (
            <BareSections><SyncParksPanel initial={{ changes: check.changes, drift: check.drift }} /></BareSections>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

interface ParkOption { park_code: string; name: string; designation: string | null; is_national_park: boolean }

/** The per-park editor a table row opens (?edit=code): fields and history, then the full stamp. */
export function ParkEditDialog({ code, name, parks, closeHref }: { code: string; name: string; parks: ParkOption[]; closeHref: string }) {
  const router = useRouter();
  return (
    <Dialog open onOpenChange={o => !o && router.push(closeHref, { scroll: false })}>
      <DialogContent className={contentClass}>
        <DialogTitle style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>{name}</DialogTitle>
        <DialogDescription className="sr-only">Edit {name}</DialogDescription>
        <BareSections>
          <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
            <EditParkPanel key={code} parks={parks} initialCode={code} locked />
            <FullStampSection key={`s-${code}`} parkCode={code} parkName={name} />
          </div>
        </BareSections>
      </DialogContent>
    </Dialog>
  );
}
