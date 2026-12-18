/**
 * Shows which interests people would be suggested, as totals only. It uses the
 * same rules as GET /api/interests/suggestions and doesn't change anything: the
 * query runs in a read-only transaction. Useful after changing the rules in
 * src/lib/interests.ts.
 *
 * Usage (from apps/web): node scripts/preview-interest-suggestions.mjs
 * Requires DATABASE_URL (read from .env.local) and a Node version that runs
 * TypeScript directly (22.18 or later).
 */

import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { neon } from "@neondatabase/serverless";
import { suggestInterests } from "../src/lib/interests.ts";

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

// Numbers people instead of reading their IDs.
const [rows] = await sql.transaction(
  [
    sql`
      SELECT DENSE_RANK() OVER (ORDER BY clerk_user_id)::int AS person, activities
      FROM visits
      WHERE is_bucket_list IS NOT TRUE
    `,
  ],
  { readOnly: true }
);

const trips = new Map();
for (const { person, activities } of rows) {
  if (!trips.has(person)) trips.set(person, []);
  trips.get(person).push(activities);
}

const byInterest = {};
const bySuggestionCount = {};
for (const personTrips of trips.values()) {
  const suggested = suggestInterests(personTrips);
  bySuggestionCount[suggested.length] = (bySuggestionCount[suggested.length] ?? 0) + 1;
  for (const id of suggested) byInterest[id] = (byInterest[id] ?? 0) + 1;
}

console.log(`People with trips: ${trips.size}`);
console.log("People by number of suggestions:", bySuggestionCount);
console.log("People suggested each interest:", byInterest);
