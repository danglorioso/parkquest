# Account emails

These files are generated from `apps/web/src/lib/emails.ts`, so don't edit them here. After changing that file, run:

```sh
node apps/web/scripts/build-emails.mjs
```

Add `--check` to see whether the files are up to date. The emails include light and dark styles.

| Email | Sent by | File |
|---|---|---|
| Code for signing in, signing up or changing an email | Clerk | `clerk/verification_code` |
| Password reset code | Clerk | `clerk/reset_password_code` |
| Email changed | Clerk | `clerk/primary_email_address_changed` |
| Welcome | Resend, with `welcomeEmail()` | `welcome` (an example). Nothing sends it yet. |

- **`.html`** is the email. **`.txt`** is the plain-text version. Clerk's templates don't have a field for it.
- **`.json`** is what Clerk's API needs: the name, subject, HTML and Reply-To (`support`). It doesn't set the sender.

## Clerk's limits

- **Plan:** custom email templates need Clerk Pro.
- **Code:** it can't be split into separate boxes, so it's in one box. The same email covers sign-in, sign-up and changing an email, because the template can't tell which one it's for.
- **Place:** `requested_from` includes an IP address, so don't use it. `requested_at` is only a time.
- **New address:** the changed-email notice has to include `new_email_address`, so it can't be partly hidden.

## Launch day

**Don't update Clerk before then.** Changes there reach every live user right away. The steps are in session 45 of `docs/redesign-v3-tasks.md`.
