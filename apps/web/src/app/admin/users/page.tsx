import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { ACTIVE_DAYS, NEW_DAYS, STATUS, getAdminUsers, type UserStatus } from '@/lib/adminUsers';
import {
  AdminPageHeader, Panel, StatTile, StatStrip, Comparison, Pie, fmt, rangeSince,
} from '@/components/admin/kit';
import { UsersList, UsersRange } from './UsersList';
import { SIGNUP_PLATFORMS, SIGNUP_PLATFORM_LABEL, type SignupPlatform } from '@parkquest/types';
import { getAdminAlertSettings } from '@/lib/adminAlerts';
import { getAppSetting } from '@/lib/appSettings';
import { SignupAlertsPanel } from '@/components/admin/SignupAlertsPanel';

// v2.1 redesign admin Users (session 42): the list first
// (UsersList), where clicking a row opens the person (/admin/users/[username]),
// then the stats and the sign-in and sign-up pies.

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage({ searchParams }: {
  searchParams: Promise<{ range?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);

  const [d, pushAlerts, emailSignups] = await Promise.all([
    getAdminUsers(range),
    getAdminAlertSettings(admin.id).catch(() => ({ push_signups: false, push_health: false })),
    getAppSetting('email_signups'),
  ]);
  const b = d.bounds;
  const all = d.users;
  const count = (status: UserStatus) => all.filter(u => u.status === status).length;

  const signIns = { apple: 0, google: 0, email: 0 };
  for (const u of all) if (u.sign_in) signIns[u.sign_in]++;
  const noRecord = all.filter(u => !u.sign_in).length;

  // Where accounts were made, recorded from Dec 19, 2026 on.
  const platforms = Object.fromEntries(SIGNUP_PLATFORMS.map(p => [p, 0])) as Record<SignupPlatform, number>;
  for (const u of all) if (u.signup_platform && u.signup_platform in platforms) platforms[u.signup_platform]++;
  const notRecorded = all.filter(u => !u.signup_platform).length;

  return (
    <>
      <AdminPageHeader
        title="Users"
        subtitle={<>{fmt(all.length)} members · New means joined in the last {NEW_DAYS} days, Dormant means nothing in {ACTIVE_DAYS} days</>}
        actions={<UsersRange value={range} />}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <UsersList users={all} statuses={STATUS} thisYear={b.end.slice(0, 4)} />

        <StatStrip>
          <StatTile label="Members" value={fmt(all.length)}
            compare={<Comparison cur={d.joined.cur} prev={d.joined.prev} priorLabel={b.priorLabel} plus fallback={rangeSince(b)} />} />
          <StatTile label={`Active ${b.during}`} value={fmt(d.active.cur)}
            compare={<Comparison cur={d.active.cur} prev={d.active.prev} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
          <StatTile label="New" value={fmt(count('new'))} href={`/admin/users?range=${range}&status=new`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Joined in the last {NEW_DAYS} days</div>} />
          <StatTile label="Dormant" value={fmt(count('dormant'))} href={`/admin/users?range=${range}&status=dormant`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{all.length ? Math.round((count('dormant') / all.length) * 100) : 0}% of members</div>} />
          <StatTile label="Private" value={fmt(all.filter(u => u.private).length)} href={`/admin/users?range=${range}&status=private`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Private profiles</div>} />
          <StatTile label="Suspended" value={fmt(count('suspended'))} href={`/admin/users?range=${range}&status=suspended`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{d.clerk === 'ok' ? 'Banned in Clerk' : 'Unknown: no Clerk data'}</div>} />
        </StatStrip>

        <div>
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <Panel title={<span className="block min-h-[2lh] md:min-h-0">How people sign in</span>} style={{ padding: 'clamp(14px, 2vw, 20px)' }}>
              <Pie label="How people sign in" parts={[
                { label: 'Apple', value: signIns.apple },
                { label: 'Google', value: signIns.google },
                { label: 'Email', value: signIns.email },
                ...(noRecord && d.clerk === 'ok' ? [{ label: 'No record', value: noRecord, muted: true }] : []),
              ]} />
            </Panel>
            <Panel title={<span className="block min-h-[2lh] md:min-h-0">Where they signed up</span>} style={{ padding: 'clamp(14px, 2vw, 20px)' }}>
              <Pie label="Where people signed up" parts={[
                ...SIGNUP_PLATFORMS.filter(p => platforms[p] > 0 || p === 'iphone' || p === 'ipad' || p === 'web')
                  .map(p => ({ label: SIGNUP_PLATFORM_LABEL[p], value: platforms[p] })),
                ...(notRecorded ? [{ label: 'Not recorded', value: notRecorded, muted: true }] : []),
              ]} />
            </Panel>
          </div>
          <p style={{ margin: '8px 2px 0', fontSize: 12.5, color: 'var(--ink-mute)' }}>
            {d.clerk === 'down' && 'Clerk didn’t answer, so sign-in methods, emails, and suspensions are missing. '}
            {d.clerk === 'mismatch' && 'Clerk doesn’t know most of these people, so this is probably the development Clerk instance. Sign-in methods, emails, and suspensions are missing. '}
            Where they signed up is recorded from Dec 19, 2026, on each new account’s first visit.{platforms.ios > 0 && ' iOS app means a build older than 2.1, which doesn’t say iPhone or iPad.'}
          </p>
        </div>

        <SignupAlertsPanel initial={{ email_signups: emailSignups, push_signups: pushAlerts.push_signups }} />
      </div>
    </>
  );
}
