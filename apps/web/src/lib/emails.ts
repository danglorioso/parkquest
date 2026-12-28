// The account emails, based on the "Emails" page in the v2.1 design.
//
// - Only welcomeEmail() is in use (see sendWelcomeEmail.ts). Resend sends it.
// - The codes and the changed-email notice are Clerk's standard emails, because
//   its free plan doesn't include custom templates. These versions are for Clerk
//   Pro, and their files keep Clerk's {{variables}}.
// - After any edit, run `node apps/web/scripts/build-emails.mjs`. See
//   apps/web/emails/README.md.
//
// Node runs this file directly, so keep it free of imports and of TypeScript
// that needs compiling (enums, namespaces).

export interface Email {
  subject: string;
  html: string;
  text: string;
}

// Solid colors, because some email apps don't support transparency. `mute` is a
// little stronger than the design's, so small text passes AA (4.5:1).
export const emailColors = {
  light: {
    page: '#F2EBDB', card: '#FFFBF1', box: '#F7F0DE', line: '#E8E5DB',
    ink: '#1B1A16', soft: '#3C3A33', mute: '#6B655B',
  },
  dark: {
    page: '#12110E', card: '#1D1B17', box: '#24221D', line: '#34312D',
    ink: '#F2EBDB', soft: '#C9C1AF', mute: '#958D7D',
  },
  button: '#2F7A4A',
  buttonText: '#FFFBF1',
} as const;

const c = emailColors.light;
const d = emailColors.dark;

const SITE = 'https://www.parkquest.me';
const SUPPORT = 'support@parkquest.me';
/** Has to be live before any of these emails are sent. */
export const EMAIL_ICON_URL = `${SITE}/email/app-icon.png`;

const FONT = "font-family:-apple-system,'Helvetica Neue',Arial,sans-serif";
const MONO = 'font-family:ui-monospace,Menlo,Consolas,monospace';
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const bold = (html: string, color: 'ink' | 'soft' = 'ink') =>
  `<b class="${color}" style="color:${c[color]}">${html}</b>`;

const supportLink = `<a class="ink" href="mailto:${SUPPORT}" style="color:${c.ink};text-decoration:underline">${SUPPORT}</a>`;

/**
 * The code is one piece of text, so it's easy to copy and iOS can fill it in.
 * Clerk can't split it into separate boxes. The extra left padding balances the
 * space after the last digit.
 */
const codeBox = (code: string) => `
<table ${TABLE}><tr><td align="center" class="box line ink" style="padding:14px 4px 14px 14px;border:1px solid ${c.line};border-radius:12px;background-color:${c.box};color:${c.ink};${MONO};font-size:34px;line-height:40px;font-weight:800;letter-spacing:10px">${code}</td></tr></table>`;

const footnote = (html: string) => `
<table ${TABLE}><tr><td class="line mute" style="padding-top:14px;border-top:1px solid ${c.line};color:${c.mute};${FONT};font-size:13px;line-height:19px">${html}</td></tr></table>`;

const gap = (height: number) =>
  `<table ${TABLE}><tr><td height="${height}" style="height:${height}px;font-size:1px;line-height:1px">&nbsp;</td></tr></table>`;

interface Layout {
  subject: string;
  /** Shown after the subject in the inbox and on the lock screen. */
  preheader: string;
  title: string;
  intro: string;
  /** HTML below the intro. */
  content: string;
  reason?: string;
}

// CSS braces are kept apart, because }} could be read as the end of a Clerk variable.
const DARK_STYLES = `@media (prefers-color-scheme: dark) {
  .page { background-color: ${d.page} !important; }
  .card { background-color: ${d.card} !important; }
  .box { background-color: ${d.box} !important; }
  .line { border-color: ${d.line} !important; }
  .ink { color: ${d.ink} !important; }
  .soft { color: ${d.soft} !important; }
  .mute { color: ${d.mute} !important; }
}`;

function renderHtml({
  subject,
  preheader,
  title,
  intro,
  content,
  reason = 'You’re getting this because someone used this address on parkquest.me.',
}: Layout): string {
  const link = (path: string, label: string) =>
    `<a class="mute" href="${SITE}${path}" style="color:${c.mute};text-decoration:underline">${label}</a>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="x-apple-disable-message-reformatting">
<title>${subject}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
${DARK_STYLES}
</style>
</head>
<body class="page" style="margin:0;padding:0;background-color:${c.page}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${preheader}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table ${TABLE} class="page" style="background-color:${c.page}"><tr><td align="center" style="padding:28px 16px 22px">
<!--[if mso]><table role="presentation" width="440" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table ${TABLE} style="max-width:440px">
<tr><td style="padding-bottom:18px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="30" style="padding-right:8px"><img src="${EMAIL_ICON_URL}" width="30" height="30" alt="" style="display:block;border:0"></td>
<td class="ink" style="color:${c.ink};${FONT};font-size:16px;line-height:20px;font-weight:800;letter-spacing:-0.3px">ParkQuest</td>
</tr></table>
</td></tr>
<tr><td class="card line" style="padding:26px 22px;border:1px solid ${c.line};border-radius:18px;background-color:${c.card}">
<h1 class="ink" style="margin:0;color:${c.ink};${FONT};font-size:24px;line-height:30px;font-weight:800;letter-spacing:-0.5px;word-break:break-word">${title}</h1>
<p class="soft" style="margin:8px 0 0;color:${c.soft};${FONT};font-size:15px;line-height:22px;word-break:break-word">${intro}</p>
${content}
</td></tr>
<tr><td align="center" class="mute" style="padding-top:18px;color:${c.mute};${FONT};font-size:12px;line-height:18px">ParkQuest · Every park. One journal.<br>${reason}<br>${link('/support', 'Help')} · ${link('/privacy', 'Privacy')}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>
`;
}

