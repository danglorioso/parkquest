"use client";

import { useState } from "react";
import Image from "next/image";
import { PenLine, Star } from "lucide-react";

// Your visits to this park, under its photos (Dan, Jan 1, 2027). It was a
// 420px panel down the right side, which squeezed the rest of the page and
// left a strip there even when closed. One visit shows in full; with more,
// they're listed beside it, newest first, and picking one opens it.

export interface JournalVisit {
  id: number;
  visited_date: string | null;
  is_bucket_list: boolean;
  title: string | null;
  notes: string | null;
  photos: string[] | null;
  visibility: string | null;
  rating?: number | null;
  activities?: string[] | null;
}

const LIST_MAX = 4;
const LONG_NOTE = 420;

const CSS = `
  .pq-journal { container: pq-journal / inline-size; padding: 24px 32px 0; }
  .pq-journal-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .pq-journal-entry { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 18px; background: var(--surface); border: 0.5px solid var(--hairline); border-radius: 18px; min-width: 0; align-content: start; }
  .pq-journal-photos { display: grid; gap: 6px; grid-template-columns: repeat(var(--small, 3), minmax(0, 1fr)); align-content: start; }
  .pq-journal-photos > * { position: relative; aspect-ratio: 1; border: none; padding: 0; border-radius: 10px; overflow: hidden; cursor: pointer; background: var(--surface-alt); }
  .pq-journal-photos > :first-child { grid-column: 1 / -1; aspect-ratio: 16 / 10; }
  .pq-journal-photos.two > * { grid-column: auto; aspect-ratio: 4 / 5; }
  .pq-journal-visit { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px; border: none; border-radius: 14px; background: none; text-align: left; font: inherit; cursor: pointer; }
  .pq-journal-visit:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .pq-journal-visit[aria-pressed="true"] { background: var(--surface-alt); }
  @container pq-journal (min-width: 680px) {
    .pq-journal-entry.has-photos { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
  }
  @container pq-journal (min-width: 940px) {
    .pq-journal-body.has-list { grid-template-columns: minmax(0, 1fr) 300px; gap: 20px; }
  }
`;

