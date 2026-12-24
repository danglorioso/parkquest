import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { getPerson, STATUS, type PersonDetail } from '@/lib/adminUsers';
import { getPersonActivity } from '@/lib/adminActivity';
import { ActivityDays } from '@/components/admin/ActivityRows';
import { YearCalendar } from '@/components/admin/DashboardCharts';
import { Panel, StatTile, StatStrip, StatusPill, PersonAvatar, ago, dayLabel, fmt } from '@/components/admin/kit';
import { UserActionsMenu } from '../UserActionsMenu';

// v2.1 redesign admin person page (session 42): everything about one member in
// one place, opened from a Users row, ⌘K or a name in Activity.

export const dynamic = 'force-dynamic';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SIGN_IN = { apple: 'Apple', google: 'Google', email: 'email' } as const;

function visitDate(v: PersonDetail['visits'][number]) {
  if (!v.visited) return 'No date';
  const [y, m] = v.visited.split('-').map(Number);
  if (v.precision === 'year') return String(y);
  if (!v.exact) return `${MONTHS[m - 1]} ${y}`;
  return dayLabel(v.visited, true);
}

const VISIBILITY: Record<string, string> = { public: 'Public', friends: 'Friends', private: 'Private' };

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderTop: '0.5px solid var(--hairline-soft)', fontSize: 13.5 }}>
      <span style={{ color: 'var(--ink-mute)' }}>{label}</span>
      <span style={{ color: 'var(--ink)', fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  );
}

