"use client";

import React from "react";
import { useUser } from "@clerk/nextjs";
import type { MapShow, MapView, TasteTrip } from "@parkquest/types";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { DesktopShell } from "@/components/desktop/DesktopShell";
import { type FilterStatus } from "@/components/desktop/MapLeftPanel";
import { MapRightPanel, PANEL_SPACE } from "@/components/desktop/MapRightPanel";
import { SearchPalette } from "@/components/SearchPalette";
import { FindAParkButton, MapLegend, MapOptionsPopover, MapShowingMenu, MapStatusBar, type StatusChoice } from "@/components/desktop/MapControls";
import { LABEL_FONT_DEFAULT } from "@/components/desktop/MapLabelsControl";
import { PARK_TYPES, DEFAULT_PARK_TYPES, WEB_DEFAULT_MAP_VIEW } from "@/components/desktop/MapParkTypesControl";
import { LogVisitModal } from "@/components/LogVisitModal";
import type { VisitDraft } from "@/components/LogVisitModal";
import type { NpsSummary } from "@/app/api/parks/nps-all/route";
import { PublicMapView } from "./PublicMapView";

const USAMap = dynamic(() => import("@/components/USAMapGL"), {
  ssr: false,
  loading: () => <div className="h-full w-full" style={{ background: "#CECDBC" }} />,
});

interface ParkFromDB {
  park_code: string;
  name: string;
  states: string;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  image_url: string | null;
  is_national_park: boolean;
  designation: string | null;
}

export interface VisitEntry {
  id: number;
  visited_date: string;
  end_date?: string | null;
  title?: string | null;
  notes?: string | null;
}

interface ParkForMap {
  park_code: string;
  name: string;
  states: string;
  position: [number, number];
  status: 'visited' | 'notVisited' | 'bucketList';
  description?: string;
  visitedDate?: string | null;
  visitedEndDate?: string | null;
  title?: string | null;
  notes?: string | null;
  photos?: string[] | null;
  visibility?: string | null;
  visits?: VisitEntry[];
  image_url?: string | null;
  is_national_park: boolean;
  designation: string | null;
}


const SHOW_TO_FILTER: Record<MapShow, FilterStatus> = { all: "all", visited: "visited", bucket_list: "bucketList", to_go: "notVisited" };

