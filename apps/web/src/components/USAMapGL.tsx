"use client";

import { useEffect, useRef } from "react";
import { shortParkName } from "@parkquest/types";
import { Home, LocateFixed, Minus, Plus } from "lucide-react";
import { MAP_BUTTON } from "@/components/desktop/MapControls";
import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// v6 is ESM-only; bundlers can't locate the worker from import.meta.url on their own.
maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export interface MapPark {
  park_code: string;
  name: string;
  position: [number, number]; // [lat, lng]
  status: "visited" | "notVisited" | "bucketList";
  // Unset (e.g. the profile page's small visited-parks map) renders as if
  // true — full-size/primary — rather than forcing every caller to plumb
  // this through just to avoid the historical-park demotion styling.
  is_national_park?: boolean;
}

interface Props {
  parks?: MapPark[];
  selectedParkCode?: string | null;
  onSelectPark?: (parkCode: string) => void;
  onDeselect?: () => void;
  className?: string;
  initialBounds?: [[number, number], [number, number]];
  showControls?: boolean;
  // Floor for zooming out. The 2.5 default suits a full-size map; a card-sized
  // one needs to go lower before initialBounds can fit the lower 48.
  minZoom?: number;
  flyToTarget?: { coords: [number, number]; rightPadding?: number } | null;
  labelsEnabled?: boolean;
  labelFontSize?: number;
  /** Shown at the top of the right-hand stack, above zoom (the map's options button). */
  extraControls?: React.ReactNode;
  /** A locate button alone at the bottom left, with this beside it (the legend). */
  showLocate?: boolean;
  bottomLeft?: React.ReactNode;
  /** Gap on the right for the controls (wider while the park panel is open). */
  rightInset?: number;
}

const VISITED_COLOR = "#2F7A4A";
const BUCKET_COLOR  = "#D89A3A";
const UNVISIT_COLOR = "#A8A29A";
const OCEAN_BG      = "#CECDBC";
const WAVE_COLOR    = "#9E9880";
const LAND_FILL     = "#FFFBF1";
const BORDER_COLOR  = "#C4BB9E";
const INK_COLOR     = "#3D3726";

// Same zoom the old GL text-symbol layer used to gate labels at.
const LABEL_ZOOM_GATE = 7;

// The National Park star, as on the app's map (DotStar in app/(tabs)/map.tsx):
// a cream five-point star in the middle of each National Park's dot, its
// outer points at 0.56 of the dot's radius and nudged down a little so it
// looks centered. Drawn once onto a canvas at 4x and scaled per dot size.
const STAR_IMAGE = "pq-np-star";
const STAR_RATIO = 4;
const STAR_R = 8; // outer radius in CSS px at icon-size 1
const starSize = (dotR: number) => (dotR * 0.56) / STAR_R;

function starImage(): ImageData | null {
  const size = (STAR_R * 2 + 4) * STAR_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const R = STAR_R * STAR_RATIO;
  const r = R * 0.45;
  const cx = size / 2;
  const cy = size / 2 + R * 0.06;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r : R;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + rad * Math.cos(a);
    const y = cy + rad * Math.sin(a);
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = LAND_FILL;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}


function waveBg() {
  const color = WAVE_COLOR;
  const opacity = 0.45;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='420' viewBox='0 0 420 420'><g fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1'><path d='M-20 60 Q 60 30 130 60 T 280 60 T 440 60'/><path d='M-20 110 Q 60 80 130 110 T 280 110 T 440 110'/><path d='M-20 160 Q 60 130 130 160 T 280 160 T 440 160'/><path d='M-20 210 Q 60 180 130 210 T 280 210 T 440 210'/><path d='M-20 260 Q 60 230 130 260 T 280 260 T 440 260'/><path d='M-20 310 Q 60 280 130 310 T 280 310 T 440 310'/><path d='M-20 360 Q 60 330 130 360 T 280 360 T 440 360'/><path d='M-20 410 Q 60 380 130 410 T 280 410 T 440 410'/></g></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

function parksGeoJSON(parks: MapPark[], selectedCode?: string | null): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: parks.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.position[1], p.position[0]] },
      properties: {
        park_code: p.park_code,
        name: p.name,
        status: p.status,
        selected: p.park_code === selectedCode,
        is_national_park: p.is_national_park,
      },
    })),
  };
}

