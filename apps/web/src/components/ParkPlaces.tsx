"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Info, Tent } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import { outlinePath, PLACE_LABELS, type ParkOutline, type ParkPlace, type ParkPlaceKind } from "@parkquest/types";

// What the Location map on a park's page and the big map both draw: a park's
// outline, and its visitor centers and campgrounds (the app's: ParkPlaces.tsx).

export const PLACE_COLORS: Record<ParkPlaceKind, string> = { visitorCenter: "#1F5C7A", campground: "#9A5320" };
export const PLACE_ICONS = { visitorCenter: Info, campground: Tent };

const outlines = new Map<string, ParkOutline | false>();

/** A park's outline. null: not in yet. false: it has none. */
export function useParkOutline(parkCode: string | null | undefined): ParkOutline | false | null {
  const [state, setState] = useState<{ code: string; outline: ParkOutline | false } | null>(null);

  useEffect(() => {
    if (!parkCode || outlines.has(parkCode)) return;
    let cancelled = false;
    const done = (outline: ParkOutline | false) => { if (!cancelled) setState({ code: parkCode, outline }); };
    fetch(outlinePath(parkCode))
      .then<ParkOutline | false>((r) => (r.ok ? r.json() : false))
      .then((o) => {
        outlines.set(parkCode, o);
        done(o);
      })
      .catch(() => done(false));
    return () => { cancelled = true; };
  }, [parkCode]);

  if (!parkCode) return null;
  return outlines.get(parkCode) ?? (state?.code === parkCode ? state.outline : null);
}

/** Visitor centers and campgrounds on a map: real buttons, so they work from the keyboard. */
export function PlacePins({ map, places, pickedId, onPick }: {
  map: maplibregl.Map | null;
  places: ParkPlace[];
  pickedId: string | null;
  onPick: (id: string | null) => void;
}) {
  const [pins, setPins] = useState<{ place: ParkPlace; el: HTMLDivElement }[]>([]);
  useEffect(() => {
    if (!map) return;
    const made = places.map((place) => {
      const el = document.createElement("div");
      // Visitor centers sit on top: parks have fewer of them.
      el.style.zIndex = place.kind === "visitorCenter" ? "3" : "2";
      // The map would take a click on a pin as one on the land under it.
      el.addEventListener("click", (e) => e.stopPropagation());
      const marker = new maplibregl.Marker({ element: el }).setLngLat([place.longitude, place.latitude]).addTo(map);
      return { place, el, marker };
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPins(made);
    return () => {
      setPins([]);
      made.forEach(({ marker }) => marker.remove());
    };
  }, [map, places]);

  return pins.map(({ place, el }) => {
    const Icon = PLACE_ICONS[place.kind];
    const on = place.id === pickedId;
    return createPortal(
      <button
        type="button"
        aria-label={`${place.name}, ${PLACE_LABELS[place.kind].one.toLowerCase()}`}
        aria-pressed={on}
        title={place.name}
        onClick={() => onPick(on ? null : place.id)}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, padding: 0, borderRadius: "50%", color: "#FFFBF1", background: PLACE_COLORS[place.kind], border: "1.5px solid #FFFBF1", boxShadow: on ? `0 0 0 3px ${PLACE_COLORS[place.kind]}` : "0 1px 3px rgba(0,0,0,0.3)", cursor: "pointer" }}
      >
        <Icon size={14} strokeWidth={2.4} aria-hidden />
      </button>,
      el,
      place.id,
    );
  });
}
