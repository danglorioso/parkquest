# Account emails

These files are generated from `apps/web/src/lib/emails.ts`, so don't edit them here. After changing that file, run:

```sh
node apps/web/scripts/build-emails.mjs
```

Add `--check` to see whether the files are up to date. The emails include light and dark styles.

The welcome email's row of park stamps is an image, `public/email/welcome-stamps.png`. To rebuild it from the live stamps, for example after a stamp is re-uploaded, run `node apps/web/scripts/build-email-banner.mjs`.

| Email | In use? | File |
|---|---|---|
| Welcome | **Yes.** `src/lib/sendWelcomeEmail.ts` sends it through Resend when Clerk reports a new account. | `welcome` (an example) |
| Code for signing in, signing up or changing an email | No | `clerk/verification_code` |
| Password reset code | No | `clerk/reset_password_code` |
| Email changed | No | `clerk/primary_email_address_changed` |

**ParkQuest uses Clerk's free plan, which doesn't include custom templates.** People get Clerk's standard versions of the other three. These files are only for Clerk Pro.

- **`.html`** is the email. **`.txt`** is the plain-text version. Clerk's templates don't have a field for it.
- **`.json`** is what Clerk's API needs: the name, subject, HTML and Reply-To (`support`). It doesn't set the sender.

## Clerk's limits, if these are ever used

- **Code:** it can't be split into separate boxes, so it's in one box. The same email covers sign-in, sign-up and changing an email, because the template can't tell which one it's for.
- **Place:** `requested_from` includes an IP address, so don't use it. `requested_at` is only a time.
- **New address:** the changed-email notice has to include `new_email_address`, so it can't be partly hidden.
- **Updating:** changes to a live template reach every user right away, so save a copy of the current one first.

## Sending tests

From `apps/web`, with `RESEND_API_KEY` in `.env.local`:

```sh
node scripts/send-test-emails.mjs --to you@example.com
```

Add `--only welcome` (or `code`, `reset`, or `changed`) to send just one. Add `--dry-run` to list the emails without sending them. The icon and the welcome email's stamps are attached, so they show before they're on the live site. Remove the key afterward. With it there, a local server can send real emails, such as admin alerts.