// The date as it was entered, whatever the browser's time zone.
function visitDate(iso: string, month: "long" | "short") {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month, day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function ParkJournal({ visits, onEdit, onPhoto }: {
  visits: JournalVisit[];
  onEdit: (id: number) => void;
  onPhoto: (urls: string[], index: number) => void;
}) {
  const entries = visits
    .filter((v) => !v.is_bucket_list && v.visited_date)
    .sort((a, b) => b.visited_date!.localeCompare(a.visited_date!) || b.id - a.id);
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [allShown, setAllShown] = useState(false);
  const [noteOpen, setNoteOpen] = useState<number | null>(null);

  if (entries.length === 0) return null;
  const v = entries.find((e) => e.id === pickedId) ?? entries[0];
  const photos = v.photos ?? [];
  const listed = allShown ? entries : entries.slice(0, LIST_MAX);
  const longNote = (v.notes?.length ?? 0) > LONG_NOTE;
  const facts = [v.visibility, v.activities?.length ? v.activities.slice(0, 4).join(", ") : null].filter(Boolean);

  return (
    <section className="pq-journal" aria-label="Your journal">
      <style>{CSS}</style>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: -0.4, color: "var(--ink)" }}>Your journal</h2>
        {entries.length > 1 && <span style={{ fontSize: 13, color: "var(--ink-mute)" }}>{entries.length} visits</span>}
      </div>

      <div className={`pq-journal-body${entries.length > 1 ? " has-list" : ""}`}>
        <article className={`pq-journal-entry${photos.length > 0 ? " has-photos" : ""}`}>
          {photos.length > 0 && (
            <div className={`pq-journal-photos${photos.length === 2 ? " two" : ""}`} style={{ "--small": Math.min(Math.max(photos.length - 1, photos.length === 2 ? 2 : 1), 3) } as React.CSSProperties}>
              {photos.slice(0, 4).map((url, i) => (
                <button key={url} type="button" onClick={() => onPhoto(photos, i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
                  <Image src={url} alt="" fill sizes={i === 0 ? "(max-width: 760px) 90vw, 560px" : "190px"} style={{ objectFit: "cover" }} />
                  {i === 3 && photos.length > 4 && (
                    <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.45)", color: "#FFFBF1", fontSize: 18, fontWeight: 700 }}>
                      +{photos.length - 4}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 10px", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                  {visitDate(v.visited_date!, "long")}
                  {v.rating ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }} aria-label={`Rated ${v.rating} out of 5`}>
                      <Star size={13} fill="#C99A2E" stroke="none" /> {v.rating}
                    </span>
                  ) : null}
                </div>
                {facts.length > 0 && <div style={{ marginTop: 2, fontSize: 13, color: "var(--ink-mute)", overflowWrap: "break-word" }}>{facts.join(" · ")}</div>}
              </div>
              <button
                type="button"
                onClick={() => onEdit(v.id)}
                style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0, padding: "6px 11px", borderRadius: 9, border: "0.5px solid var(--hairline)", background: "transparent", color: "var(--ink)", font: "inherit", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
              >
                <PenLine size={12} strokeWidth={2} /> Edit
              </button>
            </div>
            {v.title && <div style={{ marginTop: 14, fontSize: 20, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.25, color: "var(--ink)", overflowWrap: "break-word" }}>{v.title}</div>}
            {v.notes ? (
              <>
                <p style={{
                  maxWidth: "72ch", margin: v.title ? "6px 0 0" : "14px 0 0", fontSize: 15.5, lineHeight: 1.65, color: "var(--ink-soft)", whiteSpace: "pre-line", overflowWrap: "break-word",
                  ...(longNote && noteOpen !== v.id ? { display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical", overflow: "hidden" } : null),
                }}>
                  {v.notes}
                </p>
                {longNote && (
                  <button type="button" onClick={() => setNoteOpen((n) => (n === v.id ? null : v.id))} style={{ marginTop: 6, padding: 0, border: "none", background: "none", font: "inherit", fontSize: 13.5, fontWeight: 700, color: "var(--primary)", cursor: "pointer" }}>
                    {noteOpen === v.id ? "Show less" : "Read more"}
                  </button>
                )}
              </>
            ) : !v.title && (
              <button type="button" onClick={() => onEdit(v.id)} style={{ marginTop: 14, padding: 0, border: "none", background: "none", font: "inherit", fontSize: 14.5, color: "var(--ink-mute)", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>
                Write about this visit
              </button>
            )}
          </div>
        </article>

        {entries.length > 1 && (
          <div>
            {listed.map((e) => (
              <button key={e.id} type="button" className="pq-journal-visit" aria-pressed={e.id === v.id} onClick={() => setPickedId(e.id)}>
                <span style={{ position: "relative", width: 46, height: 46, flexShrink: 0, borderRadius: 9, overflow: "hidden", background: "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-mute)" }}>
                  {e.photos?.[0] ? <Image src={e.photos[0]} alt="" fill sizes="46px" style={{ objectFit: "cover" }} /> : <PenLine size={16} strokeWidth={1.8} />}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.title || visitDate(e.visited_date!, "short")}</span>
                  <span style={{ display: "block", marginTop: 1, fontSize: 12.5, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{e.title ? visitDate(e.visited_date!, "short") : e.notes || "No notes"}</span>
                </span>
              </button>
            ))}
            {entries.length > LIST_MAX && (
              <button type="button" onClick={() => setAllShown((s) => !s)} style={{ padding: "8px 9px", border: "none", background: "none", font: "inherit", fontSize: 13.5, fontWeight: 700, color: "var(--primary)", cursor: "pointer" }}>
                {allShown ? "Show fewer" : `Show all ${entries.length} visits`}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
