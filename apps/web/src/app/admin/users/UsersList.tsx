'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Lock, Search, ShieldCheck } from 'lucide-react';
import type { AdminUser, UserStatus } from '@/lib/adminUsers';
import type { AdminRange } from '@/lib/adminRange';
import { Chips, Meter, Panel, PersonAvatar, RangeControl, StatusPill, ago, dayLabel, etDay, type PillTone } from '@/components/admin/kit';
import { useColumnWidths, type Column } from '@/components/admin/useColumnWidths';
import { Pagination } from '../Pagination';
import { SIGNUP_PLATFORM_LABEL } from '@parkquest/types';

// The Users page's status chips, search, and table. The page already loads
// everyone, so it all filters here as you type; the address keeps up, so a
// search can be reloaded or shared.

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

const COLS = 'grid-cols-[1fr_auto] md:grid-cols-[var(--cols)]';
const COLUMNS: Column[] = [
  { key: 'person', width: { min: 160, share: 1.6 } },
  { key: 'signin', width: 112 },
  { key: 'joined', width: 88 },
  { key: 'parks', width: { min: 100, share: 1 } },
  { key: 'posts', width: 56 },
  { key: 'active', width: 96 },
  { key: 'status', width: 92 },
];

/** The page's params with some changed; undefined or empty drops one. */
function withParams(sp: URLSearchParams, over: Record<string, string | undefined>) {
  const p = new URLSearchParams(sp);
  for (const [k, v] of Object.entries(over)) {
    if (v) p.set(k, v);
    else p.delete(k);
  }
  return p.toString();
}

/** The range control, keeping the search and filters. */
export function UsersRange({ value }: { value: AdminRange }) {
  const rest = withParams(new URLSearchParams(useSearchParams()), { range: undefined });
  return <RangeControl value={value} basePath="/admin/users" query={rest && `&${rest}`} />;
}

