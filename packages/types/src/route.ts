// A visit's GPX route, drawn as a slide in a post's photos: the route's
// shape on the park's color with its distance, time, and elevation gain under it, the
// same on the app and the web (Dan, Dec 18). No map under it, so nothing to
// load and no map view in every feed card.

export interface RouteLatLng { latitude: number; longitude: number }

// Google's encoded polyline format, which visits.route_polyline stores.
export function decodeRoutePolyline(encoded: string): RouteLatLng[] {
  const points: RouteLatLng[] = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    let shift = 0, result = 0, byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    shift = 0; result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

export interface RouteDrawing {
  /** SVG path data, in the box's own units. */
  d: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
}

// At most this many points go in the path: plenty for a phone-sized drawing,
// and a long GPX track can have thousands.
const MAX_POINTS = 400;

/** The route fitted inside a width × height box (less `pad` on every side),
 *  centered, north up, with longitude squeezed by latitude so the shape isn't
 *  stretched. Null when there's no route to draw. */
export function routeDrawing(
  encoded: string | null | undefined, width: number, height: number, pad: number,
): RouteDrawing | null {
  if (!encoded) return null;
  let pts: RouteLatLng[];
  try { pts = decodeRoutePolyline(encoded); } catch { return null; }
  pts = pts.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  if (pts.length < 2) return null;
  if (pts.length > MAX_POINTS) {
    const step = (pts.length - 1) / (MAX_POINTS - 1);
    pts = Array.from({ length: MAX_POINTS }, (_, i) => pts[Math.round(i * step)]);
  }

  const lats = pts.map(p => p.latitude);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xs = pts.map(p => p.longitude * k);
  const ys = pts.map(p => -p.latitude);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = maxX - minX, spanY = maxY - minY;
  if (spanX === 0 && spanY === 0) return null;

  const boxW = Math.max(1, width - pad * 2), boxH = Math.max(1, height - pad * 2);
  const scale = Math.min(spanX ? boxW / spanX : Infinity, spanY ? boxH / spanY : Infinity);
  const offX = pad + (boxW - spanX * scale) / 2;
  const offY = pad + (boxH - spanY * scale) / 2;
  const at = (i: number) => ({
    x: Math.round((offX + (xs[i] - minX) * scale) * 10) / 10,
    y: Math.round((offY + (ys[i] - minY) * scale) * 10) / 10,
  });

  const d = pts.map((_, i) => {
    const { x, y } = at(i);
    return `${i ? 'L' : 'M'}${x} ${y}`;
  }).join('');
  return { d, start: at(0), end: at(pts.length - 1) };
}

export function fmtRouteMiles(meters: number): string {
  return `${(meters / 1609.34).toFixed(meters >= 1609.34 * 10 ? 0 : 1)} mi`;
}

export function fmtRouteElevationFt(meters: number): string {
  return `${Math.round(meters * 3.28084).toLocaleString('en-US')} ft`;
}

export function fmtRouteDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** The stats under the route: distance, time, and elevation gain, each only if logged. */
export function routeStats(hike: {
  distanceMeters?: number | null; durationSeconds?: number | null; elevationGainMeters?: number | null;
}): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  if (hike.distanceMeters != null) out.push({ value: fmtRouteMiles(hike.distanceMeters), label: 'Distance' });
  if (hike.durationSeconds != null && hike.durationSeconds > 0) out.push({ value: fmtRouteDuration(hike.durationSeconds), label: 'Time' });
  if (hike.elevationGainMeters != null) out.push({ value: fmtRouteElevationFt(hike.elevationGainMeters), label: 'Elevation' });
  return out;
}
