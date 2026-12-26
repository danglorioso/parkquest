import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Lock, Search, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { ACTIVE_DAYS, NEW_DAYS, STATUS, getAdminUsers, type AdminUser } from '@/lib/adminUsers';
import {
  AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, Pie, StatusPill, PersonAvatar, Meter,
  ago, dayLabel, fmt, rangeSince } from '@/components/admin/kit';
import { Pagination } from '../Pagination';
import { SIGNUP_PLATFORMS, SIGNUP_PLATFORM_LABEL, type SignupPlatform } from '@parkquest/types';
import { getAdminAlertSettings } from '@/lib/adminAlerts';
import { getAppSetting } from '@/lib/appSettings';
import { SignupAlertsPanel } from '@/components/admin/SignupAlertsPanel';

// v2.1 redesign admin Users (session 42): sign-in and sign-up pies, status chips, and
// a table where clicking a row opens the person (/admin/users/[username]).

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

const FILTERS = ['all', 'new', 'active', 'dormant', 'private', 'suspended', 'deleted'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  all: 'All', new: 'New', active: 'Active', dormant: 'Dormant', private: 'Private', suspended: 'Suspended', deleted: 'Deleted',
};

const SORTS = ['joined', 'parks', 'posts', 'active'] as const;
type Sort = (typeof SORTS)[number];

function matches(u: AdminUser, f: Filter) {
  if (f === 'all') return true;
  if (f === 'private') return u.private;
  return u.status === f;
}

const SORT_FN: Record<Sort, (a: AdminUser, b: AdminUser) => number> = {
  joined: (a, b) => b.created_at.localeCompare(a.created_at),
  parks: (a, b) => b.national_parks + b.park_areas - (a.national_parks + a.park_areas) || b.created_at.localeCompare(a.created_at),
  posts: (a, b) => b.posts - a.posts || b.created_at.localeCompare(a.created_at),
  active: (a, b) => (b.last_active ?? '').localeCompare(a.last_active ?? ''),
};

const SIGN_IN_LABEL = { apple: 'Apple', google: 'Google', email: 'Email' } as const;

const COLS = 'grid-cols-[1fr_auto] md:grid-cols-[minmax(0,1.6fr)_70px_96px_minmax(0,1fr)_56px_96px_92px]';

