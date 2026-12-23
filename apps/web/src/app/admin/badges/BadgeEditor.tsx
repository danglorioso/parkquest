"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  BADGE_FAMILIES, BADGE_ICONS, badgeLevel, type BadgeColorFamily, type BadgeCondition, type BadgeLevel,
} from "@parkquest/types";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BadgePatch } from "@/components/badges/BadgePatch";
import type { AdminBadge } from "@/lib/adminBadges";
import { ConditionEditor, fieldClass, type CollectionOption, type ParkOption } from "./editorShared";

// The v2.1 redesign's badge editor (session 43): the patch's line icon from
// the badge icon set in place of the emoji, its level (how detailed the
// finish is; never shown to people) and its color family, with a live patch.
// The tier and emoji are kept for older app versions: the tier follows the
// level, and a new badge's emoji is a plain medal.

const FAMILY_LABEL: Record<BadgeColorFamily, string> = {
  forest: "Forest", canyon: "Canyon", glacier: "Glacier", gold: "Gold", ember: "Ember", legend: "Legend",
};
const FAMILIES = Object.keys(BADGE_FAMILIES) as BadgeColorFamily[];
const LEVEL_NOTE: Record<BadgeLevel, string> = {
  1: "Merrow edge and chain stitch",
  2: "Adds a ring of running stitches",
  3: "Adds a foil rim once earned",
};

/** The tier older app versions show: unchanged if it already implies this level. */
function tierFor(level: BadgeLevel, current: string) {
  if (badgeLevel(current, null) === level) return current;
  return level === 3 ? "legendary" : level === 2 ? "gold" : "bronze";
}

export function IconGlyph({ name, size = 22 }: { name: string; size?: number }) {
  const parts = BADGE_ICONS[name];
  if (!parts) return <span style={{ fontSize: 10, color: "var(--ink-mute)" }}>{name}</span>;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {parts.map((p, i) => (typeof p === "string" ? <path key={i} d={p} /> : <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />))}
    </svg>
  );
}

const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 650, color: "var(--ink-soft)", marginBottom: 6 };
const btn = (primary = false): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 10, fontSize: 14, fontWeight: 650, cursor: "pointer",
  border: primary ? "none" : "0.5px solid var(--hairline)", background: primary ? "var(--primary)" : "var(--surface)", color: primary ? "#fff" : "var(--ink-soft)",
});

