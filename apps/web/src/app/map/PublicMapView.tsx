"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { PublicNav } from "@/components/public/PublicNav";
import { SignUpBanner } from "@/components/public/SignUpBanner";
import { openAuth } from "@/lib/authModal.client";
import { MapRightPanel, PANEL_SPACE } from "@/components/desktop/MapRightPanel";
import type { MapPark } from "@/components/USAMapGL";

const USAMap = dynamic(() => import("@/components/USAMapGL"), {
  ssr: false,
  loading: () => <div className="h-full w-full" style={{ background: "#CECDBC" }} />,
});

interface PublicPark {
  park_code: string;
  name: string;
  states: string;
  description: string | null;
  image_url: string | null;
  latitude: string | null;
  longitude: string | null;
  is_national_park: boolean;
}

// Signed-out map: every park, no visit state. Tapping a park opens the same
// side panel as the signed-in map (MapRightPanel in guest mode) so visitors can
// browse park to park; the panel links on to the full park page. Selection
// lives in ?park= like the signed-in map, so a shared link opens that park —
// and sign-in goes through /sign-in?redirect=, which lands back on it.
export function PublicMapView() {
  const router = useRouter();
  const [parks, setParks] = useState<PublicPark[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [flyToTarget, setFlyToTarget] = useState<{ coords: [number, number]; rightPadding: number; whole?: boolean } | null>(null);
  const initialCodeRef = useRef<string | null>(null);

  useEffect(() => {
    initialCodeRef.current = new URLSearchParams(window.location.search).get("park");
    fetch("/api/parks")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: PublicPark[]) => {
        const located = data.filter((p) => p.latitude && p.longitude);
        setParks(located);
        // Fly to a ?park= deep link once the parks are in (never on dot clicks)
        const initial = located.find((p) => p.park_code === initialCodeRef.current);
        if (initial) {
          setSelectedCode(initial.park_code);
          setFlyToTarget({ coords: [parseFloat(initial.latitude!), parseFloat(initial.longitude!)], rightPadding: PANEL_SPACE, whole: true });
        }
      })
      .catch(() => {});
  }, []);

  const mapParks: MapPark[] = useMemo(() => parks.map((p) => ({
    park_code: p.park_code,
    name: p.name,
    position: [parseFloat(p.latitude!), parseFloat(p.longitude!)] as [number, number],
    status: "notVisited" as const,
    is_national_park: p.is_national_park,
  })), [parks]);

  const select = (code: string) => {
    setSelectedCode(code);
    window.history.replaceState(null, "", `/map?park=${code}`);
  };
  const deselect = () => {
    setSelectedCode(null);
    window.history.replaceState(null, "", "/map");
  };

  const selected = parks.find((p) => p.park_code === selectedCode) ?? null;

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "var(--bg)" }}>
      <PublicNav active="map" redirectTo="/map" />

      <div style={{ position: "relative", flex: 1, minHeight: 0, background: "#CECDBC", overflow: "hidden" }}>
        <USAMap
          className="h-full w-full"
          parks={mapParks}
          selectedParkCode={selectedCode}
          onSelectPark={select}
          onDeselect={deselect}
          flyToTarget={flyToTarget}
          panelSpace={PANEL_SPACE}
        />
        {/* No personal status signed out: every pin is one color (v2.1 redesign, session 39). */}
        <button type="button" onClick={() => openAuth("signup")} style={{
          position: "absolute", left: 16, bottom: 16, zIndex: 5, display: "flex", alignItems: "center", gap: 8, height: 36, padding: "0 14px",
          borderRadius: 18, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 600, color: "var(--ink)",
          background: "color-mix(in srgb, var(--surface) 92%, transparent)", border: "0.5px solid var(--hairline)", boxShadow: "0 4px 14px rgba(0,0,0,0.1)",
        }}>
          <span style={{ width: 9, height: 9, borderRadius: 5, background: "var(--unvisited, #9A968C)" }} />
          All parks · <span style={{ color: "var(--primary)", fontWeight: 700 }}>Sign up to color in your visits</span>
        </button>
        {selected && (
          <MapRightPanel
            key={selected.park_code}
            park={{
              park_code: selected.park_code,
              name: selected.name,
              states: selected.states,
              status: "notVisited",
              description: selected.description ?? undefined,
              image_url: selected.image_url,
            }}
            onClose={deselect}
            guest={{ onSignIn: () => router.push(`/sign-in?redirect=${encodeURIComponent(`/map?park=${selected.park_code}`)}`) }}
          />
        )}
      </div>

      <SignUpBanner title="Log your visits on the map" sub="Track every national park you've been to and earn badges along the way." />
    </div>
  );
}