const footerText = (reason = 'You’re getting this because someone used this address on parkquest.me.') =>
  `--\nParkQuest · Every park. One journal.\n${reason}\nHelp: ${SITE}/support\nPrivacy: ${SITE}/privacy\n`;

/**
 * Clerk would use this for every code except password resets: signing in, signing up
 * and changing an email. It can't tell which one it's for, so the wording has to
 * work for all three.
 *
 * Don't use Clerk's `requested_from`: it includes an IP address.
 */
export function verificationCodeEmail(code: string, requestedAt: string): Email {
  const subject = `${code} is your ParkQuest code`;
  const intro = 'Enter this code in ParkQuest to continue. It expires in 10 minutes.';
  const ignore = 'Someone may have typed your email by mistake. You can ignore this.';
  const rest = `Requested ${requestedAt}. We’ll never ask you to share this code.`;
  return {
    subject,
    html: renderHtml({
      subject,
      preheader: `Enter ${code} in ParkQuest to continue. It expires in 10 minutes.`,
      title: 'Your ParkQuest code',
      intro,
      content: `${gap(22)}${codeBox(code)}${gap(22)}${footnote(
        `${bold('Didn’t ask for this?', 'soft')} ${ignore} ${rest}`
      )}`,
    }),
    text: `Your ParkQuest code: ${code}\n\n${intro}\n\nDidn’t ask for this? ${ignore}\n${rest}\n\n${footerText()}`,
  };
}

export function passwordResetEmail(code: string): Email {
  const subject = `${code} is your password reset code`;
  const intro = 'Use this code to choose a new password. It expires in 10 minutes.';
  const safe = 'Your password hasn’t changed. You can ignore this, or email';
  return {
    subject,
    html: renderHtml({
      subject,
      preheader: `Use ${code} to choose a new password. It expires in 10 minutes.`,
      title: 'Reset your password',
      intro,
      content: `${gap(22)}${codeBox(code)}${gap(22)}${footnote(
        `${bold('Didn’t ask for this?', 'soft')} ${safe} ${supportLink} and we’ll look into it.`
      )}`,
    }),
    text: `Your ParkQuest password reset code: ${code}\n\n${intro}\n\nDidn’t ask for this? ${safe} ${SUPPORT} and we’ll look into it.\n\n${footerText()}`,
  };
}

/** Clerk's template has to include the whole new address, so it can't be partly hidden. */
export function emailChangedEmail(newEmail: string): Email {
  const subject = 'Your ParkQuest email was changed';
  const help = 'and we’ll help.';
  return {
    subject,
    html: renderHtml({
      subject,
      preheader: `Wasn’t you? Contact us right away at ${SUPPORT}.`,
      title: 'Your email was changed',
      intro: `Your ParkQuest sign-in email is now ${bold(newEmail)}. Codes and notices will go there from now on.`,
      content: `${gap(20)}
<table ${TABLE}><tr><td class="box soft" style="padding:14px;border-radius:12px;background-color:${c.box};color:${c.soft};${FONT};font-size:14px;line-height:20px">${bold(
        'Wasn’t you?'
      )} Contact us right away at ${supportLink} ${help}</td></tr></table>`,
    }),
    text: `Your ParkQuest sign-in email is now ${newEmail}. Codes and notices will go there from now on.\n\nWasn’t you? Contact us right away at ${SUPPORT} ${help}\n\n${footerText()}`,
  };
}

interface WelcomeOptions {
  /** Typed by the person, so it's escaped. */
  firstName: string | null;
  /** How many there are in ParkQuest. Use the real counts. */
  nationalParks: number;
  parkAreas: number;
  badges: number;
}

/**
 * The welcome email's getting-started steps, in order. Keep them true of both
 * the iPhone app and the website, and name only features that are live.
 */
const WELCOME_STEPS: { lead: string; body: string }[] = [
  {
    lead: 'Start with where you’ve been.',
    body: 'Add past trips logs several parks at once, and a rough year is fine. Each park stamps your passport.',
  },
  {
    lead: 'Keep a journal.',
    body: 'Log each new visit with photos, notes, and the weather, and look back on it any time.',
  },
  {
    lead: 'Save the ones you want to see.',
    body: 'Your bucket list shows on the map, so the next trip is easy to plan.',
  },
  {
    lead: 'Bring your friends.',
    body: 'See where they’ve been, and like and comment on their trips in the feed.',
  },
  {
    lead: 'Earn badges.',
    body: 'They come from how you travel: Utah’s Mighty Five, parks with caves, five trips in one year, and more.',
  },
];

