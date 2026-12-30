"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Stamp, Upload, Trash2, Check, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  recolorStampSvg, stampFileParkCode, stampImagePath, stampInk, stampSvgInk, STAMP_SURFACES, type StampTheme,
} from "@parkquest/types";
import { refreshStampVersions } from "@/lib/stampVersions.client";

// Full park stamps in the v2.1 redesign admin (see packages/types/src/
// parkStamps.ts): Upload stamps in the Parks header takes a whole folder of
// stamp SVGs at once, matched to parks by file name, and each park's editor
// shows its stamp with Replace and Remove. Every preview shows the stamp on
// the lightest and darkest page it can land on, in the ink each one gets.

interface ParkOpt { park_code: string; name: string; is_national_park: boolean }
interface StampRow { park_code: string; ink: string; version: string }

const btn: CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 10, cursor: "pointer",
  border: "0.5px solid var(--hairline)", background: "var(--surface)", color: "var(--ink-soft)", fontSize: 13.5, fontWeight: 600,
};
const primaryBtn: CSSProperties = { ...btn, background: "var(--primary)", color: "#fff", border: "none" };
const contentClass = "max-h-[88vh] overflow-y-auto sm:max-w-4xl bg-[var(--surface)] border-[var(--hairline)]";

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** The stamp on the darkest light page and the lightest dark one. */
function Swatches({ src, size = 64 }: { src: (theme: StampTheme) => string; size?: number }) {
  return (
    <div style={{ display: "flex", borderRadius: 10, overflow: "hidden", border: "0.5px solid var(--hairline)", flexShrink: 0 }}>
      {(["light", "dark"] as const).map(t => (
        <div key={t} style={{ background: STAMP_SURFACES[t], padding: 6 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(t)} alt="" width={size} height={size} style={{ display: "block" }} />
        </div>
      ))}
    </div>
  );
}

const localSrc = (svg: string, ink: string | null) => (t: StampTheme) => dataUrl(recolorStampSvg(svg, stampInk(ink ?? "#3A3A3A", t)));

function useParksAndStamps() {
  const [parks, setParks] = useState<ParkOpt[] | null>(null);
  const [stamps, setStamps] = useState<Map<string, StampRow>>(new Map());
  const reload = () =>
    fetch("/api/admin/parks/stamps").then(r => r.json()).then((d: { stamps?: StampRow[] }) =>
      setStamps(new Map((d.stamps ?? []).map(s => [s.park_code, s]))));
  useEffect(() => {
    fetch("/api/admin/parks?sort=name&dir=asc").then(r => r.json()).then((d: { parks?: ParkOpt[] }) =>
      setParks([...(d.parks ?? [])].sort((a, b) => Number(b.is_national_park) - Number(a.is_national_park) || a.name.localeCompare(b.name))));
    void reload();
  }, []);
  return { parks, stamps, reload };
}

async function putStamp(code: string, svg: string): Promise<{ ok: true; warnings: string[] } | { ok: false; error: string }> {
  const res = await fetch(`/api/admin/parks/${code}/stamp`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ svg }),
  }).catch(() => null);
  const body = await res?.json().catch(() => null);
  if (!res?.ok) return { ok: false, error: body?.error ?? "Upload failed" };
  return { ok: true, warnings: body?.warnings ?? [] };
}

const rootParkCode = (svg: string) => /<svg\b[^>]*\sdata-park-code\s*=\s*["']([^"']+)["']/.exec(svg)?.[1] ?? null;

// ── Upload stamps (header) ───────────────────────────────────────────────────

interface Item {
  id: number;
  fileName: string;
  svg: string;
  ink: string | null;
  code: string;
  status: "ready" | "saving" | "saved" | "error";
  message?: string;
  warnings?: string[];
}