function SignedInMap() {
  const { isSignedIn, isLoaded } = useUser();
  const router = useRouter();

  const [parks, setParks] = useState<ParkForMap[]>([]);
  const [trips, setTrips] = useState<TasteTrip[] | null>(null);
  const [npsCache, setNpsCache] = useState<Record<string, NpsSummary>>({});
  const [logVisitOpen, setLogVisitOpen] = useState(false);
  const [logVisitDraft, setLogVisitDraft] = useState<Partial<VisitDraft> | undefined>(undefined);
  const [logVisitEditMode, setLogVisitEditMode] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  // Every park type until a saved Default map view says otherwise (the app
  // opens on National Parks; a big screen has room for all the dots).
  const [enabledParkTypes, setEnabledParkTypes] = useState<Set<string>>(() => new Set(WEB_DEFAULT_MAP_VIEW.park_types));
  const [labelsEnabled, setLabelsEnabled] = useState(true);
  const [labelFontSize, setLabelFontSize] = useState(LABEL_FONT_DEFAULT);
  const [selectedParkCode, setSelectedParkCode] = useState<string | null>(null);
  const initialFlyDoneRef = useRef(false);
  const initialParkCodeRef = useRef<string | null>(null);

  // Derive selected park from parks state so it auto-updates after status changes
  const selectedPark = selectedParkCode
    ? parks.find((p) => p.park_code === selectedParkCode) ?? null
    : null;

  // Read ?park= from URL on mount and pre-select that park
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("park");
    if (code) {
      initialParkCodeRef.current = code;
      setSelectedParkCode(code);
    }
  }, []);

  const [spotOpen, setSpotOpen] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<{ coords: [number, number]; rightPadding: number; whole?: boolean } | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  // The map opens on your Default map view (Settings), the same saved
  // setting the app uses: which parks to show and which park types.
  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    fetch("/api/preferences")
      .then(r => (r.ok ? r.json() : null))
      .then((p: { map_view?: MapView | null } | null) => {
        const v = p?.map_view;
        if (cancelled || !v) return;
        setFilterStatus(SHOW_TO_FILTER[v.show] ?? "all");
        const types = v.park_types.filter(k => PARK_TYPES.some(t => t.key === k));
        if (types.length) setEnabledParkTypes(new Set(types));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isSignedIn]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const fetchParksAndVisits = async () => {
    try {
      const [parksResponse, visitsResponse] = await Promise.all([
        fetch('/api/parks'),
        fetch('/api/visits')
      ]);

      if (!parksResponse.ok) throw new Error('Failed to fetch parks');

      const parksData: ParkFromDB[] = await parksResponse.json();

      const visitedParkCodes: Set<string> = new Set();
      const bucketListParkCodes: Set<string> = new Set();
      const visitDatesMap: Record<string, string> = {};
      const journalMap: Record<string, { title: string | null; notes: string | null; photos: string[] | null; visibility: string | null; endDate: string | null }> = {};
      const visitsPerPark: Record<string, VisitEntry[]> = {};

      if (visitsResponse.ok) {
        const visitsData: Array<{
          id: number;
          park_code: string;
          is_bucket_list: boolean;
          visited_date: string | null;
          end_date: string | null;
          title: string | null;
          notes: string | null;
          photos: string[] | null;
          visibility: string | null;
          park_name: string | null;
          rating: number | null;
          would_return: string | null;
          activities: string[] | null;
        }> = await visitsResponse.json();
        setTrips(visitsData);

        visitsData.forEach(visit => {
          if (visit.is_bucket_list) {
            bucketListParkCodes.add(visit.park_code);
          } else if (visit.visited_date) {
            visitedParkCodes.add(visit.park_code);
            if (!visitsPerPark[visit.park_code]) visitsPerPark[visit.park_code] = [];
            visitsPerPark[visit.park_code].push({
              id: visit.id,
              visited_date: visit.visited_date,
              end_date: visit.end_date,
              title: visit.title,
              notes: visit.notes,
            });
          }
        });

        // For each park, sort visits newest-first and derive latest date/journal
        for (const [parkCode, parkVisits] of Object.entries(visitsPerPark)) {
          parkVisits.sort((a, b) => new Date(b.visited_date).getTime() - new Date(a.visited_date).getTime());
          const latest = parkVisits[0];
          visitDatesMap[parkCode] = latest.visited_date;
          const latestFull = visitsData.find(v => v.park_code === parkCode && v.id === latest.id);
          if (latestFull) {
            journalMap[parkCode] = {
              title: latestFull.title,
              notes: latestFull.notes,
              photos: latestFull.photos,
              visibility: latestFull.visibility,
              endDate: latestFull.end_date,
            };
          }
        }
      }

      const transformedParks: ParkForMap[] = parksData
        .filter(park => park.latitude && park.longitude)
        .map(park => {
          let status: 'visited' | 'notVisited' | 'bucketList' = 'notVisited';
          if (visitedParkCodes.has(park.park_code)) status = 'visited';
          else if (bucketListParkCodes.has(park.park_code)) status = 'bucketList';
          const journal = journalMap[park.park_code];
          return {
            park_code: park.park_code,
            name: park.name,
            states: park.states,
            position: [parseFloat(park.latitude!), parseFloat(park.longitude!)] as [number, number],
            status,
            description: park.description || undefined,
            visitedDate: visitDatesMap[park.park_code] || null,
            visitedEndDate: journal?.endDate ?? null,
            visits: visitsPerPark[park.park_code] ?? [],
            title: journal?.title ?? null,
            notes: journal?.notes ?? null,
            photos: journal?.photos ?? null,
            visibility: journal?.visibility ?? null,
            image_url: park.image_url,
            is_national_park: park.is_national_park,
            designation: park.designation,
          };
        });

      setParks(transformedParks);
    } catch (error) {
      console.error('Error fetching parks:', error);
    }
  };

  useEffect(() => {
    void (async () => { await fetchParksAndVisits(); })();
  }, []);

  useEffect(() => {
    fetch('/api/parks/nps-all')
      .then((r) => r.json())
      .then((data: Record<string, NpsSummary>) => setNpsCache(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopImmediatePropagation(); // prevent the shell's ⌘K palette (SearchPalette) from also opening
        setSpotOpen((s) => !s);
      } else if (e.key === 'Escape') {
        setSpotOpen(false);
        // Panel closes itself via its own Escape handler (lightbox-aware)
      }
    };
    // Capture phase so this fires before DesktopShell's bubble-phase handler
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // After parks load: fly to the URL-specified park once (not triggered by clicking dots)
  useEffect(() => {
    if (initialFlyDoneRef.current || parks.length === 0 || !initialParkCodeRef.current) return;
    const park = parks.find((p) => p.park_code === initialParkCodeRef.current);
    if (park) {
      setFlyToTarget({ coords: [...park.position] as [number, number], rightPadding: PANEL_SPACE, whole: true });
      initialFlyDoneRef.current = true;
    }
  }, [parks]);

  const selectPark = (code: string) => {
    setSelectedParkCode(code);
    window.history.replaceState(null, "", `/map?park=${code}`);
  };

  const deselectPark = () => {
    setSelectedParkCode(null);
    window.history.replaceState(null, "", "/map");
  };

  const handleMarkVisited = (parkCode: string) => {
    setLogVisitDraft({ parkCode });
    setLogVisitEditMode(false);
    setLogVisitOpen(true);
  };

  const handleAddToBucketList = async (parkCode: string) => {
    try {
      const response = await fetch('/api/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ park_code: parkCode, is_bucket_list: true }),
      });
      if (!response.ok) throw new Error('Failed to add park to bucket list');
      setParks(prev => prev.map(p =>
        p.park_code === parkCode ? { ...p, status: 'bucketList' as const, visitedDate: null } : p
      ));
    } catch (error) {
      console.error('Error adding park to bucket list:', error);
    }
  };

  const handleRemoveFromBucketList = async (parkCode: string) => {
    try {
      const response = await fetch(`/api/visits?park_code=${parkCode}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to remove park from bucket list');
      setParks(prev => prev.map(p =>
        p.park_code === parkCode ? { ...p, status: 'notVisited' as const, visitedDate: null } : p
      ));
    } catch (error) {
      console.error('Error removing park from bucket list:', error);
    }
  };

  // The dialog finds the park's visit and loads all of it.
  const handleEditVisit = (park: ParkForMap) => {
    setLogVisitDraft({ parkCode: park.park_code });
    setLogVisitEditMode(true);
    setLogVisitOpen(true);
  };

  // Map pins + status-filter counts respect the park-type filter; search
  // (Find a park, below) deliberately doesn't — you can still find and log
  // a visit to any park regardless of what the map is currently showing.
  const visibleParks = parks.filter(p => PARK_TYPES.some(t => enabledParkTypes.has(t.key) && t.match(p)));
  const parkTypeCounts: Record<string, number> = Object.fromEntries(
    PARK_TYPES.map(t => [t.key, parks.filter(t.match).length])
  );

  const bucketListCount = visibleParks.filter(p => p.status === 'bucketList').length;

  // The status choices for the top-left bar and Map options' Show. To go is
  // every park not yet visited, bucket list included, as the filter shows it
  // (so the counts add up: 16 visited + 49 to go = 65).
  const statusChoices: StatusChoice[] = [
    { key: "all", label: "All", count: visibleParks.length, dot: "var(--ink)" },
    { key: "visited", label: "Visited", count: visibleParks.filter(p => p.status === "visited").length, dot: "var(--visited)" },
    { key: "bucketList", label: "Bucket list", count: bucketListCount, dot: "var(--bucket)" },
    { key: "notVisited", label: "To go", count: visibleParks.filter(p => p.status !== "visited").length, dot: "#A8A29A" },
  ];
  const chooseStatus = (k: string) => { setFilterStatus(k as FilterStatus); deselectPark(); };

  const filteredParks = filterStatus === 'all'
    ? visibleParks
    : filterStatus === 'notVisited'
      ? visibleParks.filter(p => p.status === 'notVisited' || p.status === 'bucketList')
      : visibleParks.filter(p => p.status === filterStatus);

  // ── Render ─────────────────────────────────────────────────────────────────

  if (isSignedIn) {
    return (
      <DesktopShell fullbleed onOpenSpotlight={() => setSpotOpen(true)}>
        {/* Full-bleed map area with absolute floating panels */}
        <div className="relative h-full w-full" style={{ background: "#E8E2D0" }}>

          <USAMap
            className="h-full w-full"
            parks={filteredParks}
            selectedParkCode={selectedParkCode}
            onSelectPark={selectPark}
            onDeselect={deselectPark}
            flyToTarget={flyToTarget}
            panelSpace={PANEL_SPACE}
            labelsEnabled={labelsEnabled}
            labelFontSize={labelFontSize}
            showLocate
            bottomLeft={<MapLegend />}
            rightInset={selectedPark && !isMobile ? PANEL_SPACE + 12 : 16}
            extraControls={
              <MapOptionsPopover
                statuses={statusChoices}
                status={filterStatus}
                onStatus={chooseStatus}
                labelsEnabled={labelsEnabled}
                onLabelsEnabled={setLabelsEnabled}
                labelSize={labelFontSize}
                onLabelSize={setLabelFontSize}
              />
            }
          />

          {/* Top left: the status filter, which designations are on the map,
              then Find a park (the ⌘K palette, flying to the park it picks).
              One row that wraps, so they never collide with each other or the
              park panel. */}
          <div style={{ position: "absolute", top: 16, left: 16, zIndex: 20, display: "flex", gap: 8, flexWrap: "wrap", maxWidth: selectedPark && !isMobile ? `calc(100% - ${PANEL_SPACE + 32}px)` : "calc(100% - 32px)" }}>
            <MapStatusBar statuses={statusChoices} status={filterStatus} onStatus={chooseStatus} />
            <MapShowingMenu
              enabled={enabledParkTypes}
              counts={parkTypeCounts}
              onToggle={(key) => {
                setEnabledParkTypes((prev) => {
                  const next = new Set(prev);
                  // At least one type always stays on, as in the app.
                  if (next.has(key)) { if (next.size > 1) next.delete(key); } else next.add(key);
                  return next;
                });
                deselectPark();
              }}
              onToggleAll={() => {
                setEnabledParkTypes((prev) => (prev.size === PARK_TYPES.length ? new Set(DEFAULT_PARK_TYPES) : new Set(PARK_TYPES.map(t => t.key))));
                deselectPark();
              }}
            />
            <FindAParkButton onClick={() => setSpotOpen(true)} />
          </div>
          <SearchPalette
            open={spotOpen}
            onOpenChange={setSpotOpen}
            onPickPark={(code) => {
              const park = parks.find((p) => p.park_code === code);
              if (park) setFlyToTarget({ coords: [...park.position] as [number, number], rightPadding: PANEL_SPACE });
              selectPark(code);
            }}
          />

          {/* Right floating panel — park detail peek */}
          {selectedPark && (
            <MapRightPanel
              key={selectedPark.park_code}
              park={selectedPark}
              trips={trips}
              prefetchedNps={npsCache[selectedPark.park_code]}
              onClose={deselectPark}
              onMarkVisited={() => handleMarkVisited(selectedPark.park_code)}
              onAddToBucketList={() => handleAddToBucketList(selectedPark.park_code)}
              onRemoveFromBucketList={() => handleRemoveFromBucketList(selectedPark.park_code)}
              onEditVisit={() => handleEditVisit(selectedPark)}
            />
          )}
        </div>

        <LogVisitModal
          open={logVisitOpen}
          onClose={() => { setLogVisitOpen(false); setLogVisitDraft(undefined); setLogVisitEditMode(false); }}
          onPosted={fetchParksAndVisits}
          initialDraft={logVisitDraft}
          editMode={logVisitEditMode}
        />
      </DesktopShell>
    );
  }
}

export default function Home() {
  const { isSignedIn, isLoaded } = useUser();
  if (!isLoaded) return null;
  if (!isSignedIn) return <PublicMapView />;
  return <SignedInMap />;
}
