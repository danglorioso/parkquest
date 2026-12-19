"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MOST_VISITED } from "@parkquest/types";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { fullStateName, statesLabel } from "@/lib/stateNames";
import { TeamStar } from "@/components/AdminStar";
import { npsSized } from "@/components/explore/format";

// The ⌘K search palette (v2.1 redesign, session 32): one centered CommandDialog
// for the sidebar's Search, ⌘K anywhere, and later the public header and the
// map's "Find a park" (sessions 34 and 39; the map passes onPickPark).
// - Empty, signed in: Recently visited, On your bucket list, People (friends).
// - Empty, signed out: Popular parks (the 10 busiest), no People.
// - Empty, Log a visit's park picker (parksOnly): Recently visited, then
//   every park A to Z under its letter, as in the app (Dan, Dec 19).
// - Typing: National Parks (5), Park Areas (4) and People, each word matching
//   the name, the state or the designation.
// - Scope pills: All · National Parks · Park Areas · People. A scope shows its
//   group in full.
// - Visited / Bucket list tags (signed in). The first result is highlighted;
//   ↑↓ moves, ↵ opens, esc closes (cmdk and the dialog do these).

interface Park {
  park_code: string;
  name: string;
  states: string;
  image_url?: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}
interface Visit { park_code: string; is_bucket_list: boolean; visited_date: string | null }
interface Person { username: string; display_name: string | null; avatar_url: string | null }
type Status = "visited" | "bucketList" | null;
type Scope = "all" | "np" | "areas" | "people";

const SCOPES: { key: Scope; label: string }[] = [
  { key: "all", label: "All" },
  { key: "np", label: "National Parks" },
  { key: "areas", label: "Park Areas" },
  { key: "people", label: "People" },
];

// Session cache, so reopening the palette is instant.
let parksCache: Park[] | null = null;

/** Lowercase words a park answers to: its name, states (codes and names) and designation. */
function haystack(p: Park) {
  const states = p.states.split(",").map(s => s.trim()).filter(Boolean);
  return [p.name, ...states, ...states.map(s => fullStateName(s)), p.designation ?? "", p.is_national_park ? "national park" : ""]
    .join(" ").toLowerCase();
}

function stateLine(p: Park) {
  return statesLabel(p.states, !p.is_national_park && p.designation ? 18 : 34);
}

