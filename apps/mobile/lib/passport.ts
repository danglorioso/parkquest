// Shared passport-document helpers — used by the passport screen, the
// profile page's passport card, and the export/share card so all three
// print identical "official document" fields (number, MRZ strip).

import { mrzHandle, mrzNameParts } from '@parkquest/types';

export function passportNo(username: string): string {
  const n = ((username.length * 73291 + 41023) % 9999999).toString().padStart(7, '0');
  return `PQ${n}`;
}

export function stampDateStr(iso: string): string {
  const d = new Date(iso);
  const M = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  return `${M[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export interface MrzInput {
  name: string;            // display name (falls back to 'Explorer' upstream)
  username: string;
  userId: string | null;
  createdAt: Date | number | null;
  visitedCount: number;
}

// Machine-readable-zone strip, two 44-char lines — encodes real user data
// in passport MRZ format.
export function buildMrzLines({ name, username, userId, createdAt, visitedCount }: MrzInput): [string, string] {
  const parts = mrzNameParts(name);
  const surname = (parts[0] ?? 'UNKNOWN').slice(0, 12);
  // One-word names leave the given-name field as filler, as a real passport
  // does (it used to say EXPLORER, which read as placeholder text).
  const given = parts.slice(1).join('<').slice(0, 10);
  const line1 = `P<USA<<${surname}<<${given}`.padEnd(44, '<').slice(0, 44);

  const uid = userId?.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(-7).padStart(7, '0') ?? '0000000';
  const joined = createdAt
    ? new Date(createdAt).toISOString().slice(2, 10).replace(/-/g, '')
    : '000000';
  const parks3 = String(visitedCount).padStart(3, '0');
  const uname = mrzHandle(username).slice(0, 9).padEnd(9, '<');
  const line2 = `${uid}<USA${joined}${parks3}${uname}`.padEnd(44, '<').slice(0, 44);

  return [line1, line2];
}

export interface PassportParkCounts {
  parksVisited: number;   // the curated National Parks
  parksTotal: number;
  areasVisited: number;   // every park area, any designation
}

// The cover's park numbers, counted on the phone from the visits and the
// parks list it already has, so the card doesn't wait for /api/badges (Dan,
// Dec 22). Same rules as the server's computeStats parkScopes
// (apps/web/src/lib/badges.ts): distinct parks with a dated, non-bucket-list
// visit, National Parks by is_national_park. The server's own numbers take
// over once /api/badges returns.
export function countPassportParks(
  visits: Array<{ park_code: string; is_bucket_list?: boolean | null; visited_date?: string | null }>,
  parks: Array<{ park_code: string; is_national_park?: boolean }>,
): PassportParkCounts {
  const visited = new Set(visits.filter(v => !v.is_bucket_list && v.visited_date).map(v => v.park_code));
  const all = new Set(parks.map(p => p.park_code));
  const np = new Set(parks.filter(p => p.is_national_park).map(p => p.park_code));
  let parksVisited = 0, areasVisited = 0;
  visited.forEach(code => {
    if (np.has(code)) parksVisited++;
    if (all.has(code)) areasVisited++;
  });
  return { parksVisited, parksTotal: np.size, areasVisited };
}
