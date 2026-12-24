/**
 * Creates park_stamps: one full stamp SVG per park (see parkStamps in
 * src/lib/db/schema.ts and packages/types/src/parkStamps.ts). A new table
 * only, no existing rows change. Drizzle's migration files are stale for
 * this DB, so schema changes are applied by hand.
 *
 * Usage: node scripts/create-park-stamps-table.mjs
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

await sql`
  CREATE TABLE IF NOT EXISTS park_stamps (
    park_code  VARCHAR(10) PRIMARY KEY REFERENCES parks(park_code) ON DELETE CASCADE,
    svg        TEXT        NOT NULL,
    ink        VARCHAR(7)  NOT NULL,
    version    VARCHAR(16) NOT NULL,
    updated_at TIMESTAMP   NOT NULL DEFAULT now()
  )
`;

console.log("park_stamps ready.");
