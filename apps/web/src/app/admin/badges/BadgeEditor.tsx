"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import {
  BADGE_FAMILIES, BADGE_ICONS, badgeLevel, type BadgeColorFamily, type BadgeCondition, type BadgeLevel,
} from "@parkquest/types";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BadgePatch } from "@/components/badges/BadgePatch";
import type { AdminBadge } from "@/lib/adminBadges";
import { describeCondition } from "@/lib/badges";
import { RuleEditor, fieldStyle, ruleMissing, type CollectionOption, type ParkOption } from "./editorShared";

// The badge editor: the patch and a plain summary of the badge stay in view on
// the left while the form scrolls through what it's called, how it's earned,
// how it looks, and when it goes live. The tier and emoji are kept for older
// app versions: the tier follows the level, and a new badge's emoji is a
// plain medal.

const FAMILY_LABEL: Record<BadgeColorFamily, string> = {
  forest: "Forest", canyon: "Canyon", glacier: "Glacier", gold: "Gold", ember: "Ember", legend: "Legend",
};
const FAMILIES = Object.keys(BADGE_FAMILIES) as BadgeColorFamily[];
const LEVEL_LABEL: Record<BadgeLevel, [string, string]> = {
  1: ["Simple", "Easy to earn"],
  2: ["Stitched", "Takes some work"],
  3: ["Foil rim", "The hardest ones"],
};

// One choice in the form, two columns in the database: enabled + release_at.
type Live = "now" | "date" | "off";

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
const note: React.CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.45, color: "var(--ink-mute)" };
const input: React.CSSProperties = { ...fieldStyle, width: "100%" };
const btn = (primary = false): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: 10, fontSize: 14, fontWeight: 650, cursor: "pointer",
  border: primary ? "none" : "0.5px solid var(--hairline)", background: primary ? "var(--primary)" : "var(--surface)", color: primary ? "#fff" : "var(--ink-soft)",
});
const picked = (on: boolean): React.CSSProperties => ({
  cursor: "pointer", border: "none", boxShadow: on ? "inset 0 0 0 2px var(--primary)" : "inset 0 0 0 1px var(--hairline)",
  background: on ? "color-mix(in srgb, var(--primary) 8%, var(--surface))" : "var(--surface)", color: on ? "var(--ink)" : "var(--ink-soft)",
});

/** An ISO time as a datetime-local value, in this browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "a", "a and b", "a, b, and c" */
function sentenceList(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {title && <h3 style={{ margin: 0, fontSize: 17, fontWeight: 750, color: "var(--ink)" }}>{title}</h3>}
      {children}
    </section>
  );
}