export function SearchPalette({
  open,
  onOpenChange,
  onPickPark,
  parksOnly = false,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Instead of opening the park page (the map flies to the park). */
  onPickPark?: (parkCode: string) => void;
  /** Parks only, no People (Log a visit's park picker). */
  parksOnly?: boolean;
  title?: string;
}) {
  const router = useRouter();
  const [parks, setParks] = useState<Park[]>(parksCache ?? []);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [friends, setFriends] = useState<Person[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const peopleReq = useRef(0);
  const withPeople = signedIn && !parksOnly;

  // Parks once a session; your visits and friends each time it opens.
  useEffect(() => {
    if (!open) return;
    if (!parksCache) {
      fetch("/api/parks").then(r => (r.ok ? r.json() : [])).then((p: Park[]) => { parksCache = p; setParks(p); }).catch(() => {});
    }
    fetch("/api/visits")
      .then(r => { setSignedIn(r.ok); return r.ok ? r.json() : []; })
      .then((v: Visit[]) => setVisits(Array.isArray(v) ? v : []))
      .catch(() => {});
    fetch("/api/friends?type=friends&limit=5")
      .then(r => (r.ok ? r.json() : []))
      .then((f: Person[]) => setFriends(Array.isArray(f) ? f.slice(0, 5) : []))
      .catch(() => {});
  }, [open]);

  // Fresh each time it opens.
  useEffect(() => {
    if (!open) { setQ(""); setScope("all"); setPeople([]); }
  }, [open]);

  // People as you type (signed in only; the API returns none signed out).
  useEffect(() => {
    const term = q.trim();
    const id = ++peopleReq.current;
    if (!term || !withPeople) { setPeople([]); return; }
    const t = setTimeout(() => {
      fetch(`/api/users?search=${encodeURIComponent(term)}&limit=8`)
        .then(r => (r.ok ? r.json() : []))
        .then((d: Person[]) => { if (id === peopleReq.current) setPeople(Array.isArray(d) ? d : []); })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [q, withPeople]);

  const statusOf = useMemo(() => {
    const m = new Map<string, Status>();
    for (const v of visits) {
      if (!v.is_bucket_list && v.visited_date) m.set(v.park_code, "visited");
      else if (v.is_bucket_list && m.get(v.park_code) !== "visited") m.set(v.park_code, "bucketList");
    }
    return m;
  }, [visits]);

  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p])), [parks]);
  // Every park under its first letter, A to Z (the park picker's list).
  const byLetter = useMemo(() => {
    const groups = new Map<string, Park[]>();
    for (const p of [...parks].sort((a, b) => a.name.localeCompare(b.name))) {
      const c = (p.name[0] ?? "#").toUpperCase();
      const letter = /[A-Z]/.test(c) ? c : "#";
      groups.set(letter, [...(groups.get(letter) ?? []), p]);
    }
    return [...groups];
  }, [parks]);

  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const hit = parks.filter(p => { const h = haystack(p); return words.every(w => h.includes(w)); });
    // Names that start with the query first, then A–Z.
    const first = words[0];
    hit.sort((a, b) =>
      Number(!a.name.toLowerCase().startsWith(first)) - Number(!b.name.toLowerCase().startsWith(first))
      || a.name.localeCompare(b.name));
    return { np: hit.filter(p => p.is_national_park), areas: hit.filter(p => !p.is_national_park) };
  }, [q, parks]);

  const close = () => onOpenChange(false);
  const openPark = (code: string) => {
    close();
    if (onPickPark) onPickPark(code);
    else router.push(`/parks/${code}`);
  };
  const openPerson = (username: string) => { close(); router.push(`/u/${username}`); };

  const parkRow = (p: Park, group: string) => {
    const status = signedIn ? statusOf.get(p.park_code) ?? null : null;
    return (
      <CommandItem key={`${group}-${p.park_code}`} value={`${group}-${p.park_code}`} onSelect={() => openPark(p.park_code)}>
        <div style={{ width: 38, height: 38, borderRadius: 9, overflow: "hidden", flexShrink: 0, background: "var(--surface-alt)" }}>
          {/* A small copy, loaded as it scrolls in: the picker lists every park. */}
          {p.image_url ? <img src={npsSized(p.image_url, 120) ?? undefined} alt="" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 650, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</div>
          <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {stateLine(p)}{!p.is_national_park && p.designation ? ` · ${p.designation}` : ""}
          </div>
        </div>
        {status && (
          <span style={{
            fontSize: 12.5, fontWeight: 700, padding: "2px 8px", borderRadius: 7, flexShrink: 0,
            color: status === "visited" ? "var(--visited)" : "var(--bucket)",
            background: `color-mix(in srgb, ${status === "visited" ? "var(--visited)" : "var(--bucket)"} 14%, transparent)`,
          }}>
            {status === "visited" ? "Visited" : "Bucket list"}
          </span>
        )}
      </CommandItem>
    );
  };

  const personRow = (u: Person, group: string) => (
    <CommandItem key={`${group}-${u.username}`} value={`${group}-${u.username}`} onSelect={() => openPerson(u.username)}>
      {u.avatar_url ? (
        <img src={u.avatar_url} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
      ) : (
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13.5, flexShrink: 0 }}>
          {(u.display_name || u.username)[0]?.toUpperCase()}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}><div style={{ fontWeight: 650, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.display_name || `@${u.username}`}</div><TeamStar username={u.username} size={13} /></div>
        {u.display_name && <div style={{ fontSize: 13, color: "var(--ink-mute)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{u.username}</div>}
      </div>
    </CommandItem>
  );

  // What to show.
  const scopes = withPeople ? SCOPES : SCOPES.filter(s => s.key !== "people");
  let body: React.ReactNode;
  if (!matches) {
    const pick = (codes: string[]) => codes.map(c => byCode.get(c)).filter((p): p is Park => !!p);
    const inScope = (p: Park) => scope === "all" || (scope === "np" ? !!p.is_national_park : !p.is_national_park);
    if (parksOnly) {
      // Latest first: visits come back newest first from /api/visits.
      const seen = new Set<string>();
      const recent = visits.filter(v => !v.is_bucket_list && v.visited_date && !seen.has(v.park_code) && seen.add(v.park_code))
        .slice(0, 5).map(v => v.park_code);
      const recentParks = pick(recent).filter(inScope);
      body = (
        <>
          {recentParks.length > 0 && <CommandGroup heading="Recently visited">{recentParks.map(p => parkRow(p, "recent"))}</CommandGroup>}
          {byLetter.map(([letter, ps]) => {
            const shown = ps.filter(inScope);
            return shown.length ? <CommandGroup key={letter} heading={letter}>{shown.map(p => parkRow(p, "az"))}</CommandGroup> : null;
          })}
        </>
      );
    } else if (!signedIn) {
      body = <CommandGroup heading="Popular parks">{pick([...MOST_VISITED]).map(p => parkRow(p, "pop"))}</CommandGroup>;
    } else {
      // Latest first: visits come back newest first from /api/visits.
      const seen = new Set<string>();
      const recent = visits.filter(v => !v.is_bucket_list && v.visited_date && !seen.has(v.park_code) && seen.add(v.park_code))
        .slice(0, 5).map(v => v.park_code);
      const bucket = visits.filter(v => v.is_bucket_list && statusOf.get(v.park_code) === "bucketList").slice(0, 5).map(v => v.park_code);
      const showParks = scope !== "people";
      const filterScope = (ps: Park[]) => ps.filter(p => scope === "all" || (scope === "np" ? p.is_national_park : !p.is_national_park));
      const recentParks = showParks ? filterScope(pick(recent)) : [];
      const bucketParks = showParks ? filterScope(pick(bucket)) : [];
      body = (
        <>
          {recentParks.length > 0 && <CommandGroup heading="Recently visited">{recentParks.map(p => parkRow(p, "recent"))}</CommandGroup>}
          {bucketParks.length > 0 && <CommandGroup heading="On your bucket list">{bucketParks.map(p => parkRow(p, "bucket"))}</CommandGroup>}
          {withPeople && (scope === "all" || scope === "people") && friends.length > 0 && (
            <CommandGroup heading="People">{friends.map(u => personRow(u, "friends"))}</CommandGroup>
          )}
          {!recentParks.length && !bucketParks.length && !(withPeople && friends.length && (scope === "all" || scope === "people")) && (
            <CommandGroup heading="Popular parks">{filterScope(pick([...MOST_VISITED])).map(p => parkRow(p, "pop"))}</CommandGroup>
          )}
        </>
      );
    }
  } else {
    const np = scope === "all" ? matches.np.slice(0, 5) : scope === "np" ? matches.np : [];
    const areas = scope === "all" ? matches.areas.slice(0, 4) : scope === "areas" ? matches.areas : [];
    const ppl = scope === "all" ? people.slice(0, 4) : scope === "people" ? people : [];
    body = (
      <>
        <CommandEmpty>Nothing matches “{q.trim()}”.</CommandEmpty>
        {np.length > 0 && <CommandGroup heading="National Parks">{np.map(p => parkRow(p, "np"))}</CommandGroup>}
        {areas.length > 0 && <CommandGroup heading="Park Areas">{areas.map(p => parkRow(p, "areas"))}</CommandGroup>}
        {ppl.length > 0 && <CommandGroup heading="People">{ppl.map(u => personRow(u, "people"))}</CommandGroup>}
      </>
    );
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? "Search"}
      description={withPeople ? "Search parks and people" : "Search parks"}
      commandProps={{ shouldFilter: false, loop: true }}
    >
      <CommandInput
        value={q}
        onValueChange={setQ}
        placeholder={withPeople ? "Parks, states or people" : "Parks, states or monuments"}
      />
      <div style={{ display: "flex", gap: 6, padding: "10px 14px 2px", overflowX: "auto" }}>
        {scopes.map(s => {
          const on = s.key === scope;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setScope(s.key)}
              aria-pressed={on}
              style={{
                flexShrink: 0, whiteSpace: "nowrap", cursor: "pointer", fontFamily: "inherit",
                fontSize: 13.5, fontWeight: 600, padding: "5px 12px", borderRadius: 999,
                border: `0.5px solid ${on ? "var(--primary)" : "var(--hairline)"}`,
                background: on ? "var(--primary)" : "transparent",
                color: on ? "#FFFBF1" : "var(--ink-soft)",
              }}
            >
              {s.label}
            </button>
          );
        })}
      </div>
      <CommandList>{body}</CommandList>
      <div style={{ display: "flex", gap: 14, padding: "8px 16px", borderTop: "0.5px solid var(--hairline)", fontSize: 12.5, color: "var(--ink-mute)" }}>
        <span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span>
      </div>
    </CommandDialog>
  );
}
