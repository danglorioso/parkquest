/**
 * Adds user_profiles.signup_platform: where an account was made ('iphone',
 * 'ipad', 'ios' for app builds older than 2.1 that don't say which device,
 * 'android' or 'web'). touchActivity() (src/lib/activity.ts) fills it on a
 * new account's first visit; older members stay NULL ("not recorded").
 * Additive only: a new nullable column, no existing rows change.
 *
 * Usage: node scripts/add-signup-platform-column.mjs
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

await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS signup_platform varchar(16)`;

const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'signup_platform'`;
console.log(n === 1 ? "user_profiles.signup_platform ready." : "signup_platform column missing!");
