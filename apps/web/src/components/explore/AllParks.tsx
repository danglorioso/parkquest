"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, ChevronRight, Search } from "lucide-react";
import { PARK_TYPE_DEFS, fmtMilesAway, matchesParkType, parkKind, shortParkName } from "@parkquest/types";
import { ParkStamp, stampSeed } from "@/components/desktop/ParkStamp";
import { useDistanceUnit } from "@/lib/distance.client";
import { parkGradient } from "@/lib/parkGradient";
import { statesLabel } from "@/lib/stateNames";
import { Bone } from "./Bone";
import { SectionTitle } from "./ExploreSections";
import { npsSized } from "./format";
import type { ExplorePark } from "./types";

// All parks, as in the app (apps/mobile/components/AllParks.tsx): one short
// section at the bottom of Explore. Tabs pick the designation, the card shows
// a few of its parks, and See all opens the full list (/parks?type=…), which
// uses the same tabs and rows with search, filters, and sorting.

const PREVIEW = 6;
/** The tab for every designation at once. */
export const ALL_TYPES = "all";

type Status = "visited" | "bucketList" | "notVisited";

export const isParkType = (key: string | null): key is string =>
  key === ALL_TYPES || PARK_TYPE_DEFS.some(t => t.key === key);

export const typeLabel = (key: string) => PARK_TYPE_DEFS.find(t => t.key === key)?.label ?? "All parks";

/** "National Historic Sites" → "Historic Sites", for the tabs. National Parks keeps its name. */
const tabLabel = (key: string, label: string) => (key === "national_park" ? label : label.replace(/^National /, ""));

export function parksOfType<T extends { is_national_park?: boolean; designation?: string | null }>(parks: T[], key: string): T[] {
  const type = PARK_TYPE_DEFS.find(t => t.key === key);
  return type ? parks.filter(p => matchesParkType(type, p)) : parks;
}

/** All, National Parks, Monuments… They wrap on a computer and slide sideways on a phone. */
export function ParkTypeTabs({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const tabs = [{ key: ALL_TYPES, label: "All" }, ...PARK_TYPE_DEFS.map(t => ({ key: t.key, label: tabLabel(t.key, t.label) }))];
  return (
    <div role="group" aria-label="Kind of park" className="pq-type-tabs">
      {tabs.map(t => (
        <button key={t.key} type="button" className="pq-type-tab" aria-pressed={t.key === value} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
      <style>{`.pq-type-tabs { display: flex; flex-wrap: wrap; column-gap: 20px }
        .pq-type-tab { position: relative; height: 38px; padding: 0; border: 0; background: none; cursor: pointer; white-space: nowrap; flex-shrink: 0;
          font-family: inherit; font-size: 14.5px; font-weight: 600; color: var(--ink-mute); transition: color 120ms }
        .pq-type-tab:hover, .pq-type-tab[aria-pressed="true"] { color: var(--ink) }
        .pq-type-tab[aria-pressed="true"] { font-weight: 800 }
        .pq-type-tab[aria-pressed="true"]::after { content: ""; position: absolute; left: 0; right: 0; bottom: 3px; height: 2.5px; border-radius: 2px; background: var(--primary) }
        .pq-type-tab:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; border-radius: 4px }
        @media (max-width: 767px) {
          .pq-type-tabs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none }
          .pq-type-tabs::-webkit-scrollbar { display: none }
        }`}</style>
    </div>
  );
}

/** A park: its photo, name, how far it is, and its stamp once you've been. */
function ParkRow({ park, status, miles, showKind }: {
  park: ExplorePark;
  status: Status;
  miles: number | null;
  /** Say which kind of park it is, when the list mixes them. */
  showKind: boolean;
}) {
  const unit = useDistanceUnit();
  const [failed, setFailed] = useState(false);
  const photo = npsSized(park.image_url, 200);
  const sub = [
    miles != null ? fmtMilesAway(miles, unit) : null,
    showKind ? (park.is_national_park ? "National Park" : park.designation ?? parkKind(park.name)) : null,
    statesLabel(park.states, showKind ? 14 : 26),
  ].filter(Boolean).join(" · ");
  return (
    <Link href={`/parks/${park.park_code}`} className="pq-park-row" title={park.name}>
      <span style={{ width: 52, height: 52, borderRadius: 13, overflow: "hidden", flexShrink: 0, background: parkGradient(park.park_code) }}>
        {photo && !failed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} style={{ width: 52, height: 52, objectFit: "cover", display: "block" }} />
        )}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="pq-park-row-line" style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: -0.2, color: "var(--ink)" }}>{shortParkName(park.name)}</span>
        <span className="pq-park-row-line" style={{ fontSize: 13.5, color: "var(--ink-mute)", marginTop: 2 }}>{sub}</span>
      </span>
      {status === "visited" ? (
        <span role="img" aria-label="Visited" style={{ flexShrink: 0 }}>
          <ParkStamp parkCode={park.park_code} name={park.name} states={park.states} colorIdx={stampSeed(park.park_code)} size={46} idSuffix="-row" />
        </span>
      ) : status === "bucketList" ? (
        <Bookmark size={17} fill="var(--bucket)" color="var(--bucket)" aria-label="On your bucket list" style={{ flexShrink: 0, marginRight: 14 }} />
      ) : null}
    </Link>
  );
}

