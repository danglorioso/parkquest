import { Resend } from 'resend';

interface AdminAlert {
  subject: string;
  reportId: number;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  details?: string | null;
}

// Private inbox — only admins have access, so this is the "admins only"
// channel for these alerts. Never route signup/report alerts through the
// in-app notifications table or a push broadcast; both of those reach
// regular users.
export const REPORTS_EMAIL = 'support@parkquest.me';

/** With an `idempotencyKey`, Resend sends it once a day at most. */
export async function notifyAdmin(alert: AdminAlert, idempotencyKey?: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  await resend.emails.send({
    from: 'ParkQuest Moderation <moderation@parkquest.me>',
    to: REPORTS_EMAIL,
    subject: alert.subject,
    text: [
      `Report #${alert.reportId}`,
      `Reporter: ${alert.reporterId}`,
      `Target: ${alert.targetType} ${alert.targetId}`,
      `Reason: ${alert.reason}`,
      alert.details ? `Details: ${alert.details}` : null,
      '',
      'Review in the admin dashboard: https://www.parkquest.me/admin/reports',
    ].filter(Boolean).join('\n'),
  }, idempotencyKey ? { idempotencyKey } : undefined);
}

interface FeedbackAlert {
  feedbackId: number;
  userId: string;
  category: string;
  page: string | null;
  message: string;
  contactName: string | null;
  contactEmail: string | null;
}

export async function notifyAdminFeedback(alert: FeedbackAlert) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  await resend.emails.send({
    from: 'ParkQuest Feedback <feedback@parkquest.me>',
    to: REPORTS_EMAIL,
    subject: `ParkQuest feedback: ${alert.category}${alert.page ? ` — ${alert.page}` : ''}`,
    text: [
      `Feedback #${alert.feedbackId}`,
      `Category: ${alert.category}`,
      alert.page ? `Page: ${alert.page}` : null,
      `From: ${alert.contactName ?? '(anonymous)'}${alert.contactEmail ? ` <${alert.contactEmail}>` : ''}`,
      `User ID: ${alert.userId}`,
      '',
      alert.message,
    ].filter(Boolean).join('\n'),
  });
}

interface NewUserAlert {
  clerkUserId: string;
  username: string;
  displayName: string | null;
  /** Such as "iPhone". Null when we couldn't tell. */
  place: string | null;
}

export async function notifyAdminNewUser(alert: NewUserAlert) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  await resend.emails.send({
    from: 'ParkQuest <notifications@parkquest.me>',
    to: REPORTS_EMAIL,
    subject: `ParkQuest: new user — @${alert.username}${alert.place ? ` (${alert.place})` : ''}`,
    text: [
      `New signup: @${alert.username}${alert.displayName ? ` (${alert.displayName})` : ''}`,
      `Signed up on: ${alert.place ?? 'not known'}`,
      `Clerk ID: ${alert.clerkUserId}`,
      '',
      `Profile: https://parkquest.me/u/${alert.username}`,
    ].join('\n'),
  });
}

interface HealthCheckAlert { label: string; detail?: string }

interface HealthAlert {
  failing: HealthCheckAlert[];
  stillFailing: HealthCheckAlert[];
  recovered: HealthCheckAlert[];
}

// App health alerts (lib/appHealth.ts). If email itself is what broke, this
// can't send; admins who turned on health push alerts still get those.
/** With an `idempotencyKey`, Resend sends it once a day at most. */
export async function notifyAdminHealth(alert: HealthAlert, idempotencyKey?: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const down = alert.failing.length + alert.stillFailing.length;
  const subject = down
    ? `ParkQuest: ${down} health check${down === 1 ? ' is' : 's are'} failing`
    : 'ParkQuest: health checks are back to normal';
  const list = (checks: HealthCheckAlert[]) =>
    checks.map((c) => `- ${c.label}${c.detail ? `\n  ${c.detail}` : ''}`).join('\n');
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });

  const resend = new Resend(apiKey);
  await resend.emails.send({
    from: 'ParkQuest <notifications@parkquest.me>',
    to: REPORTS_EMAIL,
    subject,
    text: [
      alert.failing.length ? `Failing now:\n${list(alert.failing)}\n` : null,
      alert.stillFailing.length ? `Still failing (daily reminder):\n${list(alert.stillFailing)}\n` : null,
      alert.recovered.length ? `Back to normal:\n${list(alert.recovered)}\n` : null,
      `Checked ${when} Eastern.`,
      'App health in the admin dashboard: https://parkquest.me/admin',
    ].filter(Boolean).join('\n'),
  }, idempotencyKey ? { idempotencyKey } : undefined);
}

interface UsageAlert { service: string; label: string; amount: string; text: string; detail?: string; level: number }

/** Plan limits heading for trouble (lib/usageAlerts.ts). True once Resend accepts it. */
export async function notifyAdminUsage(alerts: UsageAlert[]): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const names = [...new Set(alerts.map(a => a.service.replace(/ \(.*/, '')))].join(', ');
  const worst = Math.max(...alerts.map(a => a.level));
  const subject = worst >= 3 ? `ParkQuest: plan limit reached (${names})`
    : worst === 2 ? `ParkQuest: on pace to pass a plan limit (${names})`
    : `ParkQuest: getting close to a plan limit (${names})`;

  const { error } = await new Resend(apiKey).emails.send({
    from: 'ParkQuest <notifications@parkquest.me>',
    to: REPORTS_EMAIL,
    subject,
    text: [
      ...alerts.map(a => `${[`${a.service}: ${a.label}`, `${a.amount}. ${a.text}.`, a.detail].filter(Boolean).join('\n')}\n`),
      'Each limit is emailed once per billing cycle, and again only if it gets worse.',
      'Usage and limits in the admin dashboard: https://parkquest.me/admin',
    ].join('\n'),
  });
  if (error) console.error('Usage alert email failed:', error);
  return !error;
}
