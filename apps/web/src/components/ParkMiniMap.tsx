"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Home, Info, Tent } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { outlinePath, outlineView, PLACE_LABELS, placeLine, type ParkOutline, type ParkPlace, type ParkPlaceKind } from "@parkquest/types";

// The Location map on a park's page (the app's: ParkLocationMap.tsx). It draws
// the park's outline with its visitor centers and campgrounds; clicking one
// shows its name under the map. A park with no outline gets the dot instead.

// v6 is ESM-only; bundlers can't locate the worker from import.meta.url on their own.
maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

interface MiniPark {
  park_code: string;
  latitude: string | null;
  longitude: string | null;
}

interface Props {
  parkCode: string;
  lat: number;
  lng: number;
  allParks: MiniPark[];
  /** Visitor centers and campgrounds. */
  places: ParkPlace[];
}

const HOME_ZOOM = 5.5;
const HOME_PADDING = 14;

const FOCAL_COLOR  = "#2F7A4A";
const OTHER_COLOR  = "#A8A29A";
const OCEAN_BG     = "#CECDBC";
const LAND_FILL    = "#FFFBF1";
const BORDER_COLOR = "#C4BB9E";
const WAVE_COLOR   = "#9E9880";
const PLACE_COLORS: Record<ParkPlaceKind, string> = { visitorCenter: "#1F5C7A", campground: "#9A5320" };
const PLACE_ICONS = { visitorCenter: Info, campground: Tent };

