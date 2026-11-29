/**
 * One-time: adds the first 26 Explore greetings (wording and conditions approved
 * by Dan, Nov 29), turned on. It only adds rows to greetings. A line that already
 * exists is skipped, so admin edits are never overwritten. It all runs in one
 * transaction, which undoes itself unless it ends with exactly 26 greetings.
 *
 * See GreetingKind in packages/types/src/greetings.ts for how one is picked.
 *
 * Usage (from apps/web): node scripts/seed-greetings.mjs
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

const statements = [
  `INSERT INTO greetings (text, kind, conditions, enabled)
VALUES
  ('Welcome to {park}', 'context', '{"situation": "in_park"}', TRUE),
  ('Enjoy your park day', 'context', '{"situation": "in_park"}', TRUE),
  ('How was {park}?', 'context', '{"situation": "just_back"}', TRUE),
  ('How was the trip?', 'context', '{"situation": "just_back"}', TRUE),
  ('{days} to {park}', 'context', '{"situation": "trip_soon"}', TRUE),
  ('Your trip is {days} away', 'context', '{"situation": "trip_soon"}', TRUE),
  ('One more for {badge}', 'context', '{"situation": "near_milestone"}', TRUE),
  ('One more for a new badge', 'context', '{"situation": "near_milestone"}', TRUE),
  ('Happy birthday, Park Service', 'special', '{"dates": ["08-25"]}', TRUE),
  ('Happy ParkQuest anniversary', 'special', '{"occasion": "joined_anniversary"}', TRUE),
  ('It began with {park}', 'special', '{"occasion": "first_stamp_anniversary"}', TRUE),
  ('Remember your first stamp?', 'special', '{"occasion": "first_stamp_anniversary"}', TRUE),
  ('Winter parks are calling', 'season', '{"months": [11, 12, 1, 2]}', TRUE),
  ('Desert wildflower season', 'season', '{"months": [3, 4]}', TRUE),
  ('Summer roads are open', 'season', '{"months": [7, 8]}', TRUE),
  ('Peak leaf season out east', 'season', '{"months": [10]}', TRUE),
  ('Early start?', 'time', '{"hours": [4, 8]}', TRUE),
  ('Good morning', 'time', '{"hours": [5, 11]}', TRUE),
  ('Good morning, {first_name}', 'time', '{"hours": [5, 11], "web_only": true}', TRUE),
  ('Planning tonight?', 'time', '{"hours": [18, 22]}', TRUE),
  ('Still dreaming of {park}?', 'time', '{"hours": [22, 4]}', TRUE),
  ('Up late dreaming of parks?', 'time', '{"hours": [22, 4]}', TRUE),
  ('Bison spotted? Log it', 'fun', '{}', TRUE),
  ('{to_go} to go, no pressure', 'fun', '{}', TRUE),
  ('The mountains are calling', 'fun', '{}', TRUE),
  ('Where to next?', 'default', '{}', TRUE)
ON CONFLICT (text) DO NOTHING`,
  `DO $$
BEGIN
  IF (SELECT count(*) FROM greetings) <> 26 THEN
    RAISE EXCEPTION 'Expected 26 greetings, so nothing was saved';
  END IF;
END $$`,
];

const sql = neon(DATABASE_URL, { fullResults: true });
const [added] = await sql.transaction(statements.map((s) => sql.query(s)));

console.log(`Added ${added.rowCount} greetings.`);