/** Rows of parks in one card, in as many columns as fit. */
export function ParkRows({ parks, statusOf, milesOf, showKind, bones = 0, footer }: {
  parks: ExplorePark[];
  statusOf: (code: string) => Status;
  milesOf: (park: ExplorePark) => number | null;
  showKind: boolean;
  /** Placeholder rows to show instead, while the parks load. */
  bones?: number;
  footer?: React.ReactNode;
}) {
  return (
    <div style={{ borderRadius: 20, overflow: "hidden", background: "var(--surface)", border: "0.5px solid var(--hairline)" }}>
      <div className="pq-park-rows">
        {bones ? Array.from({ length: bones }, (_, i) => (
          <div key={i} className="pq-park-row">
            <Bone w={52} h={52} r={13} />
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><Bone w={150} h={13} r={5} /><Bone w={90} h={11} r={5} /></div>
          </div>
        )) : parks.map(p => (
          <ParkRow key={p.park_code} park={p} status={statusOf(p.park_code)} miles={milesOf(p)} showKind={showKind} />
        ))}
      </div>
      {footer}
      <style>{`.pq-park-rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); margin-top: -1px }
        .pq-park-row { display: flex; align-items: center; gap: 13px; min-width: 0; min-height: 74px; box-sizing: border-box; padding: 10px 14px;
          border-top: 1px solid var(--hairline-soft); text-decoration: none; transition: background 120ms }
        a.pq-park-row:hover { background: var(--surface-alt) }
        a.pq-park-row:focus-visible { outline: 2px solid var(--primary); outline-offset: -3px; border-radius: 14px }
        .pq-park-row-line { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }`}</style>
    </div>
  );
}

/** Explore's section: nearest first when the location is known, otherwise A to Z. */
export function ExploreAllParks({ parks, statusOf, milesOf, loading, type, onType }: {
  parks: ExplorePark[];
  statusOf: (code: string) => Status;
  milesOf: (park: ExplorePark) => number | null;
  loading: boolean;
  type: string;
  onType: (key: string) => void;
}) {
  const ofType = useMemo(() => parksOfType(parks, type), [parks, type]);
  const shown = useMemo(() => ofType
    .map(park => ({ park, miles: milesOf(park) ?? Infinity }))
    .sort((a, b) => (a.miles === b.miles ? 0 : a.miles - b.miles) || a.park.name.localeCompare(b.park.name))
    .slice(0, PREVIEW).map(x => x.park), [ofType, milesOf]);
  const visited = ofType.filter(p => statusOf(p.park_code) === "visited").length;
  const href = `/parks?type=${type}`;
  return (
    <section id="all-parks" style={{ marginTop: 34, scrollMarginTop: 20 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <SectionTitle>All parks</SectionTitle>
        <Link href={href} aria-label="Search and filter all parks" title="Search and filter" style={{ display: "flex", padding: 6, margin: -6, color: "var(--primary)" }}>
          <Search size={18} strokeWidth={2.3} />
        </Link>
      </div>
      <div style={{ margin: "4px 0 10px" }}><ParkTypeTabs value={type} onChange={onType} /></div>
      <ParkRows
        parks={shown} statusOf={statusOf} milesOf={milesOf} showKind={type === ALL_TYPES} bones={loading ? PREVIEW : 0}
        footer={!loading && ofType.length > 0 && (
          <Link href={href} className="pq-park-row" style={{ minHeight: 50, padding: "8px 16px" }}>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: "var(--primary)" }}>
              See all {ofType.length}{type === ALL_TYPES ? " parks" : ` ${typeLabel(type)}`}
            </span>
            {visited > 0 && <span style={{ fontSize: 13.5, color: "var(--ink-mute)" }}>{visited} visited</span>}
            <ChevronRight size={16} color="var(--ink-mute)" />
          </Link>
        )}
      />
    </section>
  );
}