export function BadgeEditor({ badge, parks, collections, closeHref }: { badge: AdminBadge | null; parks: ParkOption[]; collections: CollectionOption[]; closeHref: string }) {
  const router = useRouter();
  const isNew = !badge;
  const [openedAt] = useState(() => Date.now());
  const [name, setName] = useState(badge?.name ?? "");
  const [description, setDescription] = useState(badge?.description ?? "");
  const [icon, setIcon] = useState<string | null>(badge?.icon ?? null);
  const [level, setLevel] = useState<BadgeLevel>(badgeLevel(badge?.tier ?? "bronze", badge));
  const [family, setFamily] = useState<BadgeColorFamily>(badge?.color_family ?? "forest");
  const [rules, setRules] = useState<BadgeCondition[]>(badge?.conditions ?? [{ type: "parks_visited", count: 5 }]);
  const [live, setLive] = useState<Live>(() => {
    if (badge && !badge.enabled) return "off";
    return badge?.release_at && new Date(badge.release_at).getTime() > openedAt ? "date" : "now";
  });
  const [releaseAt, setReleaseAt] = useState(toLocalInput(badge?.release_at ?? null));
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [armed, setArmed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = JSON.stringify([name, description, icon, level, family, rules, live, releaseAt]);
  const [opened] = useState(form);
  const dirty = form !== opened;

  const close = () => router.push(closeHref, { scroll: false });
  /** Close, unless that would lose changes: then the footer asks first. */
  const tryClose = () => { if (dirty) setLeaving(true); else close(); };

  const release = releaseAt ? new Date(releaseAt) : null;
  const upcoming = release != null && release.getTime() > openedAt;
  const missing = [
    !name.trim() && "a name",
    !description.trim() && "a description",
    ...rules.map(ruleMissing),
    isNew && !icon && "an icon",
    live === "date" && !release && "a release date",
    live === "date" && release && !upcoming && "a release date that hasn’t passed",
  ].filter((m): m is string => !!m);
  const blocked = busy != null || missing.length > 0;

  const releaseIso = (): string | null => {
    if (live === "date") return release!.toISOString();
    // Out now: a date already in the past stays as the day it came out.
    if (live === "now") return badge?.release_at && new Date(badge.release_at).getTime() <= openedAt ? badge.release_at : null;
    return release ? release.toISOString() : null;
  };

  const save = async () => {
    setBusy("save");
    setError(null);
    const body = {
      name, description, icon, level, color_family: family, conditions: rules, enabled: live !== "off",
      release_at: releaseIso(),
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

  const tier = tierFor(level, badge?.tier ?? "bronze");
  const emoji = badge?.emoji ?? "🏅";
  const parkNames = new Map(parks.map(p => [p.park_code, p.name]));
  const collectionNames = new Map(collections.map(c => [c.slug, c.name]));
  const earnedBy = rules.map((c, i) => {
    const t = ruleMissing(c) ? "Finish the rule" : describeCondition(c, parkNames, collectionNames);
    return i ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  });
  const releaseText = release?.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const status = live === "off" ? "Off" : live === "date" ? (upcoming ? `Goes live ${releaseText}` : "Needs a release date") : isNew ? "Goes live when you create it" : badge.enabled && !(badge.release_at && new Date(badge.release_at).getTime() > openedAt) ? "Live now" : "Goes live when you save";

  const LIVE: { key: Live; title: string; text: string }[] = [
    { key: "now", title: "Live", text: "Everyone can see it and earn it now." },
    { key: "date", title: "On a date", text: "Hidden until then, then it goes live by itself." },
    { key: "off", title: "Off", text: badge?.earned ? "Nobody new can earn it. People who have it keep it." : "Saved here only. Nobody can earn it." },
  ];

  return (
    <Dialog open onOpenChange={o => !o && tryClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl bg-[var(--surface)] border-[var(--hairline)]">
        <header style={{ padding: "18px 56px 16px 24px", borderBottom: "0.5px solid var(--hairline)" }}>
          <DialogTitle style={{ fontSize: 21, fontWeight: 800, color: "var(--ink)" }}>{isNew ? "New badge" : `Edit ${badge.name}`}</DialogTitle>
          <DialogDescription style={{ ...note, marginTop: 3 }}>
            {badge && badge.earned > 0
              ? `${badge.earned} ${badge.earned === 1 ? "person has" : "people have"} it.`
              : "People get it automatically once they’ve done what it asks."}
          </DialogDescription>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[250px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
          <aside className="p-6 md:overflow-y-auto" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", background: "var(--surface-alt)" }}>
            <BadgePatch emoji={emoji} tier={tier} design={{ level, color_family: family, icon }} earned size={156} />
            <div style={{ marginTop: 16, fontSize: 18, fontWeight: 750, color: "var(--ink)", overflowWrap: "anywhere" }}>{name.trim() || "Badge name"}</div>
            <div style={{ marginTop: 3, fontSize: 14, lineHeight: 1.4, color: "var(--ink-soft)", overflowWrap: "anywhere" }}>{description.trim() || "Description"}</div>
            <dl style={{ alignSelf: "stretch", margin: "20px 0 0", paddingTop: 16, borderTop: "0.5px solid var(--hairline)", textAlign: "left", fontSize: 13.5, lineHeight: 1.45 }}>
              <dt style={{ color: "var(--ink-mute)" }}>To earn it</dt>
              <dd style={{ margin: "1px 0 12px", color: "var(--ink)" }}>{sentenceList(earnedBy)}</dd>
              <dt style={{ color: "var(--ink-mute)" }}>Status</dt>
              <dd style={{ margin: "1px 0 0", color: "var(--ink)" }}>{status}</dd>
            </dl>
          </aside>

          <div className="p-6 md:overflow-y-auto" style={{ display: "flex", flexDirection: "column", gap: 32, minWidth: 0 }}>
            <Section>
              <div>
                <label style={label} htmlFor="badge-name">Name</label>
                <input id="badge-name" style={input} value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="Desert Rat" />
              </div>
              <div>
                <label style={label} htmlFor="badge-desc">Description</label>
                <input id="badge-desc" style={input} value={description} onChange={e => setDescription(e.target.value)} placeholder="Visited 5 desert parks" />
                <p style={{ ...note, marginTop: 6 }}>One short line. People see it under the name.</p>
              </div>
            </Section>

            <Section title="How to earn it">
              {rules.map((c, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {i > 0 && <span style={{ fontSize: 13.5, fontWeight: 650, color: "var(--ink-soft)" }}>and also</span>}
                  <RuleEditor rule={c} parks={parks} collections={collections}
                    onChange={next => setRules(rs => rs.map((old, j) => (j === i ? next : old)))}
                    onRemove={rules.length > 1 ? () => setRules(rs => rs.filter((_, j) => j !== i)) : undefined} />
                </div>
              ))}
              <button type="button" onClick={() => setRules(rs => [...rs, { type: "parks_visited", count: 1 }])} style={{ ...btn(), alignSelf: "flex-start" }}>
                <Plus style={{ width: 15, height: 15 }} /> Add another rule
              </button>
            </Section>

            <Section title="Look">
              <div>
                <span style={label}>Icon</span>
                <div role="radiogroup" aria-label="Icon" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(46px, 1fr))", gap: 6 }}>
                  {Object.keys(BADGE_ICONS).map(n => (
                    <button key={n} type="button" role="radio" aria-checked={icon === n} aria-label={n.replace(/_/g, " ")} title={n.replace(/_/g, " ")} onClick={() => setIcon(n)}
                      style={{ ...picked(icon === n), height: 46, borderRadius: 11, display: "grid", placeItems: "center" }}>
                      <IconGlyph name={n} size={24} />
                    </button>
                  ))}
                </div>
                <p style={{ ...note, marginTop: 6 }}>
                  {icon ? <>Picked: {icon.replace(/_/g, " ")}</> : badge ? `Nothing picked, so the patch shows its emoji (${badge.emoji}).` : "Pick one."}
                </p>
              </div>

              <div>
                <span style={label}>Color</span>
                <div role="radiogroup" aria-label="Color" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {FAMILIES.map(f => {
                    const [c1, c2] = BADGE_FAMILIES[f];
                    return (
                      <button key={f} type="button" role="radio" aria-checked={family === f} onClick={() => setFamily(f)}
                        style={{ ...picked(family === f), padding: "10px 4px 8px", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}>
                        <span style={{ width: 28, height: 28, borderRadius: 99, background: `linear-gradient(160deg, ${c1}, ${c2})` }} />
                        {FAMILY_LABEL[f]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span style={label}>Finish</span>
                <div role="radiogroup" aria-label="Finish" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                  {([1, 2, 3] as BadgeLevel[]).map(l => (
                    <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)}
                      style={{ ...picked(level === l), padding: "12px 6px 10px", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <BadgePatch emoji={emoji} tier={tierFor(l, "bronze")} design={{ level: l, color_family: family, icon }} earned size={64} />
                      <span style={{ marginTop: 8, fontSize: 13.5, fontWeight: 650 }}>{LEVEL_LABEL[l][0]}</span>
                      <span style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>{LEVEL_LABEL[l][1]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </Section>

            <Section title="When it goes live">
              <div role="radiogroup" aria-label="When it goes live" className="grid gap-2 sm:grid-cols-3">
                {LIVE.map(o => (
                  <button key={o.key} type="button" role="radio" aria-checked={live === o.key} onClick={() => setLive(o.key)}
                    style={{ ...picked(live === o.key), padding: "12px 14px", borderRadius: 12, textAlign: "left", display: "flex", flexDirection: "column", justifyContent: "flex-start", gap: 3 }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700 }}>{o.title}</span>
                    <span style={{ fontSize: 13, lineHeight: 1.4, color: "var(--ink-mute)" }}>{o.text}</span>
                  </button>
                ))}
              </div>
              {live === "date" && (
                <div>
                  <label style={label} htmlFor="badge-release">Release date and time</label>
                  <input id="badge-release" type="datetime-local" style={{ ...fieldStyle, maxWidth: "100%" }} value={releaseAt} onChange={e => setReleaseAt(e.target.value)} />
                </div>
              )}
              {live !== "off" && <p style={note}>People who already qualify get it the next time they open the app{live === "date" ? " after that" : ""}.</p>}
            </Section>
          </div>
        </div>

        <footer style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "14px 24px", borderTop: "0.5px solid var(--hairline)" }}>
          {leaving ? (
            <>
              <span style={{ marginRight: "auto", fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>Leave without saving your changes?</span>
              <button type="button" onClick={() => setLeaving(false)} style={btn()}>Keep editing</button>
              <button type="button" onClick={close} style={{ ...btn(true), background: "var(--destructive)" }}>Discard changes</button>
            </>
          ) : (
            <>
              {badge && (
                <button type="button" disabled={busy != null} onClick={remove}
                  style={{ ...btn(), color: armed ? "#fff" : "var(--destructive)", background: armed ? "var(--destructive)" : "var(--surface)" }}>
                  <Trash2 style={{ width: 15, height: 15 }} />
                  {busy === "delete" ? "Deleting…" : armed ? `Click again: removes it and its share posts from ${badge.earned} ${badge.earned === 1 ? "person" : "people"}` : "Delete"}
                </button>
              )}
              <span role="status" className="order-first w-full empty:hidden sm:order-none sm:w-auto sm:flex-1 sm:text-right sm:empty:block"
                style={{ fontSize: 13, color: missing.length === 0 ? "var(--destructive)" : "var(--ink-mute)", fontWeight: missing.length === 0 ? 600 : 400 }}>
                {missing.length > 0 ? `Still needs ${sentenceList(missing)}` : error}
              </span>
              <button type="button" onClick={tryClose} className="ml-auto sm:ml-0" style={btn()}>Cancel</button>
              <button type="button" disabled={blocked} onClick={save} style={{ ...btn(true), opacity: blocked ? 0.55 : 1, cursor: blocked ? "default" : "pointer" }}>
                {busy === "save" ? "Saving…" : !isNew ? "Save changes" : live === "date" ? "Schedule badge" : "Create badge"}
              </button>
            </>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
