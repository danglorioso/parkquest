/**
 * Creates signup_attempts: one anonymous row per sign-up attempt, written by
 * /api/signup-steps, so the admin dashboard can show which screen people leave
 * on. A new table only; nothing existing changes.
 *
 * Usage: node scripts/create-signup-attempts-table.mjs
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
  CREATE TABLE IF NOT EXISTS signup_attempts (
    id VARCHAR(36) PRIMARY KEY,
    live BOOLEAN NOT NULL,
    platform VARCHAR(16),
    seq INTEGER NOT NULL,
    step VARCHAR(16) NOT NULL,
    seen TEXT[] NOT NULL,
    method VARCHAR(16),
    problem VARCHAR(64),
    outcome VARCHAR(16),
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )
`;

console.log("signup_attempts is ready");
