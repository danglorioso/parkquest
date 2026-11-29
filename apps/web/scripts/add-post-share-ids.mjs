/**
 * One-time: gives every post a random ID for its link, like /p/k3VbX9sQz1Lm. The
 * database makes the IDs (12 letters and numbers), so new posts get one too, even
 * from app versions that don't know about the column.
 *
 * It fills in existing rows. It only changes the new column, and it all runs in
 * one transaction. If the column already exists, nothing changes, so running it
 * again never replaces an ID.
 *
 * Usage (from apps/web): node scripts/add-post-share-ids.mjs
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
  `ALTER TABLE posts ADD COLUMN share_id VARCHAR(16)`,
  // 9 random bytes, taken from the parts of two UUIDs that are always random.
  // In base64, that's exactly 12 characters. Links only use letters and numbers.
  `ALTER TABLE posts ALTER COLUMN share_id SET DEFAULT translate(
  encode(
    substring(uuid_send(gen_random_uuid()) FROM 11) || substring(uuid_send(gen_random_uuid()) FROM 14),
    'base64'
  ),
  '+/', 'Xz'
)`,
  `UPDATE posts SET share_id = DEFAULT`,
  `CREATE UNIQUE INDEX posts_share_id_key ON posts (share_id)`,
  `DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM posts WHERE share_id IS NULL OR share_id !~ '^[A-Za-z0-9]{12}$') THEN
    RAISE EXCEPTION 'A post has no valid share_id, so nothing was saved';
  END IF;
END $$`,
];

const sql = neon(DATABASE_URL, { fullResults: true });
const results = await sql.transaction(statements.map((s) => sql.query(s)));

console.log(`Gave ${results[2].rowCount} posts a share_id.`);