export default async function AdminUsersPage({ searchParams }: {
  searchParams: Promise<{ range?: string; status?: string; sort?: string; q?: string; page?: string }>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const status: Filter = (FILTERS as readonly string[]).includes(sp.status ?? '') ? (sp.status as Filter) : 'all';
  const sort: Sort = (SORTS as readonly string[]).includes(sp.sort ?? '') ? (sp.sort as Sort) : 'joined';
  const q = (sp.q ?? '').trim().toLowerCase().replace(/^@/, '');
  const page = Math.max(1, Number(sp.page) || 1);

  const [d, pushAlerts, emailSignups] = await Promise.all([
    getAdminUsers(range),
    getAdminAlertSettings(admin.id).catch(() => ({ push_signups: false, push_health: false })),
    getAppSetting('email_signups'),
  ]);
  const b = d.bounds;
  const all = d.users;
  const count = (f: Filter) => all.filter(u => matches(u, f)).length;

  const searched = q
    ? all.filter(u => u.username.toLowerCase().includes(q) || (u.display_name ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q))
    : all;
  const list = searched.filter(u => matches(u, status)).sort(SORT_FN[sort]);
  const pageRows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const maxParks = Math.max(1, ...all.map(u => u.national_parks));

  const params = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { range, status: status === 'all' ? undefined : status, sort: sort === 'joined' ? undefined : sort, q: sp.q?.trim() || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  const signIns = { apple: 0, google: 0, email: 0 };
  for (const u of all) if (u.sign_in) signIns[u.sign_in]++;
  const noRecord = all.filter(u => !u.sign_in).length;

  // Where accounts were made, recorded from Dec 19, 2026 on.
  const platforms = Object.fromEntries(SIGNUP_PLATFORMS.map(p => [p, 0])) as Record<SignupPlatform, number>;
  for (const u of all) if (u.signup_platform && u.signup_platform in platforms) platforms[u.signup_platform]++;
  const notRecorded = all.filter(u => !u.signup_platform).length;

  const SortHead = ({ k, children, align = 'left' }: { k: Sort; children: React.ReactNode; align?: 'left' | 'right' }) => (
    <Link href={`/admin/users${params({ sort: k === 'joined' ? undefined : k, page: undefined })}`} scroll={false}
      style={{ color: sort === k ? 'var(--ink)' : 'var(--ink-mute)', fontWeight: sort === k ? 700 : 600, textDecoration: 'none', textAlign: align }}>
      {children}{sort === k ? ' ↓' : ''}
    </Link>
  );

  return (
    <>
      <AdminPageHeader
        title="Users"
        subtitle={<>{fmt(all.length)} members · New means joined in the last {NEW_DAYS} days, Dormant means nothing in {ACTIVE_DAYS} days</>}
        actions={<RangeControl value={range} basePath="/admin/users" query={params({ range: undefined }).replace(/^\?/, '&')} />}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="Members" value={fmt(all.length)}
            compare={<Comparison cur={d.joined.cur} prev={d.joined.prev} priorLabel={b.priorLabel} plus fallback={rangeSince(b)} />} />
          <StatTile label={`Active ${b.during}`} value={fmt(d.active.cur)}
            compare={<Comparison cur={d.active.cur} prev={d.active.prev} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
          <StatTile label="New" value={fmt(count('new'))} href={`/admin/users${params({ status: 'new', page: undefined })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Joined in the last {NEW_DAYS} days</div>} />
          <StatTile label="Dormant" value={fmt(count('dormant'))} href={`/admin/users${params({ status: 'dormant', page: undefined })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{all.length ? Math.round((count('dormant') / all.length) * 100) : 0}% of members</div>} />
          <StatTile label="Private" value={fmt(count('private'))} href={`/admin/users${params({ status: 'private', page: undefined })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Private profiles</div>} />
          <StatTile label="Suspended" value={fmt(count('suspended'))} href={`/admin/users${params({ status: 'suspended', page: undefined })}`}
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <Chips
            label="Status"
            items={FILTERS.filter(f => f !== 'deleted' || count('deleted') > 0).map(f => ({
              key: f, label: FILTER_LABEL[f], count: count(f), on: f === status,
              href: `/admin/users${params({ status: f === 'all' ? undefined : f, page: undefined })}`,
            }))}
          />
          <form action="/admin/users" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 36, borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', minWidth: 220 }}>
            <Search style={{ width: 15, height: 15, color: 'var(--ink-mute)' }} />
            <input name="q" defaultValue={sp.q ?? ''} placeholder="Name, @handle or email" aria-label="Search people"
              style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: 'var(--ink)' }} />
            <input type="hidden" name="range" value={range} />
            {status !== 'all' && <input type="hidden" name="status" value={status} />}
            {sort !== 'joined' && <input type="hidden" name="sort" value={sort} />}
          </form>
        </div>

        <Panel style={{ padding: '6px 20px 14px' }}>
          <div className={`grid ${COLS} gap-x-4`} style={{ fontSize: 12.5, padding: '10px 0', borderBottom: '0.5px solid var(--hairline)', color: 'var(--ink-mute)', fontWeight: 600 }}>
            <span>Person</span>
            <span className="hidden md:block">Sign-in</span>
            <span className="hidden md:block"><SortHead k="joined">Joined</SortHead></span>
            <span className="hidden md:block"><SortHead k="parks">National Parks</SortHead></span>
            <span className="hidden md:block"><SortHead k="posts">Posts</SortHead></span>
            <span className="hidden md:block"><SortHead k="active">Last active</SortHead></span>
            <span style={{ textAlign: 'right' }}>Status</span>
          </div>
          {pageRows.length === 0 && (
            <p style={{ margin: 0, padding: '22px 0 8px', fontSize: 14, color: 'var(--ink-mute)' }}>No one matches.</p>
          )}
          {pageRows.map(u => (
            <Link
              key={u.clerk_user_id}
              href={`/admin/users/${encodeURIComponent(u.username)}`}
              className={`pq-admin-row grid ${COLS} gap-x-4`}
              style={{ alignItems: 'center', padding: '10px 0', borderBottom: '0.5px solid var(--hairline-soft)', textDecoration: 'none', color: 'inherit', opacity: u.deleted ? 0.5 : 1 }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                <PersonAvatar url={u.avatar_url} name={u.display_name ?? u.username} size={34} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 14, fontWeight: 650, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: u.deleted ? 'line-through' : 'none' }}>
                    {u.display_name ?? u.username}
                    {u.is_admin && <ShieldCheck aria-label="Admin" style={{ width: 13, height: 13, color: 'var(--admin-gold)', flexShrink: 0 }} />}
                    {u.private && <Lock aria-label="Private profile" style={{ width: 12, height: 12, color: 'var(--ink-mute)', flexShrink: 0 }} />}
                  </span>
                  <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    @{u.username}{u.email ? ` · ${u.email}` : ''}
                  </span>
                </span>
              </span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {[u.sign_in && SIGN_IN_LABEL[u.sign_in], u.signup_platform && SIGNUP_PLATFORM_LABEL[u.signup_platform]].filter(Boolean).join(' · ') || '—'}
              </span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>{dayLabel(u.created_at.slice(0, 10), u.created_at.slice(0, 4) !== b.end.slice(0, 4))}</span>
              <span className="hidden md:flex" style={{ alignItems: 'center', gap: 9, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--ink)', width: 22, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{u.national_parks}</span>
                <Meter value={u.national_parks} max={maxParks} />
                {u.park_areas > 0 && <span style={{ fontSize: 12, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>+{u.park_areas}</span>}
              </span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{u.posts}</span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>{u.last_active ? ago(u.last_active) : 'Never'}</span>
              <span style={{ textAlign: 'right' }}><StatusPill tone={STATUS[u.status].tone}>{STATUS[u.status].label}</StatusPill></span>
            </Link>
          ))}
          {list.length > PAGE_SIZE && (
            <div style={{ marginTop: 12 }}>
              <Pagination page={page} hasMore={page * PAGE_SIZE < list.length} basePath="/admin/users" extraParams={params({ page: undefined }).replace(/^\?/, '&')} />
            </div>
          )}
        </Panel>

        <SignupAlertsPanel initial={{ email_signups: emailSignups, push_signups: pushAlerts.push_signups }} />
      </div>
    </>
  );
}