function waveBg() {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420' viewBox='0 0 420 420'><g fill='none' stroke='${WAVE_COLOR}' stroke-opacity='0.45' stroke-width='1'><path d='M-20 60 Q 60 30 130 60 T 280 60 T 440 60'/><path d='M-20 110 Q 60 80 130 110 T 280 110 T 440 110'/><path d='M-20 160 Q 60 130 130 160 T 280 160 T 440 160'/><path d='M-20 210 Q 60 180 130 210 T 280 210 T 440 210'/><path d='M-20 260 Q 60 230 130 260 T 280 260 T 440 260'/><path d='M-20 310 Q 60 280 130 310 T 280 310 T 440 310'/><path d='M-20 360 Q 60 330 130 360 T 280 360 T 440 360'/><path d='M-20 410 Q 60 380 130 410 T 280 410 T 440 410'/></g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

function buildStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      ofm: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
      parks: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      outline: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": LAND_FILL } },
      {
        id: "water",
        type: "fill",
        source: "ofm",
        "source-layer": "water",
        paint: { "fill-color": OCEAN_BG },
      },
      {
        id: "outline-fill",
        type: "fill",
        source: "outline",
        paint: { "fill-color": FOCAL_COLOR, "fill-opacity": 0.14 },
      },
      {
        id: "rivers",
        type: "line",
        source: "ofm",
        "source-layer": "waterway",
        minzoom: 8,
        paint: { "line-color": "#B9B89F", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 14, 2] },
      },
      {
        id: "small-roads",
        type: "line",
        source: "ofm",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["in", ["get", "class"], ["literal", ["minor", "service"]]],
        paint: { "line-color": "#DDD5BC", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 15, 3] },
      },
      {
        id: "roads",
        type: "line",
        source: "ofm",
        "source-layer": "transportation",
        minzoom: 7,
        filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]],
        paint: { "line-color": "#CFC5A5", "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.7, 11, 1.8, 15, 5] },
      },
      {
        id: "outline-edge",
        type: "line",
        source: "outline",
        layout: { "line-join": "round" },
        paint: { "line-color": FOCAL_COLOR, "line-width": 2 },
      },
      {
        id: "country-border",
        type: "line",
        source: "ofm",
        "source-layer": "boundary",
        filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
        paint: {
          "line-color": "#A09880",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.8, 8, 1.5],
        },
      },
      {
        id: "state-border",
        type: "line",
        source: "ofm",
        "source-layer": "boundary",
        filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
        paint: {
          "line-color": BORDER_COLOR,
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.7, 10, 1.2],
        },
      },
      {
        id: "place-city",
        type: "symbol",
        source: "ofm",
        "source-layer": "place",
        minzoom: 5,
        filter: ["in", ["get", "class"], ["literal", ["city", "town", "village"]]],
        layout: {
          "text-field": ["get", "name"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 9, 10, 12],
          "text-font": ["Noto Sans Regular"],
          "text-max-width": 8,
        },
        paint: {
          "text-color": "#5A5240",
          "text-halo-color": LAND_FILL,
          "text-halo-width": 1.5,
        },
      },
      // Other parks — small muted dots
      {
        id: "parks-other",
        type: "circle",
        source: "parks",
        filter: ["==", ["get", "focal"], false],
        paint: {
          "circle-radius": 4,
          "circle-color": OTHER_COLOR,
          "circle-opacity": 0.55,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#FFFBF1",
          "circle-stroke-opacity": 0.6,
        },
      },
      // Focal park — halo
      {
        id: "park-focal-halo",
        type: "circle",
        source: "parks",
        filter: ["==", ["get", "focal"], true],
        paint: {
          "circle-radius": 18,
          "circle-color": FOCAL_COLOR,
          "circle-opacity": 0.18,
        },
      },
      // Focal park — ring
      {
        id: "park-focal-ring",
        type: "circle",
        source: "parks",
        filter: ["==", ["get", "focal"], true],
        paint: {
          "circle-radius": 11,
          "circle-color": "#FFFBF1",
          "circle-opacity": 1,
          "circle-stroke-width": 2.5,
          "circle-stroke-color": FOCAL_COLOR,
        },
      },
      // Focal park — inner dot
      {
        id: "park-focal-dot",
        type: "circle",
        source: "parks",
        filter: ["==", ["get", "focal"], true],
        paint: {
          "circle-radius": 6,
          "circle-color": FOCAL_COLOR,
          "circle-opacity": 1,
        },
      },
    ],
  };
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export default function ParkMiniMap({ parkCode, lat, lng, allParks, places }: Props) {
  // null: not in yet. false: this park has none.
  const [outline, setOutline] = useState<ParkOutline | false | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = places.find((p) => p.id === pickedId) ?? null;
  const homeRef = useRef<{ bounds: [number, number, number, number] | null }>({ bounds: null });
  // Once someone moves the map, late data doesn't move it back.
  const movedRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [away, setAway] = useState(false);
  // The map sits in the middle of a page that scrolls, so the wheel scrolls
  // the page until the map is clicked or dragged, then zooms it until the
  // pointer leaves. A trackpad pinch (or ⌘/Ctrl and the wheel) always zooms.
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  heldRef.current = held;

  useEffect(() => {
    let cancelled = false;
    setOutline(null);
    setPickedId(null);
    fetch(outlinePath(parkCode))
      .then<ParkOutline | false>((r) => (r.ok ? r.json() : false))
      .then((o) => { if (!cancelled) setOutline(o); })
      .catch(() => { if (!cancelled) setOutline(false); });
    return () => { cancelled = true; };
  }, [parkCode]);

  const goHome = (m: maplibregl.Map, duration: number) => {
    const { bounds } = homeRef.current;
    if (bounds) m.fitBounds(bounds, { padding: HOME_PADDING, duration });
    else m.easeTo({ center: [lng, lat], zoom: HOME_ZOOM, duration });
  };
  const goHomeRef = useRef(goHome);
  goHomeRef.current = goHome;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!heldRef.current && !e.ctrlKey && !e.metaKey) e.stopPropagation();
    };
    el.addEventListener("wheel", onWheel, { capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true });
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    // Without WebGL2 (old devices, some locked-down browsers) maplibre throws,
    // which would take the whole park page down; leave the tile blank instead.
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(),
        center: [lng, lat],
        zoom: HOME_ZOOM,
        minZoom: 1,
        maxZoom: 15,
        dragRotate: false,
        touchPitch: false,
        // On a touch screen one finger scrolls the page and two move the map.
        cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
        attributionControl: false,
      });
    } catch {
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.getCanvas().setAttribute("aria-label", "Map of the park's location");

    movedRef.current = false;
    map.on("movestart", (e) => { if (e.originalEvent) movedRef.current = true; });
    // Off the starting view at all, by more than a hair, and the home button shows.
    map.on("move", () => {
      const b = homeRef.current.bounds;
      const home = b ? map.cameraForBounds(b, { padding: HOME_PADDING }) : null;
      const p = map.project(home?.center ?? [lng, lat]);
      const { clientWidth: w, clientHeight: h } = map.getContainer();
      setAway(Math.hypot(p.x - w / 2, p.y - h / 2) > 4 || Math.abs(map.getZoom() - (home?.zoom ?? HOME_ZOOM)) > 0.05);
    });
    map.on("resize", () => { if (!movedRef.current) goHomeRef.current(map, 0); });

    // Not "load", which waits for every map tile: the outline and places would
    // be missing until then on a slow connection.
    map.once("style.load", () => setMap(map));

    return () => {
      mapRef.current = null;
      setMap(null);
      setAway(false);
      map.remove();
    };
  }, [parkCode, lat, lng]);

  // The other parks' dots, and this park's when it has no outline.
  useEffect(() => {
    if (!map) return;
    const features: GeoJSON.Feature[] = allParks
      .filter((p) => p.park_code !== parkCode || outline === false)
      .filter((p) => p.latitude && p.longitude)
      .map((p) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [parseFloat(p.longitude!), parseFloat(p.latitude!)],
        },
        properties: { focal: p.park_code === parkCode },
      }));

    (map.getSource("parks") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features,
    });
  }, [map, parkCode, allParks, outline]);

  useEffect(() => {
    if (!map) return;
    (map.getSource("outline") as maplibregl.GeoJSONSource).setData(outline ? {
      type: "Feature",
      properties: {},
      geometry: { type: "MultiPolygon", coordinates: outline.polygons },
    } : EMPTY);
    homeRef.current.bounds = outline ? outlineView(outline, places) : null;
    if (outline && !movedRef.current) goHome(map, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, outline, places]);

  // Visitor centers and campgrounds: real buttons, so they work from the keyboard.
  const [pins, setPins] = useState<{ place: ParkPlace; el: HTMLDivElement }[]>([]);
  useEffect(() => {
    if (!map) return;
    const made = places.map((place) => {
      const el = document.createElement("div");
      // Visitor centers sit on top: parks have fewer of them.
      if (place.kind === "visitorCenter") el.style.zIndex = "1";
      const marker = new maplibregl.Marker({ element: el }).setLngLat([place.longitude, place.latitude]).addTo(map);
      return { place, el, marker };
    });
    setPins(made);
    return () => {
      setPins([]);
      made.forEach(({ marker }) => marker.remove());
    };
  }, [map, places]);
  const kinds = (["visitorCenter", "campground"] as const)
    .map((kind) => ({ kind, count: places.filter((p) => p.kind === kind).length }))
    .filter((k) => k.count > 0);

  return (
    <div>
    <div
      ref={wrapRef}
      className="pq-minimap"
      onPointerDown={(e) => { if (e.pointerType === "mouse") setHeld(true); }}
      onPointerLeave={() => setHeld(false)}
      style={{ position: "relative", width: "100%", height: 300, borderRadius: 12, overflow: "hidden", border: "0.5px solid var(--hairline)" }}
    >
      <style>{`
        .pq-minimap-hint { opacity: 0; transition: opacity 0.15s ease; }
        @media (hover: hover) and (pointer: fine) { .pq-minimap:hover .pq-minimap-hint { opacity: 1; } }
      `}</style>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      {!held && !away && (
        <div
          className="pq-minimap-hint"
          aria-hidden
          style={{ position: "absolute", top: 10, left: 10, padding: "4px 9px", borderRadius: 99, border: "0.5px solid rgba(90,82,64,0.25)", background: "rgba(255,251,241,0.95)", color: "#5A5240", fontSize: 11.5, fontWeight: 600, pointerEvents: "none" }}
        >
          Click to zoom with scroll
        </div>
      )}
      {away && (
        <button
          type="button"
          onClick={() => {
            movedRef.current = false;
            if (mapRef.current) goHome(mapRef.current, 600);
          }}
          aria-label="Back to the park"
          title="Back to the park"
          style={{ position: "absolute", top: 10, right: 10, width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "#FFFBF1", color: FOCAL_COLOR, border: "0.5px solid rgba(90,82,64,0.3)", boxShadow: "0 1px 4px rgba(0,0,0,0.15)", cursor: "pointer" }}
        >
          <Home size={17} strokeWidth={2} />
        </button>
      )}
      {/* Attribution */}
      <div
        style={{
          position: "absolute",
          bottom: 4,
          right: 6,
          fontSize: 9,
          color: "rgba(90,82,64,0.55)",
          fontFamily: "var(--font-mono)",
          pointerEvents: "none",
        }}
      >
        © OpenFreeMap · OpenStreetMap
      </div>
      {pins.map(({ place, el }) => {
        const Icon = PLACE_ICONS[place.kind];
        const on = place.id === pickedId;
        return createPortal(
          <button
            type="button"
            aria-label={`${place.name}, ${PLACE_LABELS[place.kind].one.toLowerCase()}`}
            aria-pressed={on}
            title={place.name}
            onClick={() => setPickedId(on ? null : place.id)}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, padding: 0, borderRadius: "50%", color: "#FFFBF1", background: PLACE_COLORS[place.kind], border: "1.5px solid #FFFBF1", boxShadow: on ? `0 0 0 3px ${PLACE_COLORS[place.kind]}` : "0 1px 3px rgba(0,0,0,0.3)", cursor: "pointer" }}
          >
            <Icon size={14} strokeWidth={2.4} aria-hidden />
          </button>,
          el,
          place.id,
        );
      })}
    </div>

    {/* What's picked, or what the markers mean. */}
    {picked ? (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "6px 16px", minHeight: 40, marginTop: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{picked.name}</div>
          <div style={{ fontSize: 12.5, color: "var(--ink-mute)" }}>{placeLine(picked)}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 13.5, fontWeight: 600 }}>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${picked.latitude},${picked.longitude}`} target="_blank" rel="noopener noreferrer" style={{ color: "var(--primary)" }}>Directions</a>
          {picked.url && <a href={picked.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--primary)" }}>Hours and details</a>}
        </div>
      </div>
    ) : kinds.length > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 16px", minHeight: 40, marginTop: 10, fontSize: 13, color: "var(--ink-soft)" }}>
        {kinds.map(({ kind, count }) => {
          const Icon = PLACE_ICONS[kind];
          return (
            <span key={kind} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span aria-hidden style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: "50%", color: "#FFFBF1", background: PLACE_COLORS[kind] }}><Icon size={11} strokeWidth={2.4} /></span>
              {count} {(count === 1 ? PLACE_LABELS[kind].one : PLACE_LABELS[kind].many).toLowerCase()}
            </span>
          );
        })}
      </div>
    )}
    </div>
  );
}
