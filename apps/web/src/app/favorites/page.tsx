"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, GripVertical, Plus, Star, X } from "lucide-react";
import {
  filterStamps, placeFavorite, placeInShown, shortParkName, stampFilterOptions,
  type FavoritePark, type FavoritePlace, type StampFilter,
} from "@parkquest/types";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { ParkStamp, stampSeed } from "@/components/desktop/ParkStamp";
import { StampFilterPills } from "@/components/passport/StampFilterPills";
import { useToast } from "@/components/ToastProvider";
import { statesLabel } from "@/lib/stateNames";

// Your favorite parks, ranked (2.2; Dan, Dec 29), the web's version of the
// app's list (apps/mobile/app/favorites.tsx): drag a park, or use its arrows.
// With the National Parks filter on, places count from 1 among them, and a
// move leaves the parks it hides in their own order. This or that is only in
// the app.

interface Visit {
  park_code: string;
  park_name: string | null;
  states: string | null;
  park_image_url: string | null;
  is_national_park: boolean | null;
  is_bucket_list: boolean;
  visited_date: string | null;
  rating: number | null;
}
type VisitedPark = FavoritePark & { rating: number; lastVisit: string };

/** Every park with a dated visit, highest rated first, then the latest. */
function parksFromVisits(visits: Visit[]): VisitedPark[] {
  const byPark = new Map<string, VisitedPark>();
  for (const v of visits) {
    if (v.is_bucket_list || !v.visited_date) continue;
    const was = byPark.get(v.park_code);
    byPark.set(v.park_code, {
      park_code: v.park_code, name: v.park_name ?? v.park_code, states: v.states ?? "", image_url: v.park_image_url,
      is_national_park: !!v.is_national_park,
      rating: Math.max(was?.rating ?? 0, v.rating ?? 0),
      lastVisit: was && was.lastVisit > v.visited_date ? was.lastVisit : v.visited_date,
    });
  }
  return [...byPark.values()].sort((a, b) => b.rating - a.rating || b.lastVisit.localeCompare(a.lastVisit));
}

const readList = async (res: Response): Promise<FavoritePark[]> => {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).favorites;
};

const iconBtn: React.CSSProperties = {
  width: 34, height: 34, borderRadius: 17, border: 0, padding: 0, cursor: "pointer", flexShrink: 0,
  background: "transparent", color: "var(--ink-soft)", display: "flex", alignItems: "center", justifyContent: "center",
};