export function FullStampsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" style={btn} onClick={() => setOpen(true)}><Stamp style={{ width: 15, height: 15 }} /> Upload stamps</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={contentClass}>
          <DialogTitle style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>Upload stamps</DialogTitle>
          <DialogDescription style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.45 }}>
            Whole-stamp SVGs, one ink in currentColor with the park’s ink as the root color. Each file finds its park by name
            (acad.svg) or its data-park-code. Light and dark inks come from the stamp’s own color. Stamps show in the v2.1 redesign only.
          </DialogDescription>
          {open && <BulkUploader />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function BulkUploader() {
  const router = useRouter();
  const { parks, stamps, reload } = useParksAndStamps();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const byCode = useMemo(() => new Map((parks ?? []).map(p => [p.park_code, p])), [parks]);

  const add = async (files: FileList | File[]) => {
    const known = new Set(byCode.keys());
    const svgs = [...files].filter(f => /\.svg$/i.test(f.name) || f.type === "image/svg+xml");
    const read = await Promise.all(svgs.map(async f => {
      const svg = await f.text();
      return {
        id: nextId.current++, fileName: f.name, svg, ink: stampSvgInk(svg),
        code: stampFileParkCode(f.name, rootParkCode(svg), known) ?? "", status: "ready" as const,
      };
    }));
    setItems(prev => [...prev, ...read].sort((a, b) => a.fileName.localeCompare(b.fileName)));
  };

  const setCode = (id: number, code: string) => setItems(prev => prev.map(i => (i.id === id ? { ...i, code, status: "ready", message: undefined } : i)));

  const counts = new Map<string, number>();
  for (const i of items) if (i.code) counts.set(i.code, (counts.get(i.code) ?? 0) + 1);
  const problem = (i: Item) => (!i.code ? "Pick the park" : (counts.get(i.code) ?? 0) > 1 ? "Two files for this park" : !i.ink ? "No color on the <svg>" : null);
  const ready = items.filter(i => i.status !== "saved" && !problem(i));

  const upload = async () => {
    setBusy(true);
    const queue = [...ready];
    const worker = async () => {
      for (let i = queue.shift(); i; i = queue.shift()) {
        const item = i;
        setItems(prev => prev.map(x => (x.id === item.id ? { ...x, status: "saving" } : x)));
        const r = await putStamp(item.code, item.svg);
        setItems(prev => prev.map(x => (x.id === item.id
          ? (r.ok ? { ...x, status: "saved", warnings: r.warnings, message: undefined } : { ...x, status: "error", message: r.error })
          : x)));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy(false);
    refreshStampVersions();
    await reload();
    router.refresh();
  };

  const nps = (parks ?? []).filter(p => p.is_national_park);
  const missing = nps.filter(p => !stamps.has(p.park_code));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        style={{
          display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "22px 16px", borderRadius: 14, cursor: "pointer",
          border: `1.5px dashed ${drag ? "var(--primary)" : "var(--hairline)"}`, background: drag ? "color-mix(in srgb, var(--primary) 6%, var(--surface))" : "var(--surface-alt)",
        }}
      >
        <Upload style={{ width: 20, height: 20, color: "var(--ink-mute)" }} />
        <span style={{ fontSize: 14, fontWeight: 650, color: "var(--ink)" }}>Drop stamp SVGs here, or choose files</span>
        <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>
          {parks === null ? "Loading parks…" : `${nps.length - missing.length} of ${nps.length} National Parks have a full stamp`}
        </span>
        <input ref={input} type="file" accept=".svg,image/svg+xml" multiple hidden onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = ""; }} />
      </div>

      {items.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ flex: 1, fontSize: 13.5, color: "var(--ink-soft)" }}>
              {items.length} {items.length === 1 ? "file" : "files"} · {items.filter(i => i.status === "saved").length} uploaded
              {items.some(problem) && <> · {items.filter(problem).length} need a look</>}
            </span>
            <button type="button" style={btn} disabled={busy} onClick={() => setItems([])}>Clear</button>
            <button type="button" style={{ ...primaryBtn, opacity: busy || ready.length === 0 ? 0.5 : 1 }} disabled={busy || ready.length === 0} onClick={upload}>
              {busy ? "Uploading…" : `Upload ${ready.length} ${ready.length === 1 ? "stamp" : "stamps"}`}
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 10 }}>
            {items.map(i => {
              const p = problem(i);
              return (
                <div key={i.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: 10, borderRadius: 12, border: "0.5px solid var(--hairline)" }}>
                  <Swatches src={localSrc(i.svg, i.ink)} size={52} />
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 12, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{i.fileName}</span>
                    <select value={i.code} disabled={busy || i.status === "saved"} onChange={e => setCode(i.id, e.target.value)}
                      style={{ fontSize: 13, padding: "4px 6px", borderRadius: 8, border: "0.5px solid var(--hairline)", background: "var(--surface)", color: "var(--ink)", minWidth: 0 }}>
                      <option value="">Choose a park…</option>
                      {parks?.map(o => <option key={o.park_code} value={o.park_code}>{o.name}</option>)}
                    </select>
                    <Status item={i} problem={p} replaces={!!i.code && stamps.has(i.code)} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {parks && missing.length > 0 && items.length === 0 && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--ink-mute)", lineHeight: 1.5 }}>
          Still drawn: {missing.map(p => p.name.replace(/ National Parks?.*$/, "")).join(", ")}
        </p>
      )}
    </div>
  );
}

