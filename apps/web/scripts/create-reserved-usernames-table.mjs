/**
 * Creates reserved_usernames — the usernames an admin has set aside on
 * /admin/usernames, on top of the built-in RESERVED_USERNAMES in
 * @parkquest/types. checkUsername (src/lib/usernameCheck.ts) and new profiles
 * (src/lib/ensureUserProfile.ts) treat them as taken.
 *
 * Additive only (CREATE ... IF NOT EXISTS) — touches no existing table.
 * Drizzle's own migration files are stale for this DB (see other scripts in
 * this directory), so schema changes are applied by hand.
 *
 * No flags = dry run, prints the SQL and whether the table exists.
 *   --apply   Creates the table.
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

const APPLY = process.argv.includes("--apply");
const sql = neon(DATABASE_URL);

const [{ exists }] = await sql`SELECT to_regclass('public.reserved_usernames') IS NOT NULL AS exists`;
console.log(`reserved_usernames exists: ${exists}`);

const DDL = [
  `CREATE TABLE IF NOT EXISTS reserved_usernames (
    username VARCHAR(20) PRIMARY KEY CHECK (username ~ '^[a-z0-9_]{3,20}$'),
    note TEXT,
    reserved_by VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
];

for (const stmt of DDL) console.log(`\n${stmt};`);

if (APPLY) {
  for (const stmt of DDL) await sql.query(stmt);
  console.log("\nreserved_usernames ready.");
} else {
  console.log("\nDry run only — re-run with --apply to create.");
}