export default function FavoritesPage() {
  const { toast } = useToast();
  const [favorites, setFavorites] = useState<FavoritePark[] | null>(null);
  const [visited, setVisited] = useState<VisitedPark[]>([]);
  const [failed, setFailed] = useState(false);
  const [pickedFilter, setFilter] = useState<StampFilter>("all");
  // The park being dragged, and the shown list as it would be if dropped now.
  // Also in a ref: drag events can come faster than the page redraws.
  const [drag, setDrag] = useState<{ code: string; codes: string[] } | null>(null);
  const dragRef = useRef(drag);
  const updateDrag = (d: typeof drag) => { dragRef.current = d; setDrag(d); };

  // The list as last saved, to go back to when a change can't be.
  const savedList = useRef<FavoritePark[] | null>(null);
  const load = useCallback(async () => {
    try {
      const [favs, visits] = await Promise.all([
        fetch("/api/favorites").then(readList),
        fetch("/api/visits").then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<Visit[]>; }),
      ]);
      savedList.current = favs;
      setFavorites(favs);
      setVisited(parksFromVisits(visits));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Changes show at once and save one after another. The server's list
  // replaces this one only when nothing newer is waiting to save.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const save = (run: () => Promise<Response>) => {
    pending.current += 1;
    queue.current = queue.current.then(async () => {
      try {
        const list = await readList(await run());
        savedList.current = list;
        pending.current -= 1;
        if (pending.current === 0) setFavorites(list);
      } catch {
        pending.current -= 1;
        toast("Couldn’t save your list", "error");
        // Back to what's saved, at once: offline, the reload can't say.
        if (pending.current === 0) { setFavorites(savedList.current); load(); }
      }
    });
  };

  const putPark = (park: FavoritePark, place: FavoritePlace) => {
    setFavorites(list => {
      const now = list ?? [];
      const byCode = new Map([...now, park].map(p => [p.park_code, p]));
      return placeFavorite(now.map(p => p.park_code), park.park_code, place).map(c => byCode.get(c)!);
    });
    save(() => fetch("/api/favorites", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ park_code: park.park_code, ...place }),
    }));
  };
  const removePark = (park: FavoritePark) => {
    setFavorites(list => (list ?? []).filter(p => p.park_code !== park.park_code));
    save(() => fetch(`/api/favorites?park_code=${encodeURIComponent(park.park_code)}`, { method: "DELETE" }));
  };

  const all = useMemo(() => favorites ?? [], [favorites]);
  const filter = stampFilterOptions(visited) ? pickedFilter : "all";
  const saved = useMemo(() => filterStamps(all, filter), [all, filter]);
  const shown = drag ? drag.codes.map(c => saved.find(p => p.park_code === c)).filter((p): p is FavoritePark => !!p) : saved;
  const unranked = useMemo(() => {
    const ranked = new Set(all.map(p => p.park_code));
    return filterStamps(visited.filter(p => !ranked.has(p.park_code)), filter);
  }, [visited, all, filter]);

  const reordered = (code: string, index: number) => {
    const codes = saved.map(p => p.park_code).filter(c => c !== code);
    codes.splice(index, 0, code);
    return codes;
  };
  const moveTo = (code: string, index: number) => {
    const park = saved.find(p => p.park_code === code);
    if (!park || index < 0 || index >= saved.length || saved[index].park_code === code) return;
    putPark(park, placeInShown(reordered(code, index), index));
  };
  /** Dragged over another park: takes its place. */
  const dragOver = (code: string) => {
    const d = dragRef.current;
    if (!d || d.code === code) return;
    updateDrag({ code: d.code, codes: reordered(d.code, d.codes.indexOf(code)) });
  };
  const endDrag = (drop: boolean) => {
    const d = dragRef.current;
    updateDrag(null);
    if (drop && d) moveTo(d.code, d.codes.indexOf(d.code));
  };

  return (
    <DesktopShell>
      <div style={{ padding: "24px 32px 56px", maxWidth: 760, margin: "0 auto" }}>
        <Link href="/passport" className="hover:underline" style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 14.5, fontWeight: 600, color: "var(--ink-soft)", textDecoration: "none" }}>
          <ChevronLeft size={17} strokeWidth={2.2} /> Your passport
        </Link>
        <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "8px 0 6px" }}>Favorite parks</h1>

        {!favorites ? (
          failed ? (
            <p style={{ fontSize: 15.5, color: "var(--ink-soft)" }}>
              Your list didn’t load. <button type="button" onClick={() => { setFailed(false); load(); }} style={{ border: 0, padding: 0, background: "none", cursor: "pointer", font: "inherit", fontWeight: 700, color: "var(--primary)" }}>Try again</button>
            </p>
          ) : (
            <div aria-busy="true" aria-label="Loading" style={{ display: "grid", gap: 8, marginTop: 20 }}>
              {[0, 1, 2, 3].map(i => <div key={i} className="animate-pulse" style={{ height: 72, borderRadius: 16, background: "var(--surface-alt)" }} />)}
            </div>
          )
        ) : visited.length === 0 ? (
          <p style={{ fontSize: 15.5, color: "var(--ink-soft)" }}>Parks you’ve visited can go on your list. Log a visit to start.</p>
        ) : (
          <>
            <p style={{ fontSize: 15.5, lineHeight: 1.5, color: "var(--ink-soft)", margin: "0 0 18px" }}>
              {all.length === 0
                ? "Put the parks you’d go back to first at the top. Only the ones you add are ranked."
                : "Drag a park or use its arrows to move it. Parks you’ve only logged as private stay hidden from everyone else."}
            </p>
            <StampFilterPills stamps={visited} value={filter} onChange={setFilter} />

            {shown.length > 0 && (
              <ol style={{ listStyle: "none", margin: "18px 0 0", padding: 0 }} onDragOver={e => { if (dragRef.current) e.preventDefault(); }} onDrop={e => { e.preventDefault(); endDrag(true); }}>
                {shown.map((p, i) => {
                  const name = shortParkName(p.name);
                  return (
                    <li
                      key={p.park_code}
                      draggable={shown.length > 1}
                      onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); updateDrag({ code: p.park_code, codes: saved.map(s => s.park_code) }); }}
                      onDragEnter={() => dragOver(p.park_code)}
                      onDragEnd={() => endDrag(false)}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0", opacity: drag?.code === p.park_code ? 0.45 : 1 }}
                    >
                      <span style={{ width: 28, fontSize: 19, fontWeight: 800, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
                      <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, padding: "8px 10px 8px 6px", borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
                        <GripVertical size={18} aria-hidden className="pq-fav-grip" style={{ color: "var(--ink-mute)", cursor: shown.length > 1 ? "grab" : undefined, flexShrink: 0, visibility: shown.length > 1 ? "visible" : "hidden" }} />
                        <Link href={`/parks/${p.park_code}`} draggable={false} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 14, textDecoration: "none" }}>
                          <span style={{ flexShrink: 0 }}><ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={stampSeed(p.park_code)} size={54} idSuffix="-ranked" /></span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{name}</span>
                            <span style={{ display: "block", fontSize: 14, color: "var(--ink-mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{statesLabel(p.states, 34)}</span>
                          </span>
                        </Link>
                        <button type="button" className="pq-fav-btn" disabled={i === 0} onClick={() => moveTo(p.park_code, i - 1)} aria-label={`Move ${name} up`} title="Move up" style={iconBtn}><ArrowUp size={17} strokeWidth={2.2} /></button>
                        <button type="button" className="pq-fav-btn" disabled={i === shown.length - 1} onClick={() => moveTo(p.park_code, i + 1)} aria-label={`Move ${name} down`} title="Move down" style={iconBtn}><ArrowDown size={17} strokeWidth={2.2} /></button>
                        <button type="button" className="pq-fav-btn" onClick={() => removePark(p)} aria-label={`Remove ${name} from your favorites`} title="Remove" style={iconBtn}><X size={17} strokeWidth={2.2} /></button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {unranked.length > 0 && (
              <>
                <h2 style={{ fontSize: 21, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: "32px 0 2px" }}>Not ranked yet</h2>
                <p style={{ fontSize: 14.5, color: "var(--ink-mute)", margin: "0 0 8px" }}>Your highest rated first. A park you add goes last.</p>
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {unranked.map(p => {
                    const name = shortParkName(p.name);
                    return (
                      <li key={p.park_code} style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 0" }}>
                        <ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={stampSeed(p.park_code)} size={54} idSuffix="-unranked" />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{name}</span>
                          <span style={{ display: "block", fontSize: 14, color: "var(--ink-mute)" }}>{statesLabel(p.states, 34)}</span>
                        </span>
                        {p.rating > 0 && (
                          <span aria-label={`${p.rating} stars`} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 14.5, fontWeight: 700, color: "var(--ink-soft)" }}>
                            <Star size={14} fill="var(--accent)" color="var(--accent)" /> {p.rating}
                          </span>
                        )}
                        <button type="button" onClick={() => putPark(p, null)} aria-label={`Add ${name} to your favorites`} title="Add to your favorites" style={{ ...iconBtn, width: 36, height: 36, borderRadius: 18, background: "var(--surface-alt)", color: "var(--ink)" }}>
                          <Plus size={18} strokeWidth={2.3} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      {/* Touch screens can't drag these, so they get the arrows only, and the room. */}
      <style>{`@media (max-width: 640px) { .pq-fav-grip { display: none } .pq-fav-btn { width: 30px !important } } .pq-fav-btn:hover:not(:disabled) { background: var(--surface-alt) !important } .pq-fav-btn:disabled { opacity: 0.25; cursor: default !important }`}</style>
    </DesktopShell>
  );
}
