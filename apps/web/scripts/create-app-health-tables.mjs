/**
 * Creates health_checks (the latest result of each app health check, written
 * by /api/cron/health) and admin_alert_settings (each admin's push alert
 * switches). New tables only; nothing existing changes.
 *
 * Usage: node scripts/create-app-health-tables.mjs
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
  CREATE TABLE IF NOT EXISTS health_checks (
    id VARCHAR(40) PRIMARY KEY,
    status VARCHAR(8) NOT NULL,
    label TEXT NOT NULL,
    detail TEXT,
    checked_at TIMESTAMP NOT NULL DEFAULT NOW(),
    status_since TIMESTAMP NOT NULL DEFAULT NOW(),
    fail_count INTEGER NOT NULL DEFAULT 0,
    alerted_at TIMESTAMP
  )
`;

await sql`
  CREATE TABLE IF NOT EXISTS admin_alert_settings (
    clerk_user_id VARCHAR(255) PRIMARY KEY,
    push_signups BOOLEAN NOT NULL DEFAULT FALSE,
    push_health BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )
`;

console.log("health_checks and admin_alert_settings are ready");
