/**
 * Creates collections and collection_parks. It only creates new tables, with
 * no rows. park_code isn't linked to the live parks table, so the admin API
 * checks the codes instead.
 *
 * Usage (from apps/web): node scripts/create-collections-tables.mjs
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

// Both tables are created, or neither is.
const statements = [
  `CREATE TABLE IF NOT EXISTS collections (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  subtitle VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  icon VARCHAR(40) NOT NULL,
  color_start VARCHAR(7) NOT NULL,
  color_end VARCHAR(7) NOT NULL,
  banner_image TEXT,
  kind VARCHAR(20) NOT NULL DEFAULT 'parks',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE TABLE IF NOT EXISTS collection_parks (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  park_code VARCHAR(10) NOT NULL,
  sort_order INTEGER NOT NULL,
  PRIMARY KEY (collection_id, park_code)
)`,
];

const sql = neon(DATABASE_URL);
await sql.transaction(statements.map((s) => sql.query(s)));

console.log("collections and collection_parks ready.");
