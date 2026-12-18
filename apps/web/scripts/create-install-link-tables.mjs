/**
 * Creates the two tables behind the install links (src/lib/installLinks.ts):
 *
 * - install_link_clicks: taps on parkquest.me/app, /get, /install, … counted
 *   by the redirect itself, by day (America/New_York), campaign and device.
 * - app_store_campaign_downloads: App Store downloads by campaign (ct), filled
 *   by the App Store Connect cron from the same Analytics report as
 *   app_store_device_downloads.
 *
 * Both are new tables; nothing existing changes. Drizzle's migration files are
 * stale for this DB, so schema changes are applied by hand (see the other
 * scripts in this directory).
 *
 * Usage: node scripts/create-install-link-tables.mjs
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
  CREATE TABLE IF NOT EXISTS install_link_clicks (
    day DATE NOT NULL,
    campaign VARCHAR(40) NOT NULL,
    device VARCHAR(16) NOT NULL,
    clicks INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, campaign, device)
  )
`;

await sql`
  CREATE TABLE IF NOT EXISTS app_store_campaign_downloads (
    report_date DATE NOT NULL,
    campaign VARCHAR(64) NOT NULL,
    first_time_downloads INTEGER NOT NULL DEFAULT 0,
    redownloads INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (report_date, campaign)
  )
`;

console.log("install_link_clicks and app_store_campaign_downloads ready");
