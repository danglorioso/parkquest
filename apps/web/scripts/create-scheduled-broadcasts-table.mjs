/**
 * Creates scheduled_broadcasts: admin broadcasts waiting for their time
 * (lib/scheduledBroadcasts.ts). A row is deleted once it's sent or canceled.
 * A new table only; nothing existing changes.
 *
 * Usage: node scripts/create-scheduled-broadcasts-table.mjs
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
  CREATE TABLE IF NOT EXISTS scheduled_broadcasts (
    id SERIAL PRIMARY KEY,
    title VARCHAR(80) NOT NULL,
    message VARCHAR(300) NOT NULL,
    audience VARCHAR(16) NOT NULL,
    audience_label VARCHAR(120) NOT NULL,
    filters JSONB NOT NULL DEFAULT '[]',
    user_ids JSONB NOT NULL DEFAULT '[]',
    send_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ
  )
`;

console.log("scheduled_broadcasts ready.");