// Draw order for park dots, halos and stars: higher draws on top. National
// Parks sit over every other designation, and the selected park over all.
// Unset is_national_park counts as a National Park, like the paint below.
const PARK_SORT_KEY: ExpressionSpecification = [
  "case",
  ["==", ["get", "selected"], true], 2,
  ["==", ["get", "is_national_park"], false], 0,
  1,
];

function buildStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      ofm: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
      },
      parks: {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      },
    },
    layers: [
      // Ocean background
      { id: "bg", type: "background", paint: { "background-color": LAND_FILL } },

      // Water covers the ocean/lakes/rivers
      {
        id: "water",
        type: "fill",
        source: "ofm",
        "source-layer": "water",
        paint: { "fill-color": OCEAN_BG },
      },

      // Country borders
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

      // State/province borders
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

      // Major roads (motorways, trunks) at zoom 7+
      {
        id: "road-major",
        type: "line",
        source: "ofm",
        "source-layer": "transportation",
        minzoom: 7,
        filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
        paint: {
          "line-color": "#D4CBB5",
          "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.7, 14, 3.5],
        },
      },

      // Secondary roads at zoom 9+
      {
        id: "road-secondary",
        type: "line",
        source: "ofm",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", ["get", "class"], ["literal", ["secondary", "tertiary"]]],
        paint: {
          "line-color": "#DDD6C2",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.4, 14, 1.8],
        },
      },

      // Local roads at zoom 11+
      {
        id: "road-local",
        type: "line",
        source: "ofm",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["in", ["get", "class"], ["literal", ["minor", "service", "track", "path"]]],
        paint: {
          "line-color": "#E5DFD0",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.3, 14, 1.2],
        },
      },

      // City/town labels at zoom 5+
      {
        id: "place-city",
        type: "symbol",
        source: "ofm",
        "source-layer": "place",
        minzoom: 5,
        filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
        layout: {
          "text-field": ["get", "name"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 9, 10, 13],
          "text-font": ["Noto Sans Regular"],
          "text-max-width": 8,
        },
        paint: {
          "text-color": "#5A5240",
          "text-halo-color": LAND_FILL,
          "text-halo-width": 1.5,
        },
      },

      // Park marker halos — smaller/fainter for non-National-Park pins, so
      // the curated National Parks stay visually primary when both types are on screen.
      {
        id: "parks-halo",
        type: "circle",
        source: "parks",
        layout: { "circle-sort-key": PARK_SORT_KEY },
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "selected"], true], 17,
            ["==", ["get", "is_national_park"], false], 7,
            ["==", ["get", "status"], "visited"], 13,
            10,
          ],
          "circle-color": [
            "case",
            ["==", ["get", "status"], "visited"], VISITED_COLOR,
            ["==", ["get", "status"], "bucketList"], BUCKET_COLOR,
            UNVISIT_COLOR,
          ],
          "circle-opacity": [
            "case",
            ["==", ["get", "selected"], true], 0.24,
            ["==", ["get", "is_national_park"], false], 0.08,
            0.15,
          ],
        },
      },

      // Park marker dots
      {
        id: "parks-dot",
        type: "circle",
        source: "parks",
        layout: { "circle-sort-key": PARK_SORT_KEY },
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "selected"], true], 10,
            ["==", ["get", "is_national_park"], false], 4.5,
            ["==", ["get", "status"], "visited"], 7.5,
            6,
          ],
          "circle-color": [
            "case",
            ["==", ["get", "status"], "visited"], VISITED_COLOR,
            ["==", ["get", "status"], "bucketList"], BUCKET_COLOR,
            UNVISIT_COLOR,
          ],
          "circle-opacity": ["case", ["==", ["get", "is_national_park"], false], 0.72, 1],
          "circle-stroke-width": [
            "case",
            ["==", ["get", "selected"], true], 2,
            ["==", ["get", "is_national_park"], false], 1,
            1.5,
          ],
          "circle-stroke-color": LAND_FILL,
        },
      },

      // The star on National Park dots, sized with the dot (radius 10
      // selected, 7.5 visited, 6 otherwise). Only parks that say they're
      // National Parks: the profile's small map leaves the flag unset.
      {
        id: "parks-star",
        type: "symbol",
        source: "parks",
        filter: ["==", ["get", "is_national_park"], true],
        layout: {
          "symbol-sort-key": PARK_SORT_KEY,
          "icon-image": STAR_IMAGE,
          "icon-size": [
            "case",
            ["==", ["get", "selected"], true], starSize(10),
            ["==", ["get", "status"], "visited"], starSize(7.5),
            starSize(6),
          ],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      },

    ],
  };
}

