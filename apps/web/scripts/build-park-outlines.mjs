// Collects each park's outline from NPS, simplifies it, and writes it to
// public/park-outlines/<park_code>.json for the location map on park pages.
// Outlines almost never change, so they ship as files instead of being fetched
// per visit.
//
// They come from NPS's public boundary service, which needs no key. Not from
// the NPS API's mapdata/parkboundaries: for a park with a preserve attached it
// has only one of the two (a tenth of Katmai), and it uses up the live site's
// 1,000 requests an hour. Only sites the service doesn't list come from there.
//
//   node --env-file=.env.local scripts/build-park-outlines.mjs          missing parks
//   node --env-file=.env.local scripts/build-park-outlines.mjs yose     just these, again
//   node --env-file=.env.local scripts/build-park-outlines.mjs --all    every park, again
//
// Reads park codes from the database. Writes nothing to it.

import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';

const OUT = new URL('../public/park-outlines/', import.meta.url);
const SERVICE = 'https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2/query';
const AT_ONCE = 4;
const MAX_POINTS = 700;
// Where our code isn't the service's.
const UNITS = { king: ['KICA'], crmo: ['CRMO', 'CRMP'] };

/** Douglas-Peucker on one ring: drops points closer than `tol` to the line they sit on. */
function simplify(ring, tol, k) {
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  // A ring starts and ends at the same point, so split it at the farthest one.
  let mid = 0, best = -1;
  ring.forEach(([x, y], i) => { const d = ((x - ring[0][0]) * k) ** 2 + (y - ring[0][1]) ** 2; if (d > best) { best = d; mid = i; } });
  keep[mid] = 1;
  const stack = [[0, mid], [mid, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = ring[a][0] * k, ay = ring[a][1], dx = ring[b][0] * k - ax, dy = ring[b][1] - ay, len = dx * dx + dy * dy;
    let far = -1, max = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const px = ring[i][0] * k - ax, py = ring[i][1] - ay;
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > max) { max = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}

const area = (ring, k) => Math.abs(ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + (x * v - u * y) * k; }, 0) / 2);

/** NPS's GeoJSON as a list of polygons (each a list of rings, holes after the first), small enough for a phone. */
export function outline(geojson) {
  const polygons = (geojson.features ?? []).flatMap(({ geometry: g }) =>
    g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []).filter(p => p[0]?.length >= 4);
  if (!polygons.length) return null;
  const pts = polygons.flatMap(p => p[0]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const [w, e, s, n] = [xs.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b)), ys.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.max(a, b))];
  if (e - w > 180) return null; // across the date line
  const k = Math.cos(((s + n) / 2) * Math.PI / 180);
  const size = Math.hypot((e - w) * k, n - s);
  const digits = size < 0.05 ? 6 : size < 1 ? 5 : 4;
  for (let tol = size / 1500; ; tol *= 1.5) {
    const out = polygons.map(p => p
      .filter((ring, i) => i === 0 || area(ring, k) > (size * tol) * 2)
      .map(ring => simplify(ring, tol, k).map(c => c.slice(0, 2).map(v => +v.toFixed(digits)))))
      // Specks too small to see go, except when they're all there is.
      .filter((p, _, all) => p[0].length >= 4 && (all.length === 1 || Math.max(...p[0].map(c => c[0])) - Math.min(...p[0].map(c => c[0])) > tol * 2))
      .map(p => p.filter(r => r.length >= 4));
    const count = out.flat().reduce((t, r) => t + r.length, 0);
    if (out.length && (count <= MAX_POINTS || tol > size / 60)) return { bbox: [w, s, e, n].map(v => +v.toFixed(digits)), polygons: out };
    if (!out.length) return null;
  }
}

/** A few small or shared sites are only in the NPS API. */
async function fromApi(code) {
  const res = await fetch(`https://developer.nps.gov/api/v1/mapdata/parkboundaries/${code}`, {
    headers: { 'X-Api-Key': process.env.NPS_API_KEY }, signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`NPS answered ${res.status}`);
  return res.json();
}

fs.mkdirSync(OUT, { recursive: true });
const asked = process.argv.slice(2);
const every = asked.includes('--all');
const codes = asked.length && !every ? asked
  : (await neon(process.env.DATABASE_URL)`select park_code from parks order by park_code`).map(r => r.park_code)
    .filter(c => every || !fs.existsSync(new URL(`${c}.json`, OUT)));
const none = [], failed = [];
let done = 0, next = 0;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (next < codes.length) {
    const code = codes[next++];
    if (!/^[a-z0-9]{2,10}$/.test(code)) { failed.push(code); continue; }
    try {
      const query = new URLSearchParams({
        where: `UNIT_CODE IN (${(UNITS[code] ?? [code.toUpperCase()]).map(u => `'${u}'`)})`, outFields: 'UNIT_CODE', outSR: '4326',
        geometryPrecision: '6', maxAllowableOffset: '0.00002', f: 'geojson',
      });
      const res = await fetch(`${SERVICE}?${query}`, { signal: AbortSignal.timeout(45_000) });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error?.message ?? res.status);
      const o = outline(data.features.length ? data : await fromApi(code));
      if (o) { fs.writeFileSync(new URL(`${code}.json`, OUT), JSON.stringify(o)); done++; } else none.push(code);
    } catch (err) { failed.push(`${code} (${err.message})`); }
  }
}));
console.log(`Wrote ${done} of ${codes.length}. No outline: ${none.join(', ') || 'none'}. Failed: ${failed.join(', ') || 'none'}.`);