export default async function AdminPersonPage({ params }: { params: Promise<{ username: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const { username } = await params;
  const p = await getPerson(decodeURIComponent(username));
  if (!p) notFound();
  const u = p.user;
  const c = p.counts;
  const events = await getPersonActivity(u.clerk_user_id);
  const today = p.activeDays.at(-1)?.day ?? new Date().toISOString().slice(0, 10);

  return (
    <>
      <Link href="/admin/users" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, color: 'var(--ink-mute)', textDecoration: 'none', marginBottom: 14 }}>
        <ArrowLeft style={{ width: 15, height: 15 }} /> Users
      </Link>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18, marginBottom: 22 }}>
        <PersonAvatar url={u.avatar_url} name={u.display_name ?? u.username} size={68} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 9 }}>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink)', lineHeight: 1.15 }}>{u.display_name ?? u.username}</h1>
            <StatusPill tone={STATUS[u.status].tone}>{STATUS[u.status].label}</StatusPill>
            {u.private && <StatusPill tone="plain"><Lock style={{ width: 11, height: 11 }} /> Private</StatusPill>}
            {u.is_admin && <StatusPill tone="warn"><ShieldCheck style={{ width: 12, height: 12 }} /> Admin</StatusPill>}
          </div>
          <p style={{ margin: '5px 0 0', fontSize: 14, color: 'var(--ink-mute)', lineHeight: 1.5 }}>
            @{u.username} · Joined {dayLabel(u.created_at.slice(0, 10), true)}
            {u.sign_in && <> · Signs in with {SIGN_IN[u.sign_in]}</>}
            {u.last_active && <> · Last active {ago(u.last_active)}</>}
          </p>
          {p.bio && <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--ink-soft)', maxWidth: 640 }}>{p.bio}</p>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!u.deleted && (
            <a href={`/u/${encodeURIComponent(u.username)}`} target="_blank" rel="noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 13px', borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', color: 'var(--ink-soft)', fontSize: 13.5, fontWeight: 600, textDecoration: 'none' }}>
              Profile <ExternalLink style={{ width: 14, height: 14 }} />
            </a>
          )}
          {!u.deleted && p.clerkOk && <UserActionsMenu userId={u.clerk_user_id} username={u.username} banned={u.banned} afterDelete="/admin/users" />}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="National Parks" value={fmt(u.national_parks)} />
          <StatTile label="Park areas" value={fmt(u.park_areas)} />
          <StatTile label="Posts" value={fmt(u.posts)} />
          <StatTile label="Friends" value={fmt(c.friends)} compare={c.pending ? <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{c.pending} pending</div> : undefined} />
          <StatTile label="Badges" value={fmt(c.badges)} />
          <StatTile label="Reported" value={fmt(c.reports_against)} href={c.reports_against ? '/admin/reports' : undefined}
            compare={<div style={{ fontSize: 12.5, fontWeight: c.open_reports_against ? 650 : 500, color: c.open_reports_against ? 'var(--destructive)' : 'var(--ink-mute)' }}>{c.open_reports_against ? `${c.open_reports_against} open` : 'None open'}</div>} />
        </StatStrip>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel title="Activity" sub="What they did and what others did to them, newest first. Times are Eastern.">
            {events.length ? <ActivityDays events={events} today={today} /> : <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing yet.</p>}
          </Panel>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
            <Panel title="Account">
              <div style={{ marginTop: -7 }}>
                <Fact label="Email" value={u.email ?? (p.clerkOk ? '—' : 'No Clerk data')} />
                <Fact label="Signs in with" value={u.sign_in ? SIGN_IN[u.sign_in].replace(/^e/, 'E') : '—'} />
                <Fact label="Last signed in" value={u.last_signed_in_at ? ago(u.last_signed_in_at) : '—'} />
                <Fact label="Suspended" value={u.banned ? 'Yes' : 'No'} />
                <Fact label="Profile" value={u.private ? 'Private' : 'Public'} />
                <Fact label="Account ID" value={<span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 500 }}>{u.clerk_user_id}</span>} />
              </div>
            </Panel>
            <Panel title="Social">
              <div style={{ marginTop: -7 }}>
                <Fact label="Likes given" value={fmt(c.likes_given)} />
                <Fact label="Likes received" value={fmt(c.likes_received)} />
                <Fact label="Comments" value={fmt(c.comments)} />
                <Fact label="Bucket list" value={fmt(c.bucket)} />
                <Fact label="Reports they made" value={fmt(c.reports_made)} />
                <Fact label="Blocked by" value={c.blocked_by ? `${c.blocked_by} ${c.blocked_by === 1 ? 'person' : 'people'}` : 'No one'} />
              </div>
            </Panel>
            <Panel title={`Friends · ${fmt(c.friends)}`}>
              {p.friends.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {p.friends.map(f => (
                    <Link key={f.username} href={`/admin/users/${encodeURIComponent(f.username)}`} className="pq-admin-person" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none', color: 'var(--ink-soft)', fontSize: 13.5, minWidth: 0 }}>
                      <PersonAvatar url={f.avatar_url} name={f.display_name ?? f.username} size={26} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.display_name ?? f.username} <span style={{ color: 'var(--ink-mute)' }}>@{f.username}</span></span>
                    </Link>
                  ))}
                </div>
              ) : <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No friends yet.</p>}
            </Panel>
            <Panel title={`Badges · ${fmt(c.badges)}`}>
              {p.badges.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {p.badges.map(bd => (
                    <span key={bd.name} title={`Earned ${dayLabel(bd.earned_at.slice(0, 10), true)}`} style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-soft)', padding: '3px 9px', borderRadius: 999, background: 'var(--surface-alt)' }}>{bd.name}</span>
                  ))}
                </div>
              ) : <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>None yet.</p>}
            </Panel>
          </div>
        </div>

        <Panel title="Active days" sub="Days they did anything or opened the app, Eastern time.">
          <YearCalendar days={p.activeDays} noun={['thing', 'things']} idle="Hover a day for what they did" />
        </Panel>

        <Panel title={`Posts · ${fmt(u.posts)}`} action={u.posts > 12 ? <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>Latest 12</span> : undefined}>
          {p.posts.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {p.posts.map(po => (
                <Link key={po.id} href={`/p/${po.id}`} style={{ display: 'block', textDecoration: 'none', minWidth: 0 }}>
                  <div style={{ aspectRatio: '1', borderRadius: 10, overflow: 'hidden', background: 'var(--surface-alt)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: po.photo ? 0 : 10 }}>
                    {po.photo
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={po.photo} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical' }}>{po.caption || 'No photo'}</span>}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{po.park ?? 'No park'}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-mute)' }}>{dayLabel(po.created_at.slice(0, 10))} · {po.likes} {po.likes === 1 ? 'like' : 'likes'} · {po.comments} {po.comments === 1 ? 'comment' : 'comments'}</div>
                </Link>
              ))}
            </div>
          ) : <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No posts.</p>}
        </Panel>

        <Panel title="Visits" action={p.visits.length === 30 ? <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>Latest 30</span> : undefined}>
          {p.visits.length ? (
            <div>
              {p.visits.map((v, i) => (
                <div key={v.id} className="grid grid-cols-[1fr_auto] gap-x-4 md:grid-cols-[minmax(0,1fr)_140px_80px_60px]" style={{ alignItems: 'baseline', padding: '8px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', fontSize: 13.5 }}>
                  <Link href={`/admin/parks?edit=${v.park_code}`} className="pq-admin-person" style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.park}</Link>
                  <span style={{ color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>{visitDate(v)}</span>
                  <span className="hidden md:block" style={{ color: 'var(--ink-mute)' }}>{VISIBILITY[v.visibility ?? 'private'] ?? v.visibility}</span>
                  <span className="hidden md:block" style={{ color: 'var(--ink-mute)', textAlign: 'right' }}>{v.rating != null ? `${v.rating}★` : ''}</span>
                </div>
              ))}
            </div>
          ) : <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No visits logged.</p>}
        </Panel>
      </div>
    </>
  );
}
