"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, ChevronRight, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { filterStamps, stampFilterOptions, type StampFilter } from "@parkquest/types";
import { ParkStamp } from "@/components/desktop/ParkStamp";
import { StampFilterPills } from "@/components/passport/StampFilterPills";
import { npsSized, shortPark } from "@/components/explore/format";
import { parkGradient } from "@/lib/parkGradient";
import { statesLabel } from "@/lib/stateNames";

const GOLD = "#E0A44A";

export interface DialogPark { park_code: string; name: string; states: string; colorIdx: number; image_url: string | null; is_national_park?: boolean }

// A popup list of parks from someone's profile (2.2; Dan, Dec 30), like the
// app's ParksSheet: the ones you've both been to, with their stamps, or with
// `bucket`, the ones they've been to that you haven't, with their photos and
// a + to add each to your bucket list. Each park links to its page. The counts
// above open it too: your parks, and all of theirs, where the ones you've been
// to (`visited`) say so in place of the +, and `note` covers any kept private.
// With `ranked` it's their favorite parks in order, of any kind, numbered from
// 1 again when it's filtered to the National Parks.
export function ParksDialog<P extends DialogPark>({ open, onOpenChange, title, parks: allParks, bucket, visited, note, ranked = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  parks: P[];
  bucket?: { has: (parkCode: string) => boolean; toggle: (park: P) => void };
  visited?: Set<string>;
  note?: string | null;
  ranked?: boolean;
}) {
  const [filter, setFilter] = useState<StampFilter>("all");
  const kinds = allParks.map(p => ({ park: p, is_national_park: p.is_national_park !== false }));
  const parks = ranked ? filterStamps(kinds, filter).map(k => k.park) : allParks;
  const noun = allParks.length === 1 ? "Park" : "Parks";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="flex max-h-[80vh] flex-col gap-0 overflow-hidden rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-0 sm:max-w-[440px]">
        <div style={{ padding: "20px 20px 10px" }}>
          <DialogTitle style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.2, color: "var(--ink)", paddingRight: 24 }}>{title}</DialogTitle>
          {allParks.length > 0 && <div style={{ fontSize: 14, color: "var(--ink-mute)", marginTop: 3 }}>{allParks.length} {ranked ? noun.toLowerCase() : `National ${noun}`}</div>}
          {ranked && stampFilterOptions(kinds) && <div style={{ marginTop: 12 }}><StampFilterPills stamps={kinds} value={filter} onChange={setFilter} /></div>}
        </div>
        <style>{`.pq-parks-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) }`}</style>
        <div style={{ overflowY: "auto", paddingBottom: 12 }}>
          {parks.map((p, i) => {
            const been = !!visited?.has(p.park_code);
            const add = been ? undefined : bucket;
            const listed = !!add?.has(p.park_code);
            const img = npsSized(p.image_url, 200);
            return (
              <div key={p.park_code} className="pq-parks-row" style={{ display: "flex", alignItems: "center", paddingRight: 20 }}>
                <Link href={`/parks/${p.park_code}`} onClick={() => onOpenChange(false)} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 14, padding: "8px 12px 8px 20px", textDecoration: "none" }}>
                  {ranked && <span style={{ minWidth: 20, fontSize: 18, fontWeight: 800, color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>}
                  {bucket ? (
                    <span style={{ width: 56, height: 56, borderRadius: 14, overflow: "hidden", flexShrink: 0, background: parkGradient(p.park_code) }}>
                      {img && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt="" loading="lazy" decoding="async" style={{ width: 56, height: 56, objectFit: "cover", display: "block" }} />
                      )}
                    </span>
                  ) : (
                    <span style={{ flexShrink: 0 }}><ParkStamp parkCode={p.park_code} name={p.name} states={p.states} colorIdx={p.colorIdx} size={56} idSuffix="-list" /></span>
                  )}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: "var(--ink)" }}>{shortPark(p.name)}</span>
                    <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)" }}>{statesLabel(p.states, 34)}</span>
                    {been && <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--visited)", marginTop: 1 }}>You&apos;ve been</span>}
                    {listed && <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "var(--bucket)", marginTop: 1 }}>On your bucket list</span>}
                  </span>
                  {!add && <ChevronRight size={16} style={{ color: "var(--ink-mute)", flexShrink: 0 }} />}
                </Link>
                {add && (
                  <button
                    type="button"
                    onClick={() => add.toggle(p)}
                    title={listed ? "Remove from bucket list" : "Add to bucket list"}
                    aria-label={listed ? `Remove ${p.name} from your bucket list` : `Add ${p.name} to your bucket list`}
                    style={{
                      width: 36, height: 36, borderRadius: 18, border: 0, padding: 0, flexShrink: 0, cursor: "pointer", color: "var(--ink)",
                      background: listed ? "rgba(224,164,74,0.16)" : "var(--surface-alt)", display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {listed ? <Bookmark size={16} fill={GOLD} color={GOLD} /> : <Plus size={17} strokeWidth={2.3} />}
                  </button>
                )}
              </div>
            );
          })}
          {note && <p style={{ margin: 0, padding: "8px 20px 6px", fontSize: 14, color: "var(--ink-mute)" }}>{note}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
