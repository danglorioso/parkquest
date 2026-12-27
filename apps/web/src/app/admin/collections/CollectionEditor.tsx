"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Search, Trash2, X } from "lucide-react";
import { LINE_ICONS, type AdminCollection, type CollectionKind } from "@parkquest/types";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { LineIcon } from "@/components/LineIcon";
import { npsSized } from "@/components/explore/format";
import type { CollectionParkOption } from "@/lib/adminCollections";
import { CollectionTilePreview } from "./CollectionTilePreview";

// v2.1 redesign admin collections editor (session 43): everything Explore shows
// for a collection, with its tile updating as you type. The park list is in
// display order; the slug is set from the first name and never changes, so
// shared links keep working.

const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 650, color: "var(--ink-soft)", marginBottom: 6 };
const field: React.CSSProperties = {
  width: "100%", borderRadius: 10, border: "0.5px solid var(--hairline)", background: "var(--surface)", padding: "8px 11px",
  fontSize: 14, color: "var(--ink)", outline: "none",
};
const btn = (primary = false): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 16px", borderRadius: 10, fontSize: 14, fontWeight: 650, cursor: "pointer",
  border: primary ? "none" : "0.5px solid var(--hairline)", background: primary ? "var(--primary)" : "var(--surface)", color: primary ? "#fff" : "var(--ink-soft)",
});
const iconBtn: React.CSSProperties = {
  display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: 7, border: "none", background: "transparent", color: "var(--ink-mute)", cursor: "pointer",
};

// The app's interface glyphs aren't collection icons.
const UI_ONLY = new Set(["search", "plus", "check", "x", "chevLeft", "share", "feed", "user", "person"]);
const ICONS = Object.keys(LINE_ICONS).filter(n => !UI_ONLY.has(n));

// The current collections' gradients, to start from.
const PRESETS: [string, string][] = [
  ["#B07D2B", "#3B2A10"], ["#3A2E5C", "#15122A"], ["#C56B3D", "#5A2A16"], ["#5B7F3A", "#1F3016"], ["#7A5A2E", "#2B1E0F"],
  ["#2D5F80", "#10202B"], ["#8C4325", "#2A140B"], ["#2F7A4A", "#12261B"], ["#4A3C7A", "#18122E"],
];
const HEX = /^#[0-9a-fA-F]{6}$/;

function ColorField({ id, text, value, onChange }: { id: string; text: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <div>
      <label style={label} htmlFor={id}>{text}</label>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="color" aria-label={`${text} picker`} value={HEX.test(value) ? value : "#000000"} onChange={e => { onChange(e.target.value.toUpperCase()); setDraft(e.target.value.toUpperCase()); }}
          style={{ width: 38, height: 36, padding: 2, borderRadius: 9, border: "0.5px solid var(--hairline)", background: "var(--surface)", cursor: "pointer" }} />
        <input id={id} style={{ ...field, fontFamily: "ui-monospace, monospace" }} value={draft} maxLength={7}
          onChange={e => { const v = e.target.value.trim(); setDraft(v); if (HEX.test(v)) onChange(v.toUpperCase()); }} />
      </div>
    </div>
  );
}