// Floating name-pill DOM marker — mirrors the mobile map's ParkLabelMarker
// pill styling (rounded cream pill, bold 11.5pt text, hairline border),
// positioned to the right of the park's dot.
function buildLabelPillEl(
  park: MapPark,
  onSelectRef: { current?: ((parkCode: string) => void) | undefined },
  fontSize: number,
): HTMLDivElement {
  const el = document.createElement("div");
  el.textContent = shortParkName(park.name);
  // Historical park labels stay smaller/lighter — same hierarchy as their
  // dots, so National Parks keep reading as the map's primary content.
  // Unset (is_national_park === undefined) defaults to primary, same as
  // the GL paint expressions do for callers that don't set it.
  const isPrimary = park.is_national_park !== false;
  Object.assign(el.style, {
    display: "none", // gated by zoom + labelsEnabled — set by updateLabelVisibility
    padding: isPrimary ? "3px 7px" : "2px 5px",
    borderRadius: "6px",
    border: `0.5px solid ${BORDER_COLOR}`,
    background: isPrimary ? "rgba(255,251,241,0.9)" : "rgba(255,251,241,0.7)",
    fontSize: `${isPrimary ? fontSize : fontSize - 1.5}px`,
    fontWeight: isPrimary ? "700" : "600",
    color: isPrimary ? INK_COLOR : `${INK_COLOR}99`,
    whiteSpace: "nowrap",
    cursor: "pointer",
    userSelect: "none",
    lineHeight: "1.3",
  });
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onSelectRef.current?.(park.park_code);
  });
  return el;
}

