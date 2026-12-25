/**
 * Adds posts.client_id: a random ID the iPhone app makes for each visit it
 * queues while offline (the outbox, app 2.1.1). POST /api/posts returns the
 * existing post when it sees the same ID again, so a retry after a dropped
 * response doesn't post the visit twice. Nullable, and no existing row
 * changes: older apps never send it.
 *
 * Usage: node scripts/add-posts-client-id.mjs
 * Requires DATABASE_URL (read from .env.local).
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

const sql = neon(DATABASE_URL);

await sql`ALTER TABLE posts ADD COLUMN IF NOT EXISTS client_id VARCHAR(64)`;

const [col] = await sql`
  SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_name = 'posts' AND column_name = 'client_id'
`;
console.log(col ?? "client_id missing");