function Status({ item, problem, replaces }: { item: Item; problem: string | null; replaces: boolean }) {
  const line = (icon: ReactNode, text: string, color: string) => (
    <span style={{ display: "flex", alignItems: "flex-start", gap: 4, fontSize: 12, color, lineHeight: 1.35 }}>{icon}{text}</span>
  );
  const ok = <Check style={{ width: 13, height: 13, flexShrink: 0, marginTop: 1 }} />;
  const warn = <AlertTriangle style={{ width: 13, height: 13, flexShrink: 0, marginTop: 1 }} />;
  if (item.status === "saved") {
    return item.warnings?.length
      ? line(warn, `Uploaded. ${item.warnings.join(". ")}`, "var(--admin-gold-ink)")
      : line(ok, "Uploaded", "var(--status-good)");
  }
  if (item.status === "error") return line(warn, item.message ?? "Upload failed", "var(--danger, #B3261E)");
  if (item.status === "saving") return line(null, "Uploading…", "var(--ink-mute)");
  if (problem) return line(warn, problem, "var(--admin-gold-ink)");
  return line(null, replaces ? "Replaces the current stamp" : "New stamp", "var(--ink-mute)");
}

// ── One park's stamp (park editor) ───────────────────────────────────────────

export function FullStampSection({ parkCode, parkName }: { parkCode: string; parkName: string }) {
  const router = useRouter();
  const [row, setRow] = useState<StampRow | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = () =>
    fetch("/api/admin/parks/stamps").then(r => r.json()).then((d: { stamps?: StampRow[] }) =>
      setRow(d.stamps?.find(s => s.park_code === parkCode) ?? null));
  useEffect(() => { void load(); }, [parkCode]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = async () => { refreshStampVersions(); await load(); router.refresh(); };

  const onFile = async (f: File) => {
    setBusy(true); setError(null); setWarnings([]);
    const r = await putStamp(parkCode, await f.text());
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setWarnings(r.warnings);
    await done();
  };

  const remove = async () => {
    if (!window.confirm(`Remove the full stamp for ${parkName}? It goes back to the drawn stamp.`)) return;
    setBusy(true); setError(null); setWarnings([]);
    await fetch(`/api/admin/parks/${parkCode}/stamp`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    await done();
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 750, color: "var(--ink)" }}>Full stamp</h3>
        <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--ink-mute)", lineHeight: 1.45 }}>
          The whole stamp, shown instead of the standard drawn one. V3 redesign only.
        </p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
        {row === undefined ? (
          <span style={{ fontSize: 13, color: "var(--ink-mute)" }}>Loading…</span>
        ) : row ? (
          <Swatches src={t => stampImagePath(parkCode, row.version, { theme: t, format: "png", width: 96 * 3 })} size={96} />
        ) : (
          <span style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>No full stamp yet.</span>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <input ref={input} type="file" accept=".svg,image/svg+xml" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
          <button type="button" style={btn} disabled={busy} onClick={() => input.current?.click()}>
            <Upload style={{ width: 15, height: 15 }} /> {busy ? "Saving…" : row ? "Replace stamp" : "Upload stamp"}
          </button>
          {row && (
            <button type="button" style={{ ...btn, color: "var(--danger, #B3261E)" }} disabled={busy} onClick={remove}>
              <Trash2 style={{ width: 15, height: 15 }} /> Remove
            </button>
          )}
          {row && <span style={{ fontSize: 12, color: "var(--ink-mute)" }}>Ink {row.ink} · light {stampInk(row.ink, "light")} · dark {stampInk(row.ink, "dark")}</span>}
        </div>
      </div>
      {error && <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--danger, #B3261E)" }}>{error}</p>}
      {warnings.length > 0 && <p style={{ margin: 0, fontSize: 13, color: "var(--admin-gold-ink)" }}>{warnings.join(". ")}</p>}
    </section>
  );
}