export function UsersList({ users, statuses, thisYear }: {
  users: AdminUser[];
  statuses: Record<UserStatus, { label: string; tone: PillTone }>;
  /** Join dates from other years show the year. */
  thisYear: string;
}) {
  const sp = new URLSearchParams(useSearchParams());
  const urlQ = sp.get('q') ?? '';
  const status: Filter = FILTERS.find(f => f === sp.get('status')) ?? 'all';
  const sort: Sort = SORTS.find(s => s === sp.get('sort')) ?? 'joined';
  const [q, setQ] = useState(urlQ);
  const cols = useColumnWidths('pq-admin-users-columns', COLUMNS);

  // The address follows the box a moment after you stop typing, and the box
  // follows the address when a link changes it.
  const written = useRef(urlQ);
  useEffect(() => {
    if (urlQ === written.current) return;
    written.current = urlQ;
    setQ(urlQ);
  }, [urlQ]);
  useEffect(() => {
    if (q.trim() === written.current) return;
    const t = setTimeout(() => {
      written.current = q.trim();
      const s = withParams(new URLSearchParams(window.location.search), { q: q.trim(), page: undefined });
      window.history.replaceState(null, '', `${window.location.pathname}${s && `?${s}`}`);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = (over: Record<string, string | undefined>) => {
    const s = withParams(sp, { q: q.trim(), ...over });
    return s && `?${s}`;
  };
  // A new search starts at its first page.
  const page = q.trim() === urlQ ? Math.max(1, Number(sp.get('page')) || 1) : 1;
  const needle = q.trim().toLowerCase().replace(/^@/, '');
  const count = (f: Filter) => users.filter(u => matches(u, f)).length;
  const list = users
    .filter(u => matches(u, status) && (!needle || [u.username, u.display_name, u.email].some(v => v?.toLowerCase().includes(needle))))
    .sort(SORT_FN[sort]);
  const pageRows = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const maxParks = Math.max(1, ...users.map(u => u.national_parks));

  const sortHead = (k: Sort, label: string) => (
    <Link href={`/admin/users${params({ sort: k === 'joined' ? undefined : k, page: undefined })}`} scroll={false}
      style={{ color: sort === k ? 'var(--ink)' : 'var(--ink-mute)', fontWeight: sort === k ? 700 : 600, textDecoration: 'none' }}>
      {label}{sort === k ? ' ↓' : ''}
    </Link>
  );

  return (
    <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <Chips
            label="Status"
            items={FILTERS.filter(f => f !== 'deleted' || count('deleted') > 0).map(f => ({
              key: f, label: FILTER_LABEL[f], count: count(f), on: f === status,
              href: `/admin/users${params({ status: f === 'all' ? undefined : f, page: undefined })}`,
            }))}
          />
          {cols.changed && (
            <button type="button" onClick={cols.reset} className="hidden hover:underline md:block" style={{ marginLeft: 'auto', padding: 0, border: 0, background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)' }}>
              Reset columns
            </button>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 36, borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', minWidth: 220 }}>
            <Search style={{ width: 15, height: 15, color: 'var(--ink-mute)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Name, @handle, or email" aria-label="Search people" autoComplete="off" spellCheck={false}
              style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: 'var(--ink)' }} />
          </label>
        </div>

        {/* The rows carry the side padding, so their highlight and lines reach past the text on both sides. */}
        <Panel style={{ padding: '6px 8px 14px' }}>
          <style>{`
            .pq-col-handle { display: none; position: absolute; top: -10px; bottom: -10px; right: -14px; width: 13px; cursor: col-resize; touch-action: none; outline: none }
            .pq-col-handle::after { content: ''; position: absolute; left: 6px; top: 9px; bottom: 9px; width: 1px; background: var(--hairline) }
            .pq-col-handle:hover::after, .pq-col-handle:active::after, .pq-col-handle:focus-visible::after { width: 2px; background: var(--primary) }
            @media (min-width: 768px) { .pq-col-handle { display: block } }
          `}</style>
          <div style={{ overflowX: 'auto' }}>
          <div ref={cols.ref} className={cols.className} style={cols.style}>
          <div className={`grid ${COLS} gap-x-4`} style={{ fontSize: 12.5, padding: '10px 16px', borderBottom: '0.5px solid var(--hairline)', color: 'var(--ink-mute)', fontWeight: 600 }}>
            <span data-col="person" style={{ position: 'relative' }}>Person{cols.handle('person', 'Person')}</span>
            <span data-col="signin" className="hidden md:block" style={{ position: 'relative' }}>Sign-in{cols.handle('signin', 'Sign-in')}</span>
            <span data-col="joined" className="hidden md:block" style={{ position: 'relative', whiteSpace: 'nowrap' }}>{sortHead('joined', 'Joined')}{cols.handle('joined', 'Joined')}</span>
            <span data-col="parks" className="hidden md:block" style={{ position: 'relative', whiteSpace: 'nowrap' }}>{sortHead('parks', 'National Parks')}{cols.handle('parks', 'National Parks')}</span>
            <span data-col="posts" className="hidden md:block" style={{ position: 'relative', whiteSpace: 'nowrap' }}>{sortHead('posts', 'Posts')}{cols.handle('posts', 'Posts')}</span>
            <span data-col="active" className="hidden md:block" style={{ position: 'relative', whiteSpace: 'nowrap' }}>{sortHead('active', 'Last active')}{cols.handle('active', 'Last active')}</span>
            <span data-col="status" style={{ textAlign: 'right' }}>Status</span>
          </div>
          {pageRows.length === 0 && (
            <p style={{ margin: 0, padding: '22px 16px 8px', fontSize: 14, color: 'var(--ink-mute)' }}>No one matches.</p>
          )}
          {pageRows.map(u => (
            <Link
              key={u.clerk_user_id}
              href={`/admin/users/${encodeURIComponent(u.username)}`}
              className={`pq-admin-row grid ${COLS} gap-x-4`}
              style={{ alignItems: 'center', padding: '10px 16px', borderBottom: '0.5px solid var(--hairline-soft)', textDecoration: 'none', color: 'inherit', opacity: u.deleted ? 0.5 : 1 }}
            >
              <span data-col="person" style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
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
              <span data-col="signin" className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {[u.sign_in && SIGN_IN_LABEL[u.sign_in], u.signup_platform && SIGNUP_PLATFORM_LABEL[u.signup_platform]].filter(Boolean).join(' · ') || '—'}
              </span>
              <span data-col="joined" className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{dayLabel(etDay(u.created_at), etDay(u.created_at).slice(0, 4) !== thisYear)}</span>
              <span data-col="parks" className="hidden md:flex" style={{ alignItems: 'center', gap: 9, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--ink)', width: 22, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{u.national_parks}</span>
                <Meter value={u.national_parks} max={maxParks} />
                {u.park_areas > 0 && <span style={{ fontSize: 12, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>+{u.park_areas}</span>}
              </span>
              <span data-col="posts" className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{u.posts}</span>
              <span suppressHydrationWarning data-col="active" className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.last_active ? ago(u.last_active) : 'Never'}</span>
              <span style={{ textAlign: 'right' }}><StatusPill tone={statuses[u.status].tone}>{statuses[u.status].label}</StatusPill></span>
            </Link>
          ))}
          </div>
          </div>
          {list.length > PAGE_SIZE && (
            <div style={{ margin: '12px 16px 0' }}>
              <Pagination page={page} hasMore={page * PAGE_SIZE < list.length} basePath="/admin/users" extraParams={params({ page: undefined }).replace(/^\?/, '&')} />
            </div>
          )}
        </Panel>
    </>
  );
}