/**
 * The welcome email's row of park stamps, built by scripts/build-email-banner.mjs.
 * Like the icon, it has to be live before an email that shows it is sent.
 */
export const WELCOME_BANNER_URL = `${SITE}/email/welcome-stamps.png`;
const WELCOME_BANNER_ALT = 'Park stamps for Yellowstone, Grand Canyon, Yosemite, and Acadia';

/**
 * Opens the app if it's on the phone, and Explore on the website if not. The
 * app claims this exact link (.well-known/apple-app-site-association), and not
 * the plain home page, so ordinary links to the site stay in the browser. No
 * www here: the app only claims links on parkquest.me.
 */
const OPEN_LINK = 'https://parkquest.me/parks?open=app';

/** Where the welcome email's iPhone link goes: an install link (see installLinks.ts). */
const WELCOME_APP_LINK = `${SITE}/iphone`;

/** Sent once, through Resend, after someone creates an account. */
export function welcomeEmail({ firstName, nationalParks, parkAreas, badges }: WelcomeOptions): Email {
  const subject = 'Welcome to ParkQuest';
  const name = firstName?.trim();
  const reason = 'You’re getting this because you created a ParkQuest account.';
  const title = name ? `Welcome to ParkQuest, ${name}!` : 'Welcome to ParkQuest!';
  const intro =
    'Thanks so much for joining. We’re really glad you’re here, and your passport is ready for its first stamp.';
  const closing = 'We can’t wait to see where your passport takes you. Happy trails!';
  const replyLead = 'Questions or ideas?';
  const reply = 'Just reply to this email. We’d love to hear from you.';

  const stat = (value: number, label: string) =>
    `<td width="32%" align="center" valign="top" class="box" style="padding:12px 4px;border-radius:12px;background-color:${c.box}"><span class="ink" style="color:${c.ink};${FONT};font-size:22px;line-height:28px;font-weight:800">${value}</span><br><span class="mute" style="color:${c.mute};${FONT};font-size:12px;line-height:16px">${label}</span></td>`;
  const between = '<td width="2%" style="font-size:1px;line-height:1px">&nbsp;</td>';

  // One left edge: the number, then the step, with no icons or boxes.
  const steps = WELCOME_STEPS.map(
    ({ lead, body }, i) => `
<tr><td width="24" valign="top" class="ink" style="padding-top:${i ? 14 : 0}px;color:${c.ink};${FONT};font-size:15px;line-height:22px;font-weight:800">${i + 1}.</td>
<td valign="top" class="soft" style="padding-top:${i ? 14 : 0}px;color:${c.soft};${FONT};font-size:15px;line-height:22px">${bold(lead)} ${body}</td></tr>`
  ).join('');

  return {
    subject,
    html: renderHtml({
      subject,
      preheader: 'Thanks for joining! Your passport is ready for its first stamp.',
      title: escapeHtml(title),
      intro,
      reason,
      content: `${gap(18)}
<img src="${WELCOME_BANNER_URL}" width="396" height="124" alt="${WELCOME_BANNER_ALT}" style="display:block;width:100%;max-width:396px;height:auto;border:0">
${gap(18)}
<table ${TABLE}><tr>${stat(nationalParks, 'National Parks')}${between}${stat(parkAreas, 'Park Areas')}${between}${stat(badges, 'Badges')}</tr></table>
${gap(26)}
<h2 class="ink" style="margin:0 0 12px;color:${c.ink};${FONT};font-size:17px;line-height:22px;font-weight:800;letter-spacing:-0.2px">Getting started</h2>
<table ${TABLE}>${steps}
</table>
${gap(26)}
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="border-radius:24px;background-color:${emailColors.button}"><a href="${OPEN_LINK}" style="display:inline-block;padding:13px 26px;color:${emailColors.buttonText};${FONT};font-size:15px;line-height:20px;font-weight:800;text-decoration:none">Open ParkQuest</a></td></tr></table>
${gap(12)}
<p class="mute" style="margin:0;text-align:center;color:${c.mute};${FONT};font-size:13px;line-height:19px">On iPhone? <a class="ink" href="${WELCOME_APP_LINK}" style="color:${c.ink};text-decoration:underline">Get the app</a></p>
${gap(24)}
<p class="soft" style="margin:0;color:${c.soft};${FONT};font-size:15px;line-height:22px">${closing}</p>
${gap(20)}${footnote(`${bold(replyLead, 'soft')} ${reply}`)}`,
    }),
    text: [
      title,
      intro,
      `${nationalParks} National Parks · ${parkAreas} Park Areas · ${badges} badges`,
      `Getting started\n\n${WELCOME_STEPS.map(({ lead, body }, i) => `${i + 1}. ${lead} ${body}`).join('\n\n')}`,
      `Open ParkQuest: ${OPEN_LINK}\nOn iPhone? Get the app: ${WELCOME_APP_LINK}`,
      closing,
      `${replyLead} ${reply}`,
      footerText(reason),
    ].join('\n\n'),
  };
}
