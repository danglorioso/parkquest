"use client";

import { useCallback, useEffect, useRef, useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { Search, X, ChevronDown, ChevronLeft, LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { ExploreHeader, SixtyFourCard } from "@/components/explore/ExploreTop";
import { ExploreSections } from "@/components/explore/ExploreSections";
import { ALL_TYPES, ExploreAllParks, ParkRows, ParkTypeTabs, isParkType, parksOfType, typeLabel } from "@/components/explore/AllParks";
import { ExploreRail } from "@/components/explore/ExploreRail";
import { FillPassport } from "@/components/explore/FillPassport";
import { ParkFiltersDialog } from "@/components/explore/ParkFiltersDialog";
import { ParkCard, CardSkeleton } from "@/components/ParkCard";
import { PublicNav, PUBLIC_NAV_HEIGHT } from "@/components/public/PublicNav";
import { PublicFooter } from "@/components/public/PublicFooter";
import { SignUpBanner } from "@/components/public/SignUpBanner";
import { NATIONAL_PARK_COUNT } from "@parkquest/types";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Park {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  image_url: string | null;
  is_national_park?: boolean;
  designation?: string | null;
}

interface Visit {
  park_code: string;
  is_bucket_list: boolean;
  visited_date: string | null;
}

type StatusFilter = "all" | "visited" | "bucketList" | "notVisited";
type SortBy = "closest" | "az" | "za";

// ── Helpers ───────────────────────────────────────────────────────────────────

function milesFrom(from: { lat: number; lng: number }, p: { latitude?: string | null; longitude?: string | null }): number {
  if (!p.latitude || !p.longitude) return Infinity;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const lat2 = parseFloat(p.latitude);
  const dLat = toRad(lat2 - from.lat);
  const dLng = toRad(parseFloat(p.longitude) - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(from.lat)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(a));
}

function parkStatus(code: string, visits: Visit[]): "visited" | "bucketList" | "notVisited" {
  const parkVisits = visits.filter((v) => v.park_code === code);
  if (parkVisits.some((v) => !v.is_bucket_list && v.visited_date)) return "visited";
  if (parkVisits.some((v) => v.is_bucket_list)) return "bucketList";
  return "notVisited";
}


// ── Regions ───────────────────────────────────────────────────────────────────

const REGIONS: { label: string; states: string[] }[] = [
  { label: "Northeast",     states: ["CT", "ME", "MA", "NH", "NJ", "NY", "PA", "RI", "VT"] },
  { label: "Mid-Atlantic",  states: ["DC", "DE", "MD", "NC", "VA", "WV"] },
  { label: "Southeast",     states: ["AL", "AR", "FL", "GA", "KY", "LA", "MS", "SC", "TN"] },
  { label: "Midwest",       states: ["IL", "IN", "IA", "KS", "MI", "MN", "MO", "NE", "ND", "OH", "SD", "WI"] },
  { label: "Southwest",     states: ["AZ", "NM", "OK", "TX"] },
  { label: "Mountain West", states: ["CO", "ID", "MT", "NV", "UT", "WY"] },
  { label: "Pacific Coast", states: ["CA", "OR", "WA"] },
  { label: "Alaska",        states: ["AK"] },
  { label: "Hawaii",        states: ["HI"] },
  { label: "Territories",   states: ["AS", "GU", "MP", "PR", "VI"] },
];

// ── Skeleton ──────────────────────────────────────────────────────────────────

// ── FilterSidebar ─────────────────────────────────────────────────────────────

interface FilterSidebarProps {
  parks: Park[];
  visits: Visit[];
  activitiesMap: Record<string, string[]>;
  topicsMap: Record<string, string[]>;
  loading: boolean;
  filtersLoading: boolean;
  statusFilter: StatusFilter;
  onStatusFilter: (s: StatusFilter) => void;
  stateFilter: string;
  onStateFilter: (s: string) => void;
  activityFilters: string[];
  onActivityToggle: (a: string) => void;
  onClearActivities: () => void;
  topicFilters: string[];
  onTopicToggle: (t: string) => void;
  onClearTopics: () => void;
  onResetAll: () => void;
  isPublic?: boolean;
}

function FilterSidebar({
  parks, visits, activitiesMap, topicsMap, loading, filtersLoading,
  statusFilter, onStatusFilter,
  stateFilter, onStateFilter,
  activityFilters, onActivityToggle, onClearActivities,
  topicFilters, onTopicToggle, onClearTopics,
  onResetAll,
  isPublic = false,
}: FilterSidebarProps) {
  const visitedCount = useMemo(() => parks.filter((p) => parkStatus(p.park_code, visits) === "visited").length, [parks, visits]);
  const bucketCount = useMemo(() => parks.filter((p) => parkStatus(p.park_code, visits) === "bucketList").length, [parks, visits]);
  const notYetCount = parks.length - visitedCount - bucketCount;

  const allActivities = useMemo(() => {
    const freq: Record<string, number> = {};
    parks.forEach((p) => {
      (activitiesMap[p.park_code] ?? []).forEach((a) => { freq[a] = (freq[a] ?? 0) + 1; });
    });
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name).slice(0, 35);
    const extras = activityFilters.filter((a) => !top.includes(a));
    return [...extras, ...top];
  }, [parks, activitiesMap, activityFilters]);

  const allTopics = useMemo(() => {
    const freq: Record<string, number> = {};
    parks.forEach((p) => {
      (topicsMap[p.park_code] ?? []).forEach((t) => { freq[t] = (freq[t] ?? 0) + 1; });
    });
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name).slice(0, 55);
    const extras = topicFilters.filter((t) => !top.includes(t));
    return [...extras, ...top];
  }, [parks, topicsMap, topicFilters]);

  const rowStyle = (active: boolean): React.CSSProperties => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "6px 10px",
    borderRadius: 8,
    cursor: "pointer",
    background: active ? "rgba(31,61,46,0.08)" : "transparent",
    border: "none",
    width: "100%",
    textAlign: "left",
    gap: 8,
  });

  // Sentence case (v2.1 redesign).
  const sectionLabel: React.CSSProperties = {
    padding: "4px 10px 6px",
    fontSize: 13,
    color: "var(--ink-mute)",
    fontWeight: 600,
  };

  const hasActiveFilters = statusFilter !== "all" || stateFilter !== "all" || activityFilters.length > 0 || topicFilters.length > 0;

  return (
    <aside
      style={{
        width: 220,
        flexShrink: 0,
        borderRight: "0.5px solid var(--hairline)",
        padding: "28px 0 28px",
        overflowY: "auto",
        background: "var(--bg)",
      }}
    >
      <div style={{ padding: "0 16px 10px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 16, color: "var(--ink)", fontWeight: 800 }}>
          Filters
        </span>
        <button
          onClick={onResetAll}
          style={{
            background: "none", border: "none", cursor: "pointer", fontSize: 10,
            fontFamily: "var(--font-mono)", fontWeight: 700, padding: 0, letterSpacing: "0.4px",
            color: "var(--primary)",
            visibility: hasActiveFilters ? "visible" : "hidden",
          }}
        >
          Reset
        </button>
      </div>

      {/* Status — hidden for public/unauthenticated view */}
      {!isPublic && (
        <>
          <div style={{ padding: "0 8px 20px" }}>
            <div style={sectionLabel}>Status</div>
            {([
              { value: "all",        label: "All parks",   count: parks.length },
              { value: "visited",    label: "Visited",     count: visitedCount },
              { value: "bucketList", label: "Bucket list", count: bucketCount },
              { value: "notVisited", label: "Not yet",     count: notYetCount },
            ] as { value: StatusFilter; label: string; count: number }[]).map(({ value, label, count }) => (
              <button key={value} onClick={() => onStatusFilter(value)} style={rowStyle(statusFilter === value)}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {value !== "all" && (
                    <div style={{
                      width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
                      background: value === "visited" ? "#2F7A4A" : value === "bucketList" ? "#D89A3A" : "transparent",
                      border: value === "notVisited" ? "1.5px solid var(--ink-mute)" : "none",
                    }} />
                  )}
                  <span style={{ fontSize: 12.5, fontWeight: statusFilter === value ? 700 : 500, color: statusFilter === value ? "var(--primary)" : "var(--ink)" }}>
                    {label}
                  </span>
                </div>
                {!loading && <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-mute)", fontWeight: 600 }}>{count}</span>}
              </button>
            ))}
          </div>

          <div style={{ height: "0.5px", background: "var(--hairline)", margin: "0 16px 20px" }} />
        </>
      )}

      {/* Location — states grouped by region */}
      <div style={{ padding: "0 8px 20px" }}>
        <div style={sectionLabel}>Location</div>
        <button onClick={() => onStateFilter("all")} style={rowStyle(stateFilter === "all")}>
          <span style={{ fontSize: 12.5, fontWeight: stateFilter === "all" ? 700 : 500, color: stateFilter === "all" ? "var(--primary)" : "var(--ink)" }}>
            All regions
          </span>
        </button>
        {REGIONS.map((region) => (
          <button key={region.label} onClick={() => onStateFilter(region.label)} style={rowStyle(stateFilter === region.label)}>
            <span style={{ fontSize: 12.5, fontWeight: stateFilter === region.label ? 700 : 500, color: stateFilter === region.label ? "var(--primary)" : "var(--ink)" }}>
              {region.label}
            </span>
          </button>
        ))}
      </div>

      <div style={{ height: "0.5px", background: "var(--hairline)", margin: "0 16px 20px" }} />

      {/* Activities */}
      <div style={{ padding: "0 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ ...sectionLabel, padding: 0 }}>Activities</span>
          {activityFilters.length > 0 && (
            <button onClick={onClearActivities} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 10, color: "var(--ink-mute)", fontFamily: "var(--font-mono)", fontWeight: 600, padding: 0 }}>
              CLEAR
            </button>
          )}
        </div>
        {filtersLoading ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[52, 72, 60, 88, 48, 68].map((w, i) => (
              <div key={i} style={{ height: 26, width: w, borderRadius: 100, background: "var(--surface-alt)", opacity: 0.7 }} />
            ))}
          </div>
        ) : allActivities.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {allActivities.map((activity) => (
              <button key={activity} onClick={() => onActivityToggle(activity)} style={chipStyle(activityFilters.includes(activity))}>
                {activity}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div style={{ height: "0.5px", background: "var(--hairline)", margin: "0 16px 20px" }} />

      {/* Topics */}
      <div style={{ padding: "0 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ ...sectionLabel, padding: 0 }}>Topics</span>
          {topicFilters.length > 0 && (
            <button onClick={onClearTopics} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 10, color: "var(--ink-mute)", fontFamily: "var(--font-mono)", fontWeight: 600, padding: 0 }}>
              CLEAR
            </button>
          )}
        </div>
        {filtersLoading ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {[64, 80, 56, 72, 48, 60].map((w, i) => (
              <div key={i} style={{ height: 26, width: w, borderRadius: 100, background: "var(--surface-alt)", opacity: 0.7 }} />
            ))}
          </div>
        ) : allTopics.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {allTopics.map((topic) => (
              <button key={topic} onClick={() => onTopicToggle(topic)} style={chipStyle(topicFilters.includes(topic))}>
                {topic}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function chipStyle(active: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    padding: "5px 11px",
    borderRadius: 100,
    border: active ? "0.5px solid var(--primary)" : "0.5px solid var(--hairline)",
    background: active ? "var(--primary)" : "var(--surface)",
    color: active ? "#FFFBF1" : "var(--ink)",
    fontSize: 12,
    fontWeight: active ? 600 : 400,
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition: "all 0.12s ease",
  };
}

// ── Page ──────────────────────────────────────────────────────────────────────

function ParksPageContent() {
  const { isLoaded, isSignedIn } = useUser();

  const [loading, setLoading] = useState(true);
  const [parks, setParks] = useState<Park[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [activitiesMap, setActivitiesMap] = useState<Record<string, string[]>>({});
  const [topicsMap, setTopicsMap] = useState<Record<string, string[]>>({});
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>("az");
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const searchParams = useSearchParams();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const s = searchParams.get("status");
    if (s === "visited" || s === "bucketList" || s === "notVisited") return s;
    return "all";
  });
  const [activityFilters, setActivityFilters] = useState<string[]>(() => {
    const a = searchParams.get("activity");
    return a ? [a] : [];
  });
  const [topicFilters, setTopicFilters] = useState<string[]>(() => {
    const t = searchParams.get("topic");
    return t ? [t] : [];
  });

  // Signed in, /parks is Explore, and ?type= (or a linked filter) is the full
  // list of parks behind its All parks section. Signed out, it's always the list.
  const typeParam = searchParams.get("type");
  const linkedStatus = searchParams.get("status");
  const type = isParkType(typeParam) ? typeParam : ALL_TYPES;
  const fullList = isParkType(typeParam) || !!(linkedStatus || searchParams.get("activity") || searchParams.get("topic"));
  const [exploreType, setExploreType] = useState(ALL_TYPES);
  const [layout, setLayout] = useState<"list" | "grid" | null>(null);
  const pickType = (key: string) => {
    setExploreType(key);
    const p = new URLSearchParams(window.location.search);
    p.set("type", key);
    window.history.replaceState(null, "", `${window.location.pathname}?${p}`);
  };

  // Links here from this page too (the footer's "Things to do"), so the
  // filters follow the address, not just the first load.
  const keepFilters = useRef(false);
  const linkedActivity = searchParams.get("activity");
  const linkedTopic = searchParams.get("topic");
  useEffect(() => {
    if (keepFilters.current) { keepFilters.current = false; return; }
    const s = linkedStatus;
    const a = linkedActivity;
    const t = linkedTopic;
    setStatusFilter(s === "visited" || s === "bucketList" || s === "notVisited" ? s : "all");
    setActivityFilters(a ? [a] : []);
    setTopicFilters(t ? [t] : []);
    if (a || t) { setStateFilter("all"); setQuery(""); }
  }, [linkedStatus, linkedActivity, linkedTopic]);

  // The full list starts at its top with nothing filtered, and leaving it
  // comes back to the section it opened from.
  const wasFull = useRef(fullList);
  useEffect(() => {
    if (!isSignedIn || wasFull.current === fullList) return;
    wasFull.current = fullList;
    document.getElementById("all-parks")?.scrollIntoView({ block: "start" });
    if (!fullList) { setStatusFilter("all"); setStateFilter("all"); setActivityFilters([]); setTopicFilters([]); setQuery(""); }
  }, [fullList, isSignedIn]);

  // Turning a linked filter off drops it from the address, so the same link
  // works again.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const a = p.get("activity");
    const t = p.get("topic");
    if ((!a || activityFilters.includes(a)) && (!t || topicFilters.includes(t))) return;
    p.delete("activity");
    p.delete("topic");
    if (!p.has("type")) p.set("type", ALL_TYPES); // stay on the full list
    keepFilters.current = true;
    window.history.replaceState(null, "", `${window.location.pathname}${p.size ? `?${p}` : ""}`);
  }, [activityFilters, topicFilters]);

  // A linked filter opens at the list, which is below the fold when signed in
  // and scrolled away when the link was in the footer.
  const listReady = !loading && !filtersLoading;
  useEffect(() => {
    if (listReady && (linkedActivity || linkedTopic)) document.getElementById("all-parks")?.scrollIntoView({ block: "start" });
  }, [listReady, linkedActivity, linkedTopic]);

  useEffect(() => {
    if (!isLoaded) return;

    const parksPromise = fetch("/api/parks").then((r) => r.ok ? r.json() : []);
    const visitsPromise = isSignedIn
      ? fetch("/api/visits").then((r) => r.ok ? r.json() : [])
      : Promise.resolve([]);

    Promise.all([parksPromise, visitsPromise]).then(([p, v]) => {
      setParks(p);
      setVisits(v);
      setLoading(false);
    });

    // Activities and topics are slow (NPS API) — load lazily in background
    Promise.all([
      fetch("/api/parks/activities").then((r) => r.ok ? r.json() : {}),
      fetch("/api/parks/topics").then((r) => r.ok ? r.json() : {}),
    ]).then(([a, t]) => {
      setActivitiesMap(a);
      setTopicsMap(t);
    }).catch(() => {}).finally(() => setFiltersLoading(false));
  }, [isLoaded, isSignedIn]);

  const toggleActivity = (activity: string) => {
    setActivityFilters((prev) =>
      prev.includes(activity) ? prev.filter((a) => a !== activity) : [...prev, activity]
    );
  };

  // Location is only requested once someone picks "Closest" — never on page
  // load, though a browser that already allows it puts the nearest parks first
  // in Explore's section. If it's refused, fall back to A to Z rather than showing a sort
  // label that isn't actually being applied.
  useEffect(() => {
    if (!isSignedIn || !navigator.permissions?.query || !navigator.geolocation) return;
    let gone = false;
    navigator.permissions.query({ name: "geolocation" }).then((perm) => {
      if (perm.state !== "granted" || gone) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (!gone) setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
        () => {},
        { maximumAge: 300000, timeout: 10000 }
      );
    }).catch(() => {});
    return () => { gone = true; };
  }, [isSignedIn]);
  const milesOf = useCallback((p: { latitude?: string | null; longitude?: string | null }) => {
    if (!userLoc) return null;
    const miles = milesFrom(userLoc, p);
    return Number.isFinite(miles) ? miles : null;
  }, [userLoc]);
  const handleSortChange = (s: SortBy) => {
    setSortBy(s);
    if (s !== "closest" || userLoc || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setSortBy("az"),
      { maximumAge: 300000, timeout: 10000 }
    );
  };

  const toggleTopic = (topic: string) => {
    setTopicFilters((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const typeParks = useMemo(() => parksOfType(parks, type), [parks, type]);
  const filtered = useMemo(() => {
    return typeParks.filter((p) => {
      const status = parkStatus(p.park_code, visits);
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (stateFilter !== "all") {
        const region = REGIONS.find((r) => r.label === stateFilter);
        const parkStates = p.states.split(",").map((s) => s.trim());
        if (!region || !parkStates.some((s) => region.states.includes(s))) return false;
      }
      if (activityFilters.length > 0) {
        const parkActivities = activitiesMap[p.park_code] ?? [];
        if (!activityFilters.every((a) => parkActivities.includes(a))) return false;
      }
      if (topicFilters.length > 0) {
        const parkTopics = topicsMap[p.park_code] ?? [];
        if (!topicFilters.every((t) => parkTopics.includes(t))) return false;
      }
      if (query) {
        const q = query.toLowerCase();
        return p.name.toLowerCase().includes(q) || p.states.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q);
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === "za") return b.name.localeCompare(a.name);
      if (sortBy === "closest" && userLoc) {
        const da = milesFrom(userLoc, a);
        const db = milesFrom(userLoc, b);
        if (da !== db) return da - db;
      }
      return a.name.localeCompare(b.name);
    });
  }, [typeParks, visits, activitiesMap, topicsMap, query, statusFilter, stateFilter, activityFilters, topicFilters, sortBy, userLoc]);

  const statuses = useMemo(() => new Map(parks.map((p) => [p.park_code, parkStatus(p.park_code, visits)])), [parks, visits]);
  const statusOf = useCallback((code: string) => statuses.get(code) ?? "notVisited", [statuses]);

  const hasFilter = query || statusFilter !== "all" || stateFilter !== "all" || activityFilters.length > 0 || topicFilters.length > 0;

  const filterSidebarProps = {
    parks: typeParks,
    visits,
    activitiesMap,
    topicsMap,
    loading,
    filtersLoading,
    statusFilter,
    onStatusFilter: setStatusFilter,
    stateFilter,
    onStateFilter: setStateFilter,
    activityFilters,
    onActivityToggle: toggleActivity,
    onClearActivities: () => setActivityFilters([]),
    topicFilters,
    onTopicToggle: toggleTopic,
    onClearTopics: () => setTopicFilters([]),
    onResetAll: () => { setStatusFilter("all"); setStateFilter("all"); setActivityFilters([]); setTopicFilters([]); setQuery(""); },
  };

  // Native appearance ignored borderRadius on macOS, so the corners didn't
  // match the search bar — drop it and draw the chevron ourselves.
  const sortSelect = (
    <div style={{ position: "relative", flexShrink: 0, height: 36 }}>
      <select
        value={sortBy}
        onChange={(e) => handleSortChange(e.target.value as SortBy)}
        aria-label="Sort parks"
        style={{
          appearance: "none", WebkitAppearance: "none", MozAppearance: "none",
          height: 36, boxSizing: "border-box", width: "100%",
          background: "var(--surface)", color: "var(--ink)", border: "0.5px solid var(--hairline)",
          borderRadius: 12, padding: "0 34px 0 14px", fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
        }}
      >
        <option value="closest">Closest</option>
        <option value="az">A to Z</option>
        <option value="za">Z to A</option>
      </select>
      <ChevronDown size={14} strokeWidth={2} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-mute)", pointerEvents: "none" }} />
    </div>
  );

  // Activities and topics load after the parks; until then a filter on them matches nothing.
  const waiting = loading || (filtersLoading && activityFilters.length + topicFilters.length > 0);

  // Rows when signed in, as in the app; photo cards for people just looking.
  const asList = (layout ?? (isSignedIn === false ? "grid" : "list")) === "list";
  const layoutButton = (
    <button
      type="button"
      onClick={() => setLayout(asList ? "grid" : "list")}
      aria-label={asList ? "Show as photo cards" : "Show as a list"}
      title={asList ? "Photo cards" : "List"}
      style={{
        width: 38, height: 38, flexShrink: 0, borderRadius: 12, cursor: "pointer", padding: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "var(--surface)", color: "var(--ink-soft)", border: "0.5px solid var(--hairline)",
      }}
    >
      {asList ? <LayoutGrid size={16} strokeWidth={2} /> : <List size={17} strokeWidth={2} />}
    </button>
  );

  const parkGrid = (
    <>
      {hasFilter && !waiting && (
        <div style={{ fontSize: 14, color: "var(--ink-mute)", marginBottom: 14, fontWeight: 600 }}>
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </div>
      )}
      {asList && (waiting || filtered.length > 0) ? (
        <ParkRows
          parks={filtered} statusOf={statusOf} milesOf={milesOf} showKind={type === ALL_TYPES} bones={waiting ? 18 : 0}
        />
      ) : waiting ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
          {Array.from({ length: 18 }).map((_, i) => <CardSkeleton key={i} index={i} />)}
        </div>
      ) : filtered.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
          {filtered.map((park) => (
            <ParkCard key={park.park_code} park={park} status={statusOf(park.park_code)} showStatus={isSignedIn} />
          ))}
        </div>
      ) : (
        <div style={{ textAlign: "center", padding: "80px 0", color: "var(--ink-mute)" }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>🏔</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: "var(--ink)", marginBottom: 6 }}>No parks found</div>
          <div style={{ fontSize: 13 }}>Try adjusting your search or filters.</div>
        </div>
      )}
      {!loading && (
        <div style={{ marginTop: 32, paddingTop: 20, borderTop: "0.5px solid var(--hairline)" }}>
          <p style={{ fontSize: 11, color: "var(--ink-mute)", lineHeight: 1.6, margin: 0 }}>
            Park information is sourced directly from the{" "}
            <a href="https://www.nps.gov" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
              National Park Service (NPS)
            </a>
            . ParkQuest does not guarantee the accuracy, completeness, or timeliness of any information displayed. Always verify details with official sources before your visit.
          </p>
        </div>
      )}
    </>
  );

  // For the v2.1 Explore (signed in).
  const [filtersOpen, setFiltersOpen] = useState(false);
  const statusCounts = useMemo(() => {
    const c = { visited: 0, bucketList: 0, notVisited: 0 };
    typeParks.forEach((p) => { c[statusOf(p.park_code)]++; });
    return c;
  }, [typeParks, statusOf]);
  const rankByUse = (m: Record<string, string[]>, limit: number) => {
    const freq: Record<string, number> = {};
    parks.forEach((p) => (m[p.park_code] ?? []).forEach((x) => { freq[x] = (freq[x] ?? 0) + 1; }));
    return Object.entries(freq).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n).slice(0, limit);
  };
  const topActivities = useMemo(() => rankByUse(activitiesMap, 40), [parks, activitiesMap]); // eslint-disable-line react-hooks/exhaustive-deps
  const topTopics = useMemo(() => rankByUse(topicsMap, 60), [parks, topicsMap]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each park's NPS activities and topics, lowercase, for Picked for you's newer interests.
  const parkTags = useMemo(() => {
    if (filtersLoading) return null;
    const m = new Map<string, Set<string>>();
    for (const src of [activitiesMap, topicsMap]) {
      for (const [code, names] of Object.entries(src)) {
        const set = m.get(code) ?? new Set<string>();
        names.forEach((n) => set.add(n.toLowerCase()));
        m.set(code, set);
      }
    }
    return m;
  }, [activitiesMap, topicsMap, filtersLoading]);

  const filterCount = (statusFilter !== "all" ? 1 : 0) + (stateFilter !== "all" ? 1 : 0)
    + activityFilters.length + topicFilters.length;
  const filtersButton = (
    <button
      onClick={() => setFiltersOpen(true)}
      style={{
        height: 38, padding: "0 14px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit",
        display: "flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 600,
        background: filterCount ? "var(--primary)" : "var(--surface)",
        color: filterCount ? "#FFFBF1" : "var(--ink-soft)",
        border: `0.5px solid ${filterCount ? "var(--primary)" : "var(--hairline)"}`,
      }}
    >
      <SlidersHorizontal size={15} strokeWidth={2} />
      Filters
      {filterCount > 0 && (
        <span style={{ minWidth: 18, height: 18, borderRadius: 9, background: "#FFFBF1", color: "var(--primary)", fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "0 5px" }}>
          {filterCount}
        </span>
      )}
    </button>
  );
  const filtersDialog = (statuses: React.ComponentProps<typeof ParkFiltersDialog>["statuses"]) => (
    <ParkFiltersDialog
      open={filtersOpen}
      onOpenChange={setFiltersOpen}
      statuses={statuses}
      status={statusFilter}
      onStatus={(k) => setStatusFilter(k as StatusFilter)}
      regions={REGIONS.map(r => r.label)}
      region={stateFilter}
      onRegion={setStateFilter}
      activities={topActivities}
      pickedActivities={activityFilters}
      onToggleActivity={toggleActivity}
      topics={topTopics}
      pickedTopics={topicFilters}
      onToggleTopic={toggleTopic}
      listsLoading={filtersLoading}
      hasFilter={filterCount > 0}
      onReset={() => { setStatusFilter("all"); setStateFilter("all"); setActivityFilters([]); setTopicFilters([]); }}
    />
  );

  // Public layout for unauthenticated users
  if (isLoaded && !isSignedIn) {
    return (
      <div style={{ minHeight: "100dvh", background: "var(--bg)" }}>
        <PublicNav active="parks" redirectTo="/parks" />

        <div style={{ display: "flex", height: `calc(100dvh - ${PUBLIC_NAV_HEIGHT}px)`, overflow: "hidden" }}>
          {/* Phones open the filters from a button instead (v2.1 redesign, session 51). */}
          <div className="hidden md:flex" style={{ flexShrink: 0 }}>
            <FilterSidebar {...filterSidebarProps} isPublic />
          </div>

          <div style={{ flex: 1, minWidth: 0, overflowY: "auto" }}>
            <div id="all-parks" className="px-4 md:px-8" style={{ paddingTop: 28, paddingBottom: 48 }}>
              {/* Header: no personal status anywhere when signed out (v2.1 redesign, session 39). */}
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink-mute)" }}>Every park, one place</div>
                <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.9, color: "var(--ink)", margin: "2px 0 2px" }}>Parks</h1>
                <div style={{ fontSize: 15, color: "var(--ink-soft)" }}>
                  {parks.filter(p => p.is_national_park).length || NATIONAL_PARK_COUNT} National Parks · {parks.length ? `${Math.floor(parks.length / 100) * 100}+` : "300+"} Park Areas
                </div>
              </div>

              {/* Search bar + sort */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
                <div style={{ flex: 1, minWidth: 0, height: 36, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 10, background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12, padding: "0 14px" }}>
                  <Search size={15} style={{ color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search parks…"
                    style={{ flex: 1, minWidth: 0, border: 0, outline: "none", background: "transparent", fontSize: 14, fontWeight: 500, color: "var(--ink)", fontFamily: "var(--font-sans)" }}
                  />
                  {query && (
                    <button onClick={() => setQuery("")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-mute)", display: "flex", padding: 0 }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div className="md:hidden">{filtersButton}</div>
                {sortSelect}
              </div>
              <div style={{ margin: "-8px 0 14px" }}><ParkTypeTabs value={type} onChange={pickType} /></div>

              {parkGrid}
            </div>
            <SignUpBanner title="Track your national park adventures" sub="Log visits, earn badges, and see which parks your friends have been to." />
            <PublicFooter />
          </div>
        </div>

        {filtersDialog([])}
      </div>
    );
  }

  // Signed in, the full list behind Explore's All parks section.
  if (fullList) {
    return (
      <DesktopShell>
        <div id="all-parks" style={{ padding: "24px 32px 40px", maxWidth: 1040, margin: "0 auto", scrollMarginTop: 54 }}>
          <Link href="/parks" style={{ display: "inline-flex", alignItems: "center", gap: 3, marginLeft: -4, fontSize: 14.5, fontWeight: 700, color: "var(--primary)", textDecoration: "none" }}>
            <ChevronLeft size={17} strokeWidth={2.4} />Explore
          </Link>
          <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.8, color: "var(--ink)", margin: "8px 0 2px" }}>{typeLabel(type)}</h1>
          <div style={{ fontSize: 15, color: "var(--ink-soft)", minHeight: 22 }}>
            {!loading && `${typeParks.length} ${typeParks.length === 1 ? "park" : "parks"} · ${statusCounts.visited} visited`}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "18px 0 8px", flexWrap: "wrap" }}>
            <div
              style={{
                flex: "1 1 200px", minWidth: 0, height: 38, boxSizing: "border-box",
                display: "flex", alignItems: "center", gap: 10,
                background: "var(--surface)", border: "0.5px solid var(--hairline)", borderRadius: 12,
                padding: "0 14px",
              }}
            >
              <Search size={15} style={{ color: "var(--ink-mute)", flexShrink: 0 }} strokeWidth={2} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search parks"
                style={{
                  flex: 1, minWidth: 0, border: 0, outline: "none",
                  background: "transparent", fontSize: 14.5,
                  color: "var(--ink)", fontFamily: "var(--font-sans)",
                }}
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear search" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-mute)", display: "flex", padding: 0 }}>
                  <X size={14} />
                </button>
              )}
            </div>
            {filtersButton}
            {sortSelect}
            {layoutButton}
          </div>
          <div style={{ marginBottom: 14 }}><ParkTypeTabs value={type} onChange={pickType} /></div>
          {parkGrid}
        </div>
        {filtersDialog([
          { key: "all", label: "All parks", count: typeParks.length },
          { key: "visited", label: "Visited", count: statusCounts.visited, dot: "var(--visited)" },
          { key: "bucketList", label: "Bucket list", count: statusCounts.bucketList, dot: "var(--bucket)" },
          { key: "notVisited", label: "To explore", count: statusCounts.notVisited, dot: "var(--unvisited)" },
        ])}
      </DesktopShell>
    );
  }

  // Authenticated layout: the v2.1 redesign's Explore (session 33). The date and
  // greeting, the National Parks card, the interests check-in, Picked for you and
  // the collections, with Great in {month}, recent trips and trending in the
  // right rail; then a short All parks section, whose See all is the list above.
  return (
    <DesktopShell rightRail={<ExploreRail parks={parks} visits={visits} loaded={!loading} />} railBorder={false}>
      <div style={{ padding: "28px 32px 40px", maxWidth: 1040, margin: "0 auto" }}>
        <ExploreHeader parks={parks} visits={visits} loaded={!loading} />
        <SixtyFourCard parks={parks} visits={visits} loaded={!loading} />
        <ExploreSections parks={parks} visits={visits} tags={parkTags} loaded={!loading} />
        <FillPassport visits={visits} loaded={!loading} />

        <ExploreAllParks
          parks={parks} statusOf={statusOf} milesOf={milesOf} loading={loading}
          type={exploreType} onType={setExploreType}
        />

        {/* Data attribution */}
        <div style={{ padding: "20px 0 8px", borderTop: "0.5px solid var(--hairline)", marginTop: 28 }}>
          <p style={{ fontSize: 12, color: "var(--ink-mute)", lineHeight: 1.6, margin: 0 }}>
            Park information is sourced directly from the{" "}
            <a href="https://www.nps.gov" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
              National Park Service (NPS)
            </a>
            . Weather forecasts are provided by the{" "}
            <a href="https://www.weather.gov" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
              National Weather Service (NWS)
            </a>
            . ParkQuest does not guarantee the accuracy, completeness, or timeliness of any information displayed. Always verify details before your visit.
          </p>
        </div>
      </div>
    </DesktopShell>
  );
}

export default function ParksPage() {
  return (
    <Suspense>
      <ParksPageContent />
    </Suspense>
  );
}
