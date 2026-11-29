/**
 * One-time: adds the first 8 collections and their parks (lists approved by
 * Dan, Nov 29). It only adds rows to collections and collection_parks. A slug
 * that already exists is skipped along with its parks, so admin edits are never
 * overwritten. It all runs in one transaction, which undoes itself unless it
 * ends with exactly 8 collections and 94 parks, all of them real.
 *
 * Near you has no parks here: each person's device works them out.
 *
 * Usage (from apps/web): node scripts/seed-collections.mjs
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
  `WITH added AS (
  INSERT INTO collections
    (slug, name, subtitle, description, icon, color_start, color_end, kind, enabled, sort_order)
  VALUES
    ('dark-sky-parks', 'Dark Sky Parks', 'Certified dark skies',
     'Places certified by DarkSky International, where the Milky Way still shows up on its own. Plan around a new moon and bring a red light.',
     'moon', '#3A2E5C', '#15122A', 'parks', TRUE, 1),
    ('winter-ready', 'Winter-ready', 'Best Nov–Feb',
     'Parks that are at their best when the rest of the country is snowed in: desert hikes in the sun, warm water and quiet trails.',
     'snow', '#C56B3D', '#5A2A16', 'parks', TRUE, 2),
    ('big-hikes', 'Big hikes', 'Summits and long days',
     'Summits, ridgelines and long days on the trail. These are the parks people train for.',
     'boot', '#5B7F3A', '#1F3016', 'parks', TRUE, 3),
    ('wildlife', 'Wildlife', 'Bison, bears, whales',
     'Bison jams, bears at a safe distance, whales offshore and birds everywhere. Go at dawn or dusk for the best odds.',
     'bison', '#7A5A2E', '#2B1E0F', 'parks', TRUE, 4),
    ('water-days', 'Water days', 'Paddle, swim, snorkel',
     'Paddle, swim, snorkel or just sit by the water. Several of these are easiest to reach by boat.',
     'boat', '#2D5F80', '#10202B', 'parks', TRUE, 5),
    ('scenic-drives', 'Scenic drives', 'Overlooks and pullouts',
     'Big views without a big hike. Famous roads with pullouts worth every stop.',
     'car', '#8C4325', '#2A140B', 'parks', TRUE, 6),
    ('under-the-radar', 'Under the radar', 'Fewer than 1M visits',
     'Fewer than a million visits a year. Same wow, a lot less waiting.',
     'eyeOff', '#2F7A4A', '#12261B', 'parks', TRUE, 7),
    ('near-you', 'Near you', 'Within a day''s drive',
     'Parks within about a day''s drive of where you are, so you can go on a long weekend.',
     'locate', '#4A3C7A', '#18122E', 'near_you', TRUE, 8)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id, slug
)
INSERT INTO collection_parks (collection_id, park_code, sort_order)
SELECT added.id, t.code, t.position::int
FROM added
JOIN (VALUES
  ('dark-sky-parks', 'bibe grba grsa care cany arch deva jotr voya glac badl grca zion brca blca meve pefo maca chir'),
  ('winter-ready', 'sagu bibe ever jotr deva drto chis pinn hosp cong whsa bisc'),
  ('big-hikes', 'zion grca yose glac grte mora romo olym noca sequ king grsm'),
  ('wildlife', 'yell grte ever glac olym chis thro badl wica isro grsm romo katm dena kefj glba'),
  ('water-days', 'chis drto ever bisc voya isro olym acad crla redw viis'),
  ('scenic-drives', 'grsm shen glac romo arch care badl deva yell acad crla blca'),
  ('under-the-radar', 'noca isro grba cong voya pinn lavo drto gumo thro blca wica')
) AS lists(slug, codes) ON lists.slug = added.slug
CROSS JOIN LATERAL unnest(string_to_array(lists.codes, ' ')) WITH ORDINALITY AS t(code, position)`,
  `DO $$
BEGIN
  IF (SELECT count(*) FROM collections) <> 8
    OR (SELECT count(*) FROM collection_parks) <> 94
    OR EXISTS (
      SELECT 1 FROM collection_parks cp
      WHERE NOT EXISTS (SELECT 1 FROM parks p WHERE p.park_code = cp.park_code)
    )
  THEN
    RAISE EXCEPTION 'Expected 8 collections and 94 real parks, so nothing was saved';
  END IF;
END $$`,
];

const sql = neon(DATABASE_URL, { fullResults: true });
const [added] = await sql.transaction(statements.map((s) => sql.query(s)));

console.log(`Added ${added.rowCount} parks to the new collections.`);
