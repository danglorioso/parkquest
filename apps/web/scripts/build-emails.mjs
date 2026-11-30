/**
 * Generates the files in apps/web/emails from src/lib/emails.ts.
 * Run after editing the emails: node apps/web/scripts/build-emails.mjs
 * Check without writing:        node apps/web/scripts/build-emails.mjs --check
 * Needs a Node version that runs TypeScript directly (22.18 or later).
 *
 * It only writes files. It never contacts Clerk or sends an email.
 */

import { mkdirSync, readFileSync, writeFileSync } from "fs";
import {
  emailChangedEmail,
  passwordResetEmail,
  verificationCodeEmail,
  welcomeEmail,
} from "../src/lib/emails.ts";

const out = new URL("../emails/", import.meta.url);

// Named after Clerk's templates. Clerk fills in the {{variables}}.
const clerk = {
  verification_code: ["Verification code", verificationCodeEmail("{{otp_code}}", "{{requested_at}}")],
  reset_password_code: ["Reset password code", passwordResetEmail("{{otp_code}}")],
  primary_email_address_changed: [
    "Primary email address changed",
    emailChangedEmail("{{new_email_address}}"),
  ],
};

// An example. The real one uses the person's name and the current counts.
const welcome = welcomeEmail({ firstName: "Alex", nationalParks: 64, parkAreas: 323, badges: 32 });

const files = { "welcome.html": welcome.html, "welcome.txt": welcome.text };
for (const [slug, [name, email]] of Object.entries(clerk)) {
  files[`clerk/${slug}.html`] = email.html;
  files[`clerk/${slug}.txt`] = email.text;
  // What Clerk's API takes. Replies go to support@, instead of nowhere.
  const template = {
    name,
    subject: email.subject,
    body: email.html,
    reply_to_email_name: "support",
    delivered_by_clerk: true,
  };
  files[`clerk/${slug}.json`] = `${JSON.stringify(template, null, 2)}\n`;
}

const read = (path) => {
  try {
    return readFileSync(new URL(path, out), "utf8");
  } catch {
    return null;
  }
};

if (process.argv.includes("--check")) {
  const outdated = Object.keys(files).filter((path) => read(path) !== files[path]);
  if (outdated.length > 0) {
    console.error(`Out of date: ${outdated.join(", ")}. Run node apps/web/scripts/build-emails.mjs`);
    process.exit(1);
  }
  console.log("The email files are up to date");
} else {
  mkdirSync(new URL("clerk/", out), { recursive: true });
  for (const [path, content] of Object.entries(files)) writeFileSync(new URL(path, out), content);
  console.log(`Wrote ${Object.keys(files).length} files to apps/web/emails`);
}
