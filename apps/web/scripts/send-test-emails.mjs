/**
 * Sends one test of each account email, with made-up details, to one address.
 *
 * Usage (from apps/web): node scripts/send-test-emails.mjs --to you@example.com
 * Add --only welcome (or code, reset, changed) to send just that one.
 * Add --dry-run to list the emails without sending them.
 * Requires RESEND_API_KEY (read from .env.local), except for a dry run.
 *
 * The icon and the welcome email's stamps are attached, so they show up
 * before they're on the live site.
 */

import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { parseArgs } from "util";
import { Resend } from "resend";
import {
  EMAIL_ICON_URL,
  WELCOME_BANNER_URL,
  emailChangedEmail,
  passwordResetEmail,
  verificationCodeEmail,
  welcomeEmail,
} from "../src/lib/emails.ts";

const { values } = parseArgs({
  options: { to: { type: "string" }, only: { type: "string" }, "dry-run": { type: "boolean", default: false } },
});
const to = values.to?.trim() ?? "";
if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) {
  throw new Error("Use --to with exactly one email address");
}

const all = {
  code: verificationCodeEmail("482913", "28 November 2026, 14:41 UTC"),
  reset: passwordResetEmail("730146"),
  changed: emailChangedEmail("new.address@example.com"),
  welcome: welcomeEmail({ firstName: "Alex", nationalParks: 64, parkAreas: 323, badges: 32 }),
};
if (values.only && !(values.only in all)) {
  throw new Error(`--only takes one of: ${Object.keys(all).join(", ")}`);
}
const emails = values.only ? [all[values.only]] : Object.values(all);

if (values["dry-run"]) {
  for (const { subject } of emails) console.log(`Would send "${subject}" to ${to}`);
  process.exit(0);
}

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

const { RESEND_API_KEY } = process.env;
if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not set");

const resend = new Resend(RESEND_API_KEY);
const image = (file) => readFileSync(new URL(`../public/email/${file}`, import.meta.url)).toString("base64");
const icon = { filename: "app-icon.png", content: image("app-icon.png"), contentId: "app-icon" };
const stamps = { filename: "welcome-stamps.png", content: image("welcome-stamps.png"), contentId: "welcome-stamps" };

for (const { subject, html, text } of emails) {
  const { data, error } = await resend.emails.send({
    from: "ParkQuest <notifications@parkquest.me>",
    replyTo: "support@parkquest.me",
    to,
    subject,
    html: html.replaceAll(EMAIL_ICON_URL, "cid:app-icon").replaceAll(WELCOME_BANNER_URL, "cid:welcome-stamps"),
    text,
    attachments: html.includes(WELCOME_BANNER_URL) ? [icon, stamps] : [icon],
  });
  if (error) throw new Error(`"${subject}" wasn't sent: ${error.message}`);
  console.log(`Sent "${subject}" (${data.id})`);
}
