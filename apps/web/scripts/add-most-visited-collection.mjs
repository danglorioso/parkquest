/**
 * One-time: adds the "Most visited" collection, the 10 busiest national parks
 * by NPS recreation visits in 2025 (list approved by Dan, Dec 5). It only adds
 * rows to collections and collection_parks. If the slug already exists, it's
 * skipped along with its parks, so admin edits are never overwritten. It runs
 * in one transaction, which undoes itself unless the collection ends up with
 * exactly 10 real parks.
 *
 * sort_order 0 puts it first in Explore's Collections row (the others are
 * 1–8); reorder in the admin collections editor.
 *
 * Usage (from apps/web): node scripts/add-most-visited-collection.mjs
 * Requires DATABASE_URL (read from .env.local). Locally, that's production.
 */

import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { neon } from "@neondatabase/serverless";

const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
  const envContent = readFileSync(envPath, "utf8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error("DATABASE_URL not set");

// Busiest first: 2025 recreation visits, from NPS's IRMA statistics service.
const CODES = "grsm zion yell grca yose romo acad grte olym glac";

const statements = [
  `WITH added AS (
  INSERT INTO collections
    (slug, name, subtitle, description, icon, color_start, color_end, kind, enabled, sort_order)
  VALUES
    ('most-visited', 'Most visited', 'The 10 busiest parks',
     'The ten national parks with the most visitors in 2025, by the Park Service''s own counts. Busy for good reason: go early in the day, or in spring and fall.',
     'star', '#B07D2B', '#3B2A10', 'parks', TRUE, 0)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id
)
INSERT INTO collection_parks (collection_id, park_code, sort_order)
SELECT added.id, t.code, t.position::int
FROM added
CROSS JOIN LATERAL unnest(string_to_array('${CODES}', ' ')) WITH ORDINALITY AS t(code, position)`,
  `DO $$
BEGIN
  IF (SELECT count(*) FROM collection_parks cp
      JOIN collections c ON c.id = cp.collection_id
      JOIN parks p ON p.park_code = cp.park_code
      WHERE c.slug = 'most-visited') <> 10
  THEN
    RAISE EXCEPTION 'Expected Most visited to have 10 real parks, so nothing was saved';
  END IF;
END $$`,
];

const sql = neon(DATABASE_URL, { fullResults: true });
const [added] = await sql.transaction(statements.map((s) => sql.query(s)));

console.log(`Added ${added.rowCount} parks to Most visited.`);
