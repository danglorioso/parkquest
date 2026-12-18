/**
 * One-time change (session 2): adds level, color_family and icon to
 * custom_badges and fills them in for the 32 launch badges. All of it runs in
 * one transaction, so it saves completely or not at all. It only fills badges
 * where all three columns are empty, and undoes everything unless exactly 32
 * badges end up filled in. Once newer badges have these fields, the count is
 * higher and the script stops without changing anything.
 *
 * Backup made before the first run: Neon branch backup-before-badges-2026-11-28.
 *
 * Usage (from apps/web): node scripts/add-badge-design-fields.mjs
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

// transaction() adds BEGIN and COMMIT around these.
const statements = [
  `SET LOCAL lock_timeout = '3s';`,
  `-- 1. Add three nullable columns. Nothing existing changes.
ALTER TABLE custom_badges
  ADD COLUMN IF NOT EXISTS level smallint,
  ADD COLUMN IF NOT EXISTS color_family varchar(20),
  ADD COLUMN IF NOT EXISTS icon varchar(40);`,
  `-- 2. Fill in only those columns, and only where all three are still empty.
UPDATE custom_badges AS b
SET level = v.level, color_family = v.color_family, icon = v.icon
FROM (VALUES
  -- From the approved design (16)
  ('first_steps', 1, 'forest', 'sprout'),
  ('trail_walker', 1, 'forest', 'boot'),
  ('camp_wanderer', 1, 'forest', 'tent'),
  ('sharp_eye', 2, 'forest', 'binoculars'),
  ('true_explorer', 2, 'forest', 'map'),
  ('park_legend', 3, 'legend', 'crown'),
  ('state_hopper', 1, 'glacier', 'compass'),
  ('cross_country', 1, 'glacier', 'route'),
  ('all_american', 2, 'glacier', 'flag'),
  ('continental', 3, 'glacier', 'globe'),
  ('wishful_thinker', 1, 'gold', 'clipboard'),
  ('big_dreamer', 1, 'gold', 'sparkles'),
  ('visionary', 2, 'gold', 'telescope'),
  ('hot_streak', 1, 'ember', 'fire'),
  ('year_adventurer', 2, 'ember', 'calendar'),
  ('park_obsessed', 3, 'ember', 'heart_rays'),
  -- Not in the design: level from tier, color from the series rule, icon from the emoji (16)
  ('mighty_five', 2, 'forest', 'mesa'),
  ('golden_state_grand_slam', 3, 'forest', 'bridge'),
  ('last_frontier', 3, 'legend', 'paw'),
  ('island_hopper', 1, 'forest', 'island'),
  ('beyond_the_mainland', 2, 'forest', 'palm'),
  ('aloha_state', 2, 'forest', 'flower'),
  ('gator_country', 2, 'forest', 'gator'),
  ('ring_of_fire', 1, 'forest', 'volcano'),
  ('desert_rat', 1, 'forest', 'lizard'),
  ('spelunker', 1, 'forest', 'bat'),
  ('cascadia', 2, 'forest', 'tree'),
  ('rocky_mountain_high', 1, 'forest', 'peak'),
  ('road_tripper', 1, 'ember', 'car'),
  ('homecoming', 1, 'forest', 'house'),
  ('appalachian_spirit', 1, 'forest', 'ridge'),
  ('oldie_but_a_goodie', 2, 'forest', 'medal')
) AS v(badge_id, level, color_family, icon)
WHERE b.badge_id = v.badge_id
  AND b.level IS NULL AND b.color_family IS NULL AND b.icon IS NULL;`,
  `-- 3. If the result isn't exactly 32 filled-in badges, undo everything.
DO $$
BEGIN
  IF (SELECT count(*) FROM custom_badges
      WHERE level IS NOT NULL AND color_family IS NOT NULL AND icon IS NOT NULL) <> 32 THEN
    RAISE EXCEPTION 'Expected 32 filled-in badges, so nothing was saved';
  END IF;
END $$;`,
];

const sql = neon(DATABASE_URL, { fullResults: true });
const results = await sql.transaction(statements.map((s) => sql.query(s)));

console.log(`Filled in ${results[2].rowCount} badges.`);
