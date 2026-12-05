"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { pickParks, parkHook, type Collection } from "@parkquest/types";
import { LineIcon } from "@/components/LineIcon";
import { useToast } from "@/components/ToastProvider";
import {
  activeInterests, basedOnLine, interestList, loadInterests, onInterestsChange,
  openInterestsDialog, saveInterests, type InterestsState,
} from "@/lib/interests.client";
import type { ExplorePark, ExploreVisit } from "@/components/explore/types";
import { npsSized, shortPark } from "@/components/explore/format";
import { parkGradient } from "@/lib/parkGradient";
import { fullStateName } from "@/lib/stateNames";

// The middle of the web Explore (v3 redesign, session 33), under the
// Sixty-Four card: the one-time interests check-in, Picked for you (ranked by
// the app's own pickParks, shared in @parkquest/types) with "Based on … ·
// Edit", and the collections in a 4-column grid. "Near you" stays app-only:
// the web doesn't ask for your location on Explore.

let collectionsCache: Collection[] | null = null;

export function ExploreSections({ parks, visits, tags }: {
  parks: ExplorePark[];
  visits: ExploreVisit[];
  /** Each park's NPS activities and topics, for the newer interests. */
  tags: Map<string, Set<string>> | null;
}) {
  const { toast } = useToast();
  const [interests, setInterests] = useState<InterestsState | null>(null);
  const [collections, setCollections] = useState<Collection[] | null>(collectionsCache);

  useEffect(() => {
    loadInterests().then(setInterests);
    return onInterestsChange(() => loadInterests().then(s => setInterests(s ? { ...s } : s)));
  }, []);
  useEffect(() => {
    if (collectionsCache) return;
    fetch("/api/collections")
      .then(r => (r.ok ? r.json() : null))
      .then((d: { collections?: Collection[] } | null) => {
        if (!d?.collections) return;
        collectionsCache = d.collections;
        setCollections(d.collections);
      })
      .catch(() => {});
  }, []);

  const visited = useMemo(
    () => new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code)),
    [visits],
  );
  const bucket = useMemo(() => new Set(visits.filter(v => v.is_bucket_list).map(v => v.park_code)), [visits]);
  const active = activeInterests(interests);
  const now = useMemo(() => new Date(), []);
  const picks = useMemo(
    () => (collections && parks.length
      ? pickParks({ parks, collections, interests: active, visited, bucket, now, tags: tags ?? undefined })
      : []),
    // `active` is rebuilt every render; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collections, parks, active.join(), visited, bucket, now, tags],
  );

  const showCheckIn = !!interests && interests.saved === null
    && !interests.checkInDismissed && interests.suggested.length > 0;
  const answerCheckIn = async (looksGood: boolean) => {
    if (!interests) return;
    const ok = await saveInterests({ ...(looksGood && { interests: interests.suggested }), check_in_dismissed: true });
    if (!ok) toast("Could not save your interests", "error");
  };

  const shown = (collections ?? []).filter(c => c.kind !== "near_you");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
      {showCheckIn && interests && (
        <div style={{
          background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 20,
          padding: "16px 18px", display: "flex", gap: 14, alignItems: "flex-start",
        }}>
          <span style={{
            width: 38, height: 38, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
            background: "color-mix(in srgb, var(--visited) 14%, transparent)", color: "var(--visited)",
          }}>
            <LineIcon name="sparkles" size={18} strokeWidth={1.9} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: "21px", color: "var(--ink)" }}>
              We picked <span style={{ color: "var(--visited)" }}>{interestList(interests.suggested)}</span> from your journal.
            </div>
            <div style={{ fontSize: 14, color: "var(--ink-mute)", marginTop: 2 }}>
              These shape your suggestions. Look right?
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button onClick={() => answerCheckIn(true)} style={btn("var(--primary)", "#FFFBF1")}>Looks good</button>
              <button onClick={() => openInterestsDialog({ fromCheckIn: true })} style={btn("var(--surface-alt)", "var(--ink)")}>Edit</button>
            </div>
          </div>
          <button onClick={() => answerCheckIn(false)} aria-label="Dismiss" style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", padding: 4 }}>
            <X size={18} />
          </button>
        </div>
      )}

      {picks.length > 0 && (
        <section>
          <SectionTitle>Picked for you</SectionTitle>
          <div style={{ fontSize: 14, color: "var(--ink-mute)", marginTop: 2, marginBottom: 12, display: "flex", gap: 4, minWidth: 0 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
              {active.length ? `Based on ${basedOnLine(active)}` : "Tailor these to you"}
            </span>
            <span>·</span>
            <button onClick={() => openInterestsDialog()} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 14, fontWeight: 700, color: "var(--ink)", fontFamily: "inherit", flexShrink: 0 }}>
              {active.length ? "Edit" : "Pick interests"}
            </button>
          </div>
          <div className="pq-rail" style={{ display: "flex", gap: 14, overflowX: "auto", scrollSnapType: "x mandatory", paddingBottom: 6 }}>
            {picks.map(p => (
              <PickCard key={p.park.park_code} park={p.park} why={p.why} season={p.season} />
            ))}
          </div>
        </section>
      )}

      {shown.length > 0 && (
        <section>
          <SectionTitle>Collections</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, marginTop: 12 }}>
            {shown.map(c => <CollectionTile key={c.slug} collection={c} visited={visited} />)}
          </div>
        </section>
      )}
      <style>{`.pq-rail::-webkit-scrollbar { display: none } .pq-rail { scrollbar-width: none }
        .pq-lift { transition: transform 160ms, box-shadow 160ms } .pq-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.12) }`}</style>
    </div>
  );
}