export default function USAMapGL({
  parks = [],
  selectedParkCode,
  onSelectPark,
  onDeselect,
  className = "h-full w-full",
  initialBounds,
  showControls = true,
  minZoom = 2.5,
  flyToTarget,
  labelsEnabled = true,
  labelFontSize = 11.5,
  extraControls,
  showLocate = false,
  bottomLeft,
  rightInset = 16,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<maplibregl.Map | null>(null);
  const loadedRef    = useRef(false);
  const labelMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const youMarkerRef = useRef<maplibregl.Marker | null>(null);
  // Who outranks whom when labels collide: the selected park, then the National Parks.
  const parksRef = useRef(parks);
  parksRef.current = parks;
  const selectedRef = useRef(selectedParkCode);
  selectedRef.current = selectedParkCode;

  // Keep callbacks/props stable for closures registered once at map init
  const onSelectRef  = useRef(onSelectPark);
  const onDeselectRef = useRef(onDeselect);
  const labelsEnabledRef = useRef(labelsEnabled);
  const labelFontSizeRef = useRef(labelFontSize);
  useEffect(() => { onSelectRef.current = onSelectPark; }, [onSelectPark]);
  useEffect(() => { onDeselectRef.current = onDeselect; }, [onDeselect]);
  useEffect(() => { labelFontSizeRef.current = labelFontSize; }, [labelFontSize]);

  // Show name pills only once zoomed in enough to have room for them (matches
  // the old GL text layer's minzoom gate) and only if labels are toggled on.
  // Collision detection (design doc: labels never overlap): labels are laid
  // down in priority order, the selected park first, then National Parks, and
  // any that would overlap one already shown are hidden. Run when the map
  // settles, not on every frame of a zoom.
  const updateLabelVisibility = (collide = true) => {
    const map = mapRef.current;
    if (!map) return;
    const visible = labelsEnabledRef.current && map.getZoom() >= LABEL_ZOOM_GATE;
    const markers = [...labelMarkersRef.current.entries()];
    if (!visible) {
      for (const [, m] of markers) m.getElement().style.display = "none";
      return;
    }
    if (!collide) return;
    const byCode = new Map(parksRef.current.map(p => [p.park_code, p]));
    const rank = (code: string) =>
      (code === selectedRef.current ? 2 : 0) + (byCode.get(code)?.is_national_park !== false ? 1 : 0);
    for (const [, m] of markers) m.getElement().style.display = "";
    const boxes = markers
      .map(([code, m]) => ({ code, el: m.getElement(), r: m.getElement().getBoundingClientRect() }))
      .sort((a, b) => rank(b.code) - rank(a.code));
    const placed: DOMRect[] = [];
    for (const b of boxes) {
      const hit = placed.some(p => b.r.left < p.right + 2 && b.r.right > p.left - 2 && b.r.top < p.bottom + 1 && b.r.bottom > p.top - 1);
      if (hit) b.el.style.display = "none";
      else placed.push(b.r);
    }
  };

  // Locate: fly to where you are and mark it.
  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const map = mapRef.current;
      if (!map) return;
      const lngLat: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      if (!youMarkerRef.current) {
        const el = document.createElement("div");
        Object.assign(el.style, {
          width: "16px", height: "16px", borderRadius: "50%", background: "#2F80ED",
          border: "3px solid #fff", boxShadow: "0 0 0 6px rgba(47,128,237,0.22)",
        });
        youMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
      } else {
        youMarkerRef.current.setLngLat(lngLat);
      }
      map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 7), duration: 900, essential: true });
    }, () => {}, { maximumAge: 300000, timeout: 10000 });
  };

  // Add/remove a pill marker per park, keyed by park_code.
  const syncLabelMarkers = () => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const p of parks) {
      seen.add(p.park_code);
      if (!labelMarkersRef.current.has(p.park_code)) {
        const el = buildLabelPillEl(p, onSelectRef, labelFontSizeRef.current);
        const marker = new maplibregl.Marker({ element: el, anchor: "left", offset: [12, 0] })
          .setLngLat([p.position[1], p.position[0]])
          .addTo(map);
        labelMarkersRef.current.set(p.park_code, marker);
      }
    }
    for (const [code, marker] of labelMarkersRef.current) {
      if (!seen.has(code)) {
        marker.remove();
        labelMarkersRef.current.delete(code);
      }
    }
    updateLabelVisibility();
  };

  // Toggle visibility immediately when "Show labels" flips.
  useEffect(() => {
    labelsEnabledRef.current = labelsEnabled;
    updateLabelVisibility();
  }, [labelsEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-apply font size to existing pills when the slider moves.
  useEffect(() => {
    for (const marker of labelMarkersRef.current.values()) {
      marker.getElement().style.fontSize = `${labelFontSize}px`;
    }
    updateLabelVisibility();
  }, [labelFontSize]); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Without WebGL2 maplibre throws; leave the map blank rather than take
    // the page down with it.
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(),
        ...(initialBounds
          ? { bounds: initialBounds, fitBoundsOptions: { padding: 10 } }
          : { center: [-98.5, 39.0] as [number, number], zoom: 3.6 }),
        minZoom,
        maxZoom: 14,
        attributionControl: false,
      });
    } catch {
      return;
    }

    // The star image is made in the browser, so add it when the star layer
    // first asks for it.
    map.on("styleimagemissing", (e) => {
      if (e.id !== STAR_IMAGE || map.hasImage(STAR_IMAGE)) return;
      const img = starImage();
      if (img) map.addImage(STAR_IMAGE, img, { pixelRatio: STAR_RATIO });
    });

    map.on("load", () => {
      loadedRef.current = true;
      // Push current parks data into the source
      const src = map.getSource("parks") as GeoJSONSource;
      src?.setData(parksGeoJSON(parks, selectedParkCode));

      // Click on a park marker → select
      map.on("click", "parks-dot", (e) => {
        const code = e.features?.[0]?.properties?.park_code as string | undefined;
        if (code) onSelectRef.current?.(code);
      });

      // Click on background → deselect (only if no park feature hit)
      map.on("click", (e) => {
        const hit = map.queryRenderedFeatures(e.point, { layers: ["parks-dot", "parks-halo"] });
        if (hit.length === 0) onDeselectRef.current?.();
      });

      map.on("mouseenter", "parks-dot", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "parks-dot", () => { map.getCanvas().style.cursor = ""; });

      syncLabelMarkers();
      map.on("zoom", () => updateLabelVisibility(false));
      map.on("moveend", () => updateLabelVisibility());
    });

    mapRef.current = map;
    return () => {
      for (const marker of labelMarkersRef.current.values()) marker.remove();
      labelMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update parks GeoJSON (and their label pills) whenever data or selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const update = () => {
      const src = map.getSource("parks") as GeoJSONSource;
      src?.setData(parksGeoJSON(parks, selectedParkCode));
      syncLabelMarkers();
    };
    if (loadedRef.current) {
      update();
    } else {
      map.once("load", update);
    }
  }, [parks, selectedParkCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fly to a park when flyToTarget changes (e.g. selected from search)
  useEffect(() => {
    if (!flyToTarget) return;
    const map = mapRef.current;
    if (!map) return;
    const { coords: [lat, lng], rightPadding = 0 } = flyToTarget;
    const doFly = () =>
      map.flyTo({
        center: [lng, lat],
        zoom: Math.max(map.getZoom(), 7),
        padding: { top: 0, bottom: 0, left: 0, right: rightPadding },
        duration: 900,
        essential: true,
      });
    if (loadedRef.current) doFly();
    else map.once("load", doFly);
  }, [flyToTarget]);

  return (
    <div
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        background: OCEAN_BG,
        backgroundImage: waveBg(),
      }}
    >
      {/* MapLibre canvas */}
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />

      {/* The right-hand stack (v2.1 redesign): the page's own controls (Map
          options) on top, then zoom in, zoom out and home. */}
      {showControls && (
        <div style={{ position: "absolute", right: rightInset, bottom: 16, display: "flex", flexDirection: "column", gap: 8, zIndex: 10, transition: "right 220ms cubic-bezier(.2,.7,.3,1)" }}>
          {extraControls}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button onClick={() => mapRef.current?.zoomIn()} style={MAP_BUTTON} aria-label="Zoom in"><Plus size={18} strokeWidth={2.2} /></button>
            <button onClick={() => mapRef.current?.zoomOut()} style={MAP_BUTTON} aria-label="Zoom out"><Minus size={18} strokeWidth={2.2} /></button>
            <button onClick={() => mapRef.current?.flyTo({ center: [-98.5, 39.0], zoom: 3.6 })} style={MAP_BUTTON} aria-label="Show the whole country"><Home size={17} strokeWidth={2} /></button>
          </div>
        </div>
      )}

      {/* Locate, alone at the bottom left, with the legend beside it. */}
      {showLocate && (
        <div style={{ position: "absolute", left: 16, bottom: 16, display: "flex", gap: 8, alignItems: "center", zIndex: 10 }}>
          <button onClick={locate} style={MAP_BUTTON} aria-label="Show where I am"><LocateFixed size={18} strokeWidth={2} /></button>
          {bottomLeft}
        </div>
      )}

      {/* Hide default MapLibre attribution */}
      <style>{`.maplibregl-ctrl-attrib { display: none !important; } .maplibregl-ctrl-logo { display: none !important; }`}</style>
    </div>
  );
}
