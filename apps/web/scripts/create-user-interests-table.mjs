/**
 * Creates user_interests: one row for each person who has chosen interests or
 * dismissed the check-in card. It only creates a new table. Like the other
 * per-user tables, it has no foreign key, so lib/deleteUser.ts clears it.
 *
 * Usage (from apps/web): node scripts/create-user-interests-table.mjs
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

const sql = neon(DATABASE_URL);

await sql`
  CREATE TABLE IF NOT EXISTS user_interests (
    clerk_user_id VARCHAR(255) PRIMARY KEY,
    interests JSONB,
    check_in_dismissed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )
`;

console.log("user_interests ready.");