const btn = (bg: string, color: string): React.CSSProperties => ({
  height: 36, padding: "0 16px", borderRadius: 18, border: 0, cursor: "pointer",
  background: bg, color, fontSize: 14, fontWeight: 700, fontFamily: "inherit",
});

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontSize: 21, fontWeight: 800, letterSpacing: -0.5, color: "var(--ink)", margin: 0 }}>{children}</h2>;
}

function PickCard({ park, why, season }: {
  park: ExplorePark; why: string[]; season: { label: string; now: boolean } | null;
}) {
  const photo = npsSized(park.image_url, 900);
  return (
    <Link
      href={`/parks/${park.park_code}`}
      className="pq-lift"
      style={{
        width: 272, flexShrink: 0, scrollSnapAlign: "start", textDecoration: "none",
        borderRadius: 22, overflow: "hidden", background: "var(--surface)", border: "0.5px solid var(--hairline)",
      }}
    >
      <div style={{ position: "relative", height: 168, background: parkGradient(park.park_code) }}>
        {photo && <img src={photo} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.55), transparent 55%)" }} />
        <div style={{ position: "absolute", left: 14, right: 14, bottom: 12 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "rgba(255,251,241,0.85)" }}>{fullStateName(park.states.split(",")[0]?.trim())}</div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, lineHeight: "25px", color: "#FFFBF1" }}>{shortPark(park.name)}</div>
        </div>
      </div>
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontSize: 14, lineHeight: "19px", color: "var(--ink-soft)", minHeight: 57, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {parkHook(park.description)}
        </div>
        <div style={{ display: "flex", gap: 6, overflow: "hidden" }}>
          {why.map(w => (
            <span key={w} style={chip("color-mix(in srgb, var(--visited) 14%, transparent)", "var(--visited)")}>{w}</span>
          ))}
          {season && (
            <span style={chip(season.now ? "rgba(217,115,63,0.16)" : "var(--surface-alt)", season.now ? "var(--accent)" : "var(--ink-soft)")}>{season.label}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

const chip = (bg: string, color: string): React.CSSProperties => ({
  padding: "3px 8px", borderRadius: 7, background: bg, color, fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap",
});

/** A collection tile: its gradient and icon, "N of M" stamped and a thin progress bar. */
export function CollectionTile({ collection: c, visited }: { collection: Collection; visited: Set<string> }) {
  const total = c.park_codes.length;
  const done = c.park_codes.filter(code => visited.has(code)).length;
  return (
    <Link
      href={`/collections/${c.slug}`}
      className="pq-lift"
      style={{
        position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between",
        height: 150, padding: 14, borderRadius: 20, textDecoration: "none", color: "#FFFBF1",
        background: `linear-gradient(150deg, ${c.color_start}, ${c.color_end})`, overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <LineIcon name={c.icon} size={24} color="#FFFBF1" />
        {total > 0 && (
          <span style={{ fontSize: 12.5, fontWeight: 700, padding: "3px 8px", borderRadius: 9, background: "rgba(0,0,0,0.25)" }}>
            {done} of {total}
          </span>
        )}
      </div>
      <div>
        <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.3 }}>{c.name}</div>
        <div style={{ fontSize: 13, color: "rgba(255,251,241,0.8)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.subtitle}</div>
        {total > 0 && (
          <div style={{ height: 3, borderRadius: 2, background: "rgba(255,251,241,0.25)", marginTop: 8, overflow: "hidden" }}>
            <div style={{ width: `${(done / total) * 100}%`, height: "100%", background: "#F3D9A4" }} />
          </div>
        )}
      </div>
    </Link>
  );
}

