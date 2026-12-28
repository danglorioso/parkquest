/**
 * Creates usage_alerts: the last usage email sent for each meter, written by
 * /api/cron/usage so each problem is emailed once per billing cycle. A new
 * table only; nothing existing changes.
 *
 * Usage: node scripts/create-usage-alerts-table.mjs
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
  CREATE TABLE IF NOT EXISTS usage_alerts (
    id VARCHAR(64) PRIMARY KEY,
    period_end TIMESTAMP NOT NULL,
    level INTEGER NOT NULL,
    alerted_at TIMESTAMP NOT NULL DEFAULT NOW()
  )
`;

console.log("usage_alerts is ready");