/** An ISO time as a datetime-local value, in this browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BadgeEditor({ badge, parks, collections, closeHref }: { badge: AdminBadge | null; parks: ParkOption[]; collections: CollectionOption[]; closeHref: string }) {
  const router = useRouter();
  const isNew = !badge;
  const [name, setName] = useState(badge?.name ?? "");
  const [description, setDescription] = useState(badge?.description ?? "");
  const [icon, setIcon] = useState<string | null>(badge?.icon ?? null);
  const [level, setLevel] = useState<BadgeLevel>(badgeLevel(badge?.tier ?? "bronze", badge));
  const [family, setFamily] = useState<BadgeColorFamily>(badge?.color_family ?? "forest");
  const [conditions, setConditions] = useState<BadgeCondition[]>(badge?.conditions ?? [{ type: "parks_visited", count: 1 }]);
  const [enabled, setEnabled] = useState(badge?.enabled ?? true);
  // Empty = live as soon as it's saved and on.
  const [releaseAt, setReleaseAt] = useState(toLocalInput(badge?.release_at ?? null));
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => router.push(closeHref, { scroll: false });

  const save = async () => {
    setBusy("save");
    setError(null);
    const body = {
      name, description, icon, level, color_family: family, conditions, enabled,
      release_at: releaseAt ? new Date(releaseAt).toISOString() : null,
      tier: tierFor(level, badge?.tier ?? "bronze"),
      colors: badge?.colors ?? null,
      ...(badge ? { emoji: badge.emoji } : {}),
    };
    const res = await fetch(isNew ? "/api/admin/custom-badges" : `/api/admin/custom-badges/${badge.id}`, {
      method: isNew ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setError((await res?.json().catch(() => null))?.error ?? "Couldn’t save the badge");
      return;
    }
    close();
    router.refresh();
  };

  const remove = async () => {
    if (!badge) return;
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 4000); return; }
    setBusy("delete");
    const res = await fetch(`/api/admin/custom-badges/${badge.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) { setError("Couldn’t delete the badge"); return; }
    close();
    router.refresh();
  };

  const design = { level, color_family: family, icon };

  return (
    <Dialog open onOpenChange={o => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl bg-[var(--surface)] border-[var(--hairline)]">
        <DialogTitle style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)" }}>{isNew ? "New badge" : `Edit ${badge.name}`}</DialogTitle>
        <DialogDescription style={{ fontSize: 13.5, color: "var(--ink-mute)", marginTop: -8 }}>
          People earn it automatically once they meet every condition.{badge && badge.earned > 0 ? ` ${badge.earned} ${badge.earned === 1 ? "person has" : "people have"} it.` : ""}
        </DialogDescription>

        <div className="grid gap-6 md:grid-cols-[180px_minmax(0,1fr)]">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <BadgePatch emoji={badge?.emoji ?? "🏅"} tier={tierFor(level, badge?.tier ?? "bronze")} design={design} earned size={150} />
            <div style={{ fontSize: 15, fontWeight: 750, color: "var(--ink)", textAlign: "center" }}>{name || "Badge name"}</div>
            <div style={{ fontSize: 12.5, color: "var(--ink-mute)", textAlign: "center" }}>Level {level} · {FAMILY_LABEL[family]}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label style={label} htmlFor="badge-name">Name</label>
                <input id="badge-name" className={fieldClass} value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="Desert Rat" />
              </div>
              <div>
                <label style={label} htmlFor="badge-desc">Description</label>
                <input id="badge-desc" className={fieldClass} value={description} onChange={e => setDescription(e.target.value)} placeholder="Visit 5 desert parks" />
              </div>
            </div>

            <div>
              <span style={label}>Icon</span>
              <div role="radiogroup" aria-label="Icon" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(40px, 1fr))", gap: 6 }}>
                {Object.keys(BADGE_ICONS).map(n => {
                  const on = icon === n;
                  return (
                    <button key={n} type="button" role="radio" aria-checked={on} title={n.replace(/_/g, " ")} onClick={() => setIcon(n)}
                      style={{
                        height: 40, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                        border: on ? "2px solid var(--admin-gold)" : "0.5px solid var(--hairline)",
                        background: on ? "color-mix(in srgb, var(--admin-gold) 22%, var(--surface))" : "var(--surface)",
                        color: on ? "var(--admin-gold-ink)" : "var(--ink-soft)",
                      }}>
                      <IconGlyph name={n} />
                    </button>
                  );
                })}
              </div>
              {!icon && <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-mute)" }}>No icon yet, so the patch shows {badge ? `its emoji (${badge.emoji})` : "a plain medal"}.</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span style={label}>Level</span>
                <div role="radiogroup" aria-label="Level" style={{ display: "inline-flex", padding: 3, borderRadius: 11, background: "var(--surface-alt)", border: "0.5px solid var(--hairline)" }}>
                  {([1, 2, 3] as BadgeLevel[]).map(l => (
                    <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)}
                      style={{ padding: "5px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 13.5, fontWeight: level === l ? 700 : 500,
                        background: level === l ? "var(--surface)" : "transparent", color: level === l ? "var(--ink)" : "var(--ink-mute)", boxShadow: level === l ? "0 1px 3px rgba(0,0,0,0.10)" : "none" }}>
                      {l}
                    </button>
                  ))}
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-mute)" }}>{LEVEL_NOTE[level]}. People never see the level.</p>
              </div>
              <div>
                <span style={label}>Color family</span>
                <div role="radiogroup" aria-label="Color family" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {FAMILIES.map(f => {
                    const [c1, c2] = BADGE_FAMILIES[f];
                    const on = family === f;
                    return (
                      <button key={f} type="button" role="radio" aria-checked={on} aria-label={FAMILY_LABEL[f]} title={FAMILY_LABEL[f]} onClick={() => setFamily(f)}
                        style={{ width: 30, height: 30, borderRadius: 99, cursor: "pointer", background: `linear-gradient(160deg, ${c1}, ${c2})`,
                          border: "none", outline: on ? "2px solid var(--ink)" : "none", outlineOffset: 2 }} />
                    );
                  })}
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-mute)" }}>{FAMILY_LABEL[family]}</p>
              </div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span style={{ ...label, marginBottom: 0 }}>Conditions (all of them)</span>
                <button type="button" onClick={() => setConditions(c => [...c, { type: "parks_visited", count: 1 }])}
                  style={{ border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 650, color: "var(--primary)" }}>
                  Add condition
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {conditions.map((c, i) => (
                  <ConditionEditor key={i} condition={c} parks={parks} collections={collections}
                    onChange={next => setConditions(cs => cs.map((old, j) => (j === i ? next : old)))}
                    onRemove={() => setConditions(cs => cs.filter((_, j) => j !== i))}
                    removable={conditions.length > 1} />
                ))}
              </div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--ink)" }}>
              <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
              On (people can earn it and see it)
            </label>

            {/* Scheduled release: hidden and not earned until then, so a
                few new badges can come out together. */}
            <div>
              <label style={label} htmlFor="badge-release">Release</label>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <input id="badge-release" type="datetime-local" className={`${fieldClass} w-auto`} value={releaseAt} onChange={e => setReleaseAt(e.target.value)} />
                {releaseAt ? (
                  <button type="button" onClick={() => setReleaseAt("")} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 13, fontWeight: 650, color: "var(--primary)" }}>
                    Release now instead
                  </button>
                ) : (
                  <span style={{ fontSize: 13, color: "var(--ink-mute)" }}>Empty: out as soon as it&apos;s saved. Pick a time to schedule it.</span>
                )}
              </div>
              {releaseAt && (
                <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "var(--ink-mute)" }}>
                  Hidden until then. When it comes out, everyone who already qualifies gets it the next time they open the app.
                </p>
              )}
            </div>

            {error && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: "var(--destructive)" }}>{error}</p>}

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <button type="button" disabled={busy != null || !name.trim() || !description.trim()} onClick={save} style={{ ...btn(true), opacity: busy || !name.trim() || !description.trim() ? 0.55 : 1 }}>
                {busy === "save" ? "Saving…" : isNew ? "Create badge" : "Save changes"}
              </button>
              <button type="button" onClick={close} style={btn()}>Cancel</button>
              {badge && (
                <button type="button" disabled={busy != null} onClick={remove}
                  style={{ ...btn(), marginLeft: "auto", color: armed ? "#fff" : "var(--destructive)", background: armed ? "var(--destructive)" : "var(--surface)", border: armed ? "none" : "0.5px solid color-mix(in srgb, var(--destructive) 40%, transparent)" }}>
                  <Trash2 style={{ width: 15, height: 15 }} />
                  {busy === "delete" ? "Deleting…" : armed ? `Click again: removes it and its share posts from ${badge.earned} ${badge.earned === 1 ? "person" : "people"}` : "Delete badge"}
                </button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
