/**
 * Adds visits.visited_date_precision (v2.1 redesign): 'year' for a visit whose
 * date is just a year ("2023", from Add past trips). Null means the existing
 * visited_date_exact flag decides (exact day, or month and year). It only adds
 * a nullable column; no existing rows change.
 *
 * Usage (from apps/web): node scripts/add-visit-date-precision.mjs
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
await sql.query("ALTER TABLE visits ADD COLUMN IF NOT EXISTS visited_date_precision VARCHAR(5)");

const [{ exists }] = await sql.query(
  "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'visits' AND column_name = 'visited_date_precision') AS exists",
);
console.log(exists ? "visits.visited_date_precision ready." : "Column missing!");
