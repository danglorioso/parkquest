/**
 * Creates visit_drafts, user_preferences and greetings. It only creates new
 * tables, with no rows, and they aren't linked to any existing table.
 * lib/deleteUser.ts clears the two per-user tables.
 *
 * Usage (from apps/web): node scripts/create-session-5-tables.mjs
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

// All three tables are created, or none are.
const statements = [
  `CREATE TABLE IF NOT EXISTS visit_drafts (
  clerk_user_id VARCHAR(255) NOT NULL,
  id VARCHAR(64) NOT NULL,
  kind VARCHAR(20) NOT NULL,
  park_name VARCHAR(255),
  edit_visit_id INTEGER,
  edit_post_id INTEGER,
  draft JSONB NOT NULL,
  saved_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clerk_user_id, id)
)`,
  `CREATE TABLE IF NOT EXISTS user_preferences (
  clerk_user_id VARCHAR(255) PRIMARY KEY,
  notifications JSONB NOT NULL DEFAULT '{}',
  map_view JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE TABLE IF NOT EXISTS greetings (
  id SERIAL PRIMARY KEY,
  text VARCHAR(80) NOT NULL UNIQUE,
  kind VARCHAR(20) NOT NULL,
  conditions JSONB NOT NULL DEFAULT '{}',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
];

const sql = neon(DATABASE_URL);
await sql.transaction(statements.map((s) => sql.query(s)));

console.log("visit_drafts, user_preferences and greetings ready.");
