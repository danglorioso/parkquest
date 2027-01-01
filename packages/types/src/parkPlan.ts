// Planning a trip to a park, from NPS: things to do, and the places on the
// park page's map. App and web.

export interface ThingToDo {
  id: string;
  title: string;
  /** Its page on nps.gov. */
  url: string;
  image: string;
  /** "Hiking · 2–4 hours", or whichever of the two NPS gives. */
  line: string;
  hike: boolean;
  /** "Summer and fall" when it isn't in season now. Null when it is, or NPS doesn't say. */
  season: string | null;
}

/** A card-sized copy of the photo. nps.gov resizes its own uploads; the originals run to several MB. */
export const thingPhoto = (url: string) => (/^https:\/\/www\.nps\.gov\/common\/uploads\/[^?]+$/i.test(url) ? `${url}?width=640` : url);

export type ParkPlaceKind = 'visitorCenter' | 'campground';

export interface ParkPlace {
  id: string;
  kind: ParkPlaceKind;
  name: string;
  latitude: number;
  longitude: number;
  /** Its page on nps.gov, with hours and fees. */
  url: string | null;
  /** Campgrounds: how many sites. */
  sites: number | null;
}

export interface ParkPlan {
  thingsToDo: ThingToDo[];
  places: ParkPlace[];
  /** The America the Beautiful pass covers the entrance fee. */
  passAccepted: boolean;
}

export const PLACE_LABELS: Record<ParkPlaceKind, { one: string; many: string }> = {
  visitorCenter: { one: 'Visitor center', many: 'Visitor centers' },
  campground: { one: 'Campground', many: 'Campgrounds' },
};

export const PASS_LINE = 'America the Beautiful passes are accepted.';

/** "Campground · 184 sites" */
export function placeLine(place: ParkPlace): string {
  const label = PLACE_LABELS[place.kind].one;
  return place.sites ? `${label} · ${place.sites.toLocaleString('en-US')} ${place.sites === 1 ? 'site' : 'sites'}` : label;
}

/**
 * A park's outline, simplified for a small map: public/park-outlines/<code>.json
 * on the website, made by apps/web/scripts/build-park-outlines.mjs.
 */
export interface ParkOutline {
  /** West, south, east, north. */
  bbox: [number, number, number, number];
  /** Each a list of rings of [longitude, latitude]: the edge, then any holes. */
  polygons: [number, number][][][];
}

export const outlinePath = (parkCode: string) => `/park-outlines/${encodeURIComponent(parkCode)}.json`;

/** The smallest the map starts at, in degrees: a one-building site still shows the streets around it. */
const MIN_SPAN = 0.012;

/**
 * What the map shows at first: the whole park, plus visitor centers and
 * campgrounds just outside it. Far-off ones (an office in the next town, a
 * typo in NPS's coordinates) don't pull the map away from the park.
 */
export function outlineView(outline: ParkOutline, places: readonly ParkPlace[]): [number, number, number, number] {
  const [w, s, e, n] = outline.bbox;
  const near = Math.max(e - w, n - s, MIN_SPAN) * 0.4;
  let view: [number, number, number, number] = [w, s, e, n];
  for (const p of places) {
    if (p.longitude < w - near || p.longitude > e + near || p.latitude < s - near || p.latitude > n + near) continue;
    view = [Math.min(view[0], p.longitude), Math.min(view[1], p.latitude), Math.max(view[2], p.longitude), Math.max(view[3], p.latitude)];
  }
  const pad = (a: number, b: number): [number, number] => {
    const extra = Math.max((b - a) * 0.08, (MIN_SPAN - (b - a)) / 2);
    return [a - extra, b + extra];
  };
  const [x1, x2] = pad(view[0], view[2]);
  const [y1, y2] = pad(view[1], view[3]);
  return [x1, y1, x2, y2];
}

/** Whether a tap lands on the park. A hole (private land, a town) counts as the park it's inside. */
export function inOutline(outline: ParkOutline, longitude: number, latitude: number): boolean {
  const [w, s, e, n] = outline.bbox;
  if (longitude < w || longitude > e || latitude < s || latitude > n) return false;
  return outline.polygons.some(([edge]) => {
    let inside = false;
    for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
      const [x1, y1] = edge[i];
      const [x2, y2] = edge[j];
      if (y1 > latitude !== y2 > latitude && longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1) inside = !inside;
    }
    return inside;
  });
}