// For a datetime-local input, in the admin's own time zone.
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CollectionEditor({ collection, parks, nextSort, closeHref }: {
  collection: (AdminCollection & { started: number; finished: number }) | null;
  parks: CollectionParkOption[];
  nextSort: number;
  closeHref: string;
}) {
  const router = useRouter();
  const isNew = !collection;
  const [name, setName] = useState(collection?.name ?? "");
  const [subtitle, setSubtitle] = useState(collection?.subtitle ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const [icon, setIcon] = useState(collection?.icon ?? "star");
  const [colorStart, setColorStart] = useState(collection?.color_start ?? PRESETS[0][0]);
  const [colorEnd, setColorEnd] = useState(collection?.color_end ?? PRESETS[0][1]);
  const [banner, setBanner] = useState(collection?.banner_image ?? "");
  const [kind, setKind] = useState<CollectionKind>(collection?.kind ?? "parks");
  const [codes, setCodes] = useState<string[]>(collection?.park_codes ?? []);
  const [enabled, setEnabled] = useState(collection?.enabled ?? false);
  // Empty = on Explore as soon as it's saved and on.
  const [releaseAt, setReleaseAt] = useState(toLocalInput(collection?.release_at ?? null));
  const [sortOrder, setSortOrder] = useState(collection?.sort_order ?? nextSort);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [colorKey, setColorKey] = useState(0);

  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const chosen = new Set(codes);
    return parks.filter(p => !chosen.has(p.park_code) && (p.name.toLowerCase().includes(q) || p.park_code === q || p.states.toLowerCase().split(",").includes(q))).slice(0, 8);
  }, [query, parks, codes]);

  const close = () => router.push(closeHref, { scroll: false });
  const move = (i: number, by: -1 | 1) => setCodes(cs => {
    const next = [...cs];
    const j = i + by;
    if (j < 0 || j >= next.length) return cs;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const missing = !name.trim() ? "a name" : !subtitle.trim() ? "a subtitle" : !description.trim() ? "a description"
    : kind === "parks" && enabled && codes.length === 0 ? "at least one park before it shows" : null;

  const save = async () => {
    if (missing) return;
    setBusy("save");
    setError(null);
    const body = {
      name, subtitle, description, icon, color_start: colorStart, color_end: colorEnd,
      banner_image: banner.trim() || null, kind, park_codes: kind === "parks" ? codes : [], enabled, sort_order: sortOrder,
      release_at: releaseAt ? new Date(releaseAt).toISOString() : null,
    };
    const res = await fetch(isNew ? "/api/admin/collections" : `/api/admin/collections/${collection.id}`, {
      method: isNew ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setError((await res?.json().catch(() => null))?.error ?? "Couldn’t save the collection");
      return;
    }
    close();
    router.refresh();
  };

  const remove = async () => {
    if (!collection) return;
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 4000); return; }
    setBusy("delete");
    const res = await fetch(`/api/admin/collections/${collection.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) { setError("Couldn’t delete the collection"); return; }
    close();
    router.refresh();
  };

  const preview = { name, subtitle, icon, color_start: colorStart, color_end: colorEnd, total: kind === "parks" ? codes.length : 0 };

  return (
    <Dialog open onOpenChange={o => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl bg-[var(--surface)] border-[var(--hairline)]">
        <DialogTitle style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>{isNew ? "New collection" : `Edit ${collection.name}`}</DialogTitle>
        <DialogDescription style={{ fontSize: 13.5, color: "var(--ink-mute)", marginTop: -8 }}>
          {isNew ? "It stays hidden from Explore until you turn it on." : `/collections/${collection.slug} · the link doesn’t change when you rename it.`}
        </DialogDescription>

        <div className="grid gap-6 md:grid-cols-[230px_minmax(0,1fr)]">
          <div className="md:sticky md:top-0 md:self-start" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <CollectionTilePreview c={preview} />
            <div style={{ fontSize: 12.5, color: "var(--ink-mute)", textAlign: "center" }}>How the tile looks on Explore</div>
            <div style={{ height: 96, borderRadius: 14, overflow: "hidden", position: "relative", background: `linear-gradient(150deg, ${colorStart}, ${colorEnd})` }}>
              {banner.trim().startsWith("https://")
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={banner.trim()} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", opacity: 0.35 }}><LineIcon name={icon} size={44} color="#FFFBF1" /></div>}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--ink-mute)", textAlign: "center" }}>{banner.trim() ? "Banner" : "No banner, so the page uses this placeholder"}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label style={label} htmlFor="col-name">Name</label>
                <input id="col-name" style={field} value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="Dark Sky Parks" />
              </div>
              <div>
                <label style={label} htmlFor="col-sub">Subtitle</label>
                <input id="col-sub" style={field} value={subtitle} maxLength={100} onChange={e => setSubtitle(e.target.value)} placeholder="Certified dark skies" />
              </div>
            </div>
            <div>
              <label style={label} htmlFor="col-desc">Description</label>
              <textarea id="col-desc" style={{ ...field, resize: "vertical" }} rows={2} maxLength={500} value={description} onChange={e => setDescription(e.target.value)} placeholder="Shown at the top of the collection’s page" />
            </div>

            <div>
              <span style={label}>Icon</span>
              <div role="radiogroup" aria-label="Icon" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {ICONS.map(n => (
                  <button key={n} type="button" role="radio" aria-checked={icon === n} title={n} onClick={() => setIcon(n)}
                    style={{ display: "grid", placeItems: "center", width: 38, height: 38, borderRadius: 10, cursor: "pointer",
                      border: icon === n ? "1.5px solid var(--primary)" : "0.5px solid var(--hairline)",
                      background: icon === n ? "color-mix(in srgb, var(--primary) 12%, var(--surface))" : "var(--surface)", color: "var(--ink-soft)" }}>
                    <LineIcon name={n} size={20} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span style={label}>Colors</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                {PRESETS.map(([a, b]) => {
                  const on = a.toLowerCase() === colorStart.toLowerCase() && b.toLowerCase() === colorEnd.toLowerCase();
                  return (
                    <button key={a} type="button" aria-label={`${a} to ${b}`} aria-pressed={on}
                      onClick={() => { setColorStart(a); setColorEnd(b); setColorKey(k => k + 1); }}
                      style={{ width: 30, height: 30, borderRadius: 99, cursor: "pointer", background: `linear-gradient(150deg, ${a}, ${b})`,
                        border: "none", boxShadow: on ? "0 0 0 2px var(--surface), 0 0 0 4px var(--primary)" : "none" }} />
                  );
                })}
              </div>
              <div key={colorKey} className="grid gap-3 sm:grid-cols-2">
                <ColorField id="col-c1" text="Top left" value={colorStart} onChange={setColorStart} />
                <ColorField id="col-c2" text="Bottom right" value={colorEnd} onChange={setColorEnd} />
              </div>
            </div>

            <div>
              <label style={label} htmlFor="col-banner">Banner image (optional)</label>
              <input id="col-banner" style={field} value={banner} onChange={e => setBanner(e.target.value)} placeholder="https://…" />
            </div>

            <div>
              <span style={label}>Parks</span>
              <div role="radiogroup" aria-label="Kind" style={{ display: "inline-flex", padding: 3, borderRadius: 11, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)", marginBottom: 10 }}>
                {([["parks", "A list of parks"], ["near_you", "Near you"]] as const).map(([k, t]) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                    style={{ padding: "5px 14px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13.5, fontWeight: kind === k ? 700 : 500,
                      background: kind === k ? "var(--surface)" : "transparent", color: kind === k ? "var(--ink)" : "var(--ink-mute)", boxShadow: kind === k ? "0 1px 3px rgba(0,0,0,0.10)" : "none" }}>
                    {t}
                  </button>
                ))}
              </div>
              {kind === "near_you" ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-mute)" }}>The phone works out the parks from where the person is, so there’s no list to keep.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ position: "relative" }}>
                    <Search style={{ position: "absolute", left: 10, top: 11, width: 14, height: 14, color: "var(--ink-mute)" }} />
                    <input style={{ ...field, paddingLeft: 30 }} value={query} onChange={e => setQuery(e.target.value)} placeholder="Add a park by name, code or state" aria-label="Add a park" />
                    {results.length > 0 && (
                      <div style={{ position: "absolute", zIndex: 5, top: "calc(100% + 4px)", left: 0, right: 0, borderRadius: 12, border: "0.5px solid var(--hairline)", background: "var(--surface)", boxShadow: "0 10px 30px rgba(0,0,0,0.14)", padding: 4 }}>
                        {results.map(p => (
                          <button key={p.park_code} type="button" onClick={() => { setCodes(cs => [...cs, p.park_code]); setQuery(""); }}
                            className="pq-admin-row" style={{ display: "flex", width: "100%", alignItems: "baseline", gap: 8, padding: "7px 9px", borderRadius: 8, border: "none", background: "transparent", cursor: "pointer", textAlign: "left" }}>
                            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{p.name}</span>
                            <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>{p.is_national_park ? "National Park" : p.designation ?? "Park area"} · {p.states}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {codes.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-mute)" }}>No parks yet.</p>
                  ) : (
                    <ol style={{ margin: 0, padding: 0, listStyle: "none", borderRadius: 12, border: "0.5px solid var(--hairline)", maxHeight: 300, overflowY: "auto" }}>
                      {codes.map((code, i) => {
                        const p = byCode.get(code);
                        return (
                          <li key={code} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderTop: i ? "0.5px solid var(--hairline-soft)" : "none" }}>
                            <span style={{ width: 20, fontSize: 12.5, color: "var(--ink-mute)", textAlign: "right" }}>{i + 1}</span>
                            {p?.image_url
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={npsSized(p.image_url, 120) ?? undefined} alt="" style={{ width: 36, height: 28, borderRadius: 6, objectFit: "cover", flexShrink: 0 }} />
                              : <span style={{ width: 36, height: 28, borderRadius: 6, background: "var(--surface-alt)", flexShrink: 0 }} />}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 14, fontWeight: 600, color: p ? "var(--ink)" : "var(--destructive)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p?.name ?? `${code} (not a park anymore)`}</div>
                              {p && <div style={{ fontSize: 12, color: "var(--ink-mute)" }}>{p.states}</div>}
                            </div>
                            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} style={{ ...iconBtn, opacity: i === 0 ? 0.3 : 1 }}><ArrowUp style={{ width: 15, height: 15 }} /></button>
                            <button type="button" aria-label="Move down" disabled={i === codes.length - 1} onClick={() => move(i, 1)} style={{ ...iconBtn, opacity: i === codes.length - 1 ? 0.3 : 1 }}><ArrowDown style={{ width: 15, height: 15 }} /></button>
                            <button type="button" aria-label={`Remove ${p?.name ?? code}`} onClick={() => setCodes(cs => cs.filter(c => c !== code))} style={iconBtn}><X style={{ width: 15, height: 15 }} /></button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--ink)" }}>
                <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
                Show on Explore
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--ink)" }}>
                Position
                <input type="number" min={0} max={10000} value={sortOrder} onChange={e => setSortOrder(Math.max(0, Math.min(10000, Math.round(Number(e.target.value) || 0))))} style={{ ...field, width: 80, padding: "5px 8px" }} />
                <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>lower shows first</span>
              </label>
            </div>

            <div>
              <label style={label} htmlFor="col-release">Release</label>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <input id="col-release" type="datetime-local" style={{ ...field, width: "auto" }} value={releaseAt} onChange={e => setReleaseAt(e.target.value)} />
                {releaseAt ? (
                  <button type="button" onClick={() => setReleaseAt("")} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 650, color: "var(--primary)" }}>
                    No release date
                  </button>
                ) : (
                  <span style={{ fontSize: 13, color: "var(--ink-mute)" }}>Empty: shows as soon as it&apos;s on. Pick a time to schedule it.</span>
                )}
              </div>
              {releaseAt && (
                <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-mute)" }}>
                  {enabled ? "Hidden until then, in your time zone. It can take a few minutes to show up." : "Turn on Show on Explore too, or it stays hidden after this date."}
                </p>
              )}
            </div>

            {error && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--destructive)" }}>{error}</p>}
            {missing && <p style={{ margin: 0, fontSize: 13, color: "var(--ink-mute)" }}>Needs {missing}.</p>}

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <button type="button" disabled={busy != null || !!missing} onClick={save} style={{ ...btn(true), opacity: busy || missing ? 0.55 : 1 }}>
                {busy === "save" ? "Saving…" : isNew ? "Create collection" : "Save changes"}
              </button>
              <button type="button" onClick={close} style={btn()}>Cancel</button>
              {collection && (
                <button type="button" disabled={busy != null} onClick={remove}
                  style={{ ...btn(), marginLeft: "auto", color: armed ? "#fff" : "var(--destructive)", background: armed ? "var(--destructive)" : "var(--surface)", border: armed ? "none" : "0.5px solid color-mix(in srgb, var(--destructive) 40%, transparent)" }}>
                  <Trash2 style={{ width: 15, height: 15 }} />
                  {busy === "delete" ? "Deleting…" : armed ? "Click again to delete it" : "Delete collection"}
                </button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
