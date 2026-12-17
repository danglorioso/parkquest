import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Search } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { getAdminParks, type AdminPark } from '@/lib/adminParks';
import { fullStateName } from '@/lib/stateNames';
import { npsSized } from '@/components/explore/format';
import {
  AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, Meter, Dots, dayLabel, fmt,
} from '@/components/admin/kit';
import { ParkEditDialog, ParksHeaderActions, SyncBanner } from './ParkDialogs';

// v3 redesign admin Parks (session 43). The old accordions are gone: NPS
// sync is a banner, Add park and Change log are header buttons, and the
// stamp glyph lives in each park's editor (a row opens it).

export const dynamic = 'force-dynamic';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'np', label: 'National Parks' },
  { key: 'areas', label: 'Park areas' },
  { key: 'custom', label: 'Custom stamp' },
  { key: 'never', label: 'Never visited' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];

const SORTS = ['visits', 'posts', 'rating', 'return', 'name'] as const;
type Sort = (typeof SORTS)[number];

const MATCH: Record<Filter, (p: AdminPark) => boolean> = {
  all: () => true,
  np: p => p.is_national_park,
  areas: p => !p.is_national_park,
  custom: p => p.custom_stamp || p.full_stamp,
  never: p => p.visits === 0,
};

const SORT_FN: Record<Sort, (a: AdminPark, b: AdminPark) => number> = {
  visits: (a, b) => b.visits - a.visits || b.bucket - a.bucket || a.name.localeCompare(b.name),
  posts: (a, b) => b.posts - a.posts || b.visits - a.visits,
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.visits - a.visits,
  return: (a, b) => (b.would_return ?? -1) - (a.would_return ?? -1) || b.answered - a.answered,
  name: (a, b) => a.name.localeCompare(b.name),
};

/** "National Park · Utah", "National Monument · Arizona, New Mexico". */
function placeLine(p: AdminPark) {
  const kind = p.designation || (p.is_national_park ? 'National Park' : 'Park area');
  const states = p.states.split(',').map(s => s.trim()).filter(Boolean);
  const where = states.length > 3 ? `${states.length} states` : states.map(s => fullStateName(s)).join(', ');
  return where ? `${kind} · ${where}` : kind;
}

const COLS = 'grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_48px_56px_62px_62px_minmax(0,0.9fr)_64px]';

export default async function AdminParksPage({ searchParams }: {
  searchParams: Promise<{ range?: string; filter?: string; sort?: string; q?: string; edit?: string }>;
}) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const filter: Filter = FILTERS.some(f => f.key === sp.filter) ? (sp.filter as Filter) : 'all';
  const sort: Sort = (SORTS as readonly string[]).includes(sp.sort ?? '') ? (sp.sort as Sort) : 'visits';
  const q = (sp.q ?? '').trim().toLowerCase();

  const d = await getAdminParks(range);
  const b = d.bounds;
  const all = d.parks;
  const list = all
    .filter(MATCH[filter])
    .filter(p => !q || p.name.toLowerCase().includes(q) || p.park_code.includes(q) || p.states.toLowerCase().split(',').some(s => s.trim() === q)
      || p.states.split(',').some(s => fullStateName(s.trim()).toLowerCase().includes(q)))
    .sort(SORT_FN[sort]);
  const maxVisits = Math.max(1, ...all.map(p => p.visits));
  const np = all.filter(p => p.is_national_park).length;
  const npMissing = all.filter(p => p.is_national_park && !p.full_stamp).length;

  const params = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { range, filter: filter === 'all' ? undefined : filter, sort: sort === 'visits' ? undefined : sort, q: sp.q?.trim() || undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : '';
  };
  const since = `Since ${dayLabel(b.start, true)}`;
  const editing = sp.edit ? all.find(p => p.park_code === sp.edit) : undefined;

  const SortHead = ({ k, children }: { k: Sort; children: React.ReactNode }) => (
    <Link href={`/admin/parks${params({ sort: k === 'visits' ? undefined : k })}`} scroll={false}
      style={{ color: sort === k ? 'var(--ink)' : 'var(--ink-mute)', fontWeight: sort === k ? 700 : 600, textDecoration: 'none' }}>
      {children}{sort === k ? ' ↓' : ''}
    </Link>
  );

  return (
    <>
      <AdminPageHeader
        title="Parks"
        subtitle={<>{fmt(np)} National Parks · {fmt(all.length - np)} park areas</>}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <ParksHeaderActions />
            <RangeControl value={range} basePath="/admin/parks" query={params({ range: undefined }).replace(/^\?/, '&')} />
          </div>
        }
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <SyncBanner />

        <StatStrip>
          <StatTile label="Visits logged" value={fmt(d.visits.cur)} compare={<Comparison {...d.visits} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Parks visited" value={fmt(d.parksVisited.cur)} compare={<Comparison {...d.parksVisited} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Average rating" value={d.rating.cur != null ? d.rating.cur.toFixed(1) : '—'}
            compare={d.rating.cur != null && d.rating.prev != null && b.priorLabel
              ? <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{d.rating.prev.toFixed(1)} {b.priorLabel}</div>
              : <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Of visits logged in {b.label.toLowerCase()}</div>} />
          <StatTile label="Never visited" value={fmt(all.filter(MATCH.never).length)} href={`/admin/parks${params({ filter: 'never' })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(all.filter(p => p.is_national_park && p.visits === 0).length)} of them National Parks</div>} />
          <StatTile label="Full stamps" value={fmt(all.filter(p => p.full_stamp).length)} href={`/admin/parks${params({ filter: 'custom' })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{npMissing === 0 ? 'Every National Park has one' : `${fmt(npMissing)} National ${npMissing === 1 ? 'Park' : 'Parks'} to go`}</div>} />
        </StatStrip>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <Chips label="Filter" items={FILTERS.map(f => ({ key: f.key, label: f.label, count: all.filter(MATCH[f.key]).length, href: `/admin/parks${params({ filter: f.key === 'all' ? undefined : f.key })}`, on: f.key === filter }))} />
          <form action="/admin/parks" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 36, borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', minWidth: 220 }}>
            <Search style={{ width: 15, height: 15, color: 'var(--ink-mute)' }} />
            <input name="q" defaultValue={sp.q ?? ''} placeholder="Name, code or state" aria-label="Search parks"
              style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: 'var(--ink)' }} />
            <input type="hidden" name="range" value={range} />
            {filter !== 'all' && <input type="hidden" name="filter" value={filter} />}
            {sort !== 'visits' && <input type="hidden" name="sort" value={sort} />}
          </form>
        </div>

        <Panel style={{ padding: '6px 20px 10px' }}>
          <div className={`grid ${COLS} gap-x-4`} style={{ fontSize: 12.5, padding: '10px 0', borderBottom: '0.5px solid var(--hairline)', color: 'var(--ink-mute)', fontWeight: 600 }}>
            <SortHead k="name">Park</SortHead>
            <span className="hidden md:block"><SortHead k="visits">Visits</SortHead></span>
            <span className="hidden md:block"><SortHead k="posts">Posts</SortHead></span>
            <span className="hidden md:block"><SortHead k="rating">Rating</SortHead></span>
            <span className="hidden md:block">Crowds</span>
            <span className="hidden md:block">Difficulty</span>
            <span className="hidden md:block"><SortHead k="return">Would go back</SortHead></span>
            <span style={{ textAlign: 'right' }}>Stamp</span>
          </div>
          {list.length === 0 && <p style={{ margin: 0, padding: '22px 0 8px', fontSize: 14, color: 'var(--ink-mute)' }}>No parks match.</p>}
          {list.map(p => (
            <Link key={p.park_code} href={`/admin/parks${params({ edit: p.park_code })}`} scroll={false}
              className={`pq-admin-row grid ${COLS} gap-x-4`}
              style={{ alignItems: 'center', padding: '8px 0', borderBottom: '0.5px solid var(--hairline-soft)', textDecoration: 'none', color: 'inherit' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                <span style={{ width: 44, height: 44, borderRadius: 9, overflow: 'hidden', flexShrink: 0, background: 'var(--surface-alt)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image_url && <img src={npsSized(p.image_url, 120)!} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 650, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                  <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{placeLine(p)}</span>
                </span>
              </span>
              <span className="hidden md:flex" style={{ alignItems: 'center', gap: 9, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--ink)', width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.visits}</span>
                <Meter value={p.visits} max={maxVisits} />
              </span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{p.posts || '—'}</span>
              <span className="hidden md:block" style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{p.rating != null ? `${p.rating.toFixed(1)}★` : '—'}</span>
              <span className="hidden md:block"><Dots value={p.crowd} label="Crowds" /></span>
              <span className="hidden md:block"><Dots value={p.difficulty} label="Difficulty" /></span>
              <span className="hidden md:flex" style={{ alignItems: 'center', gap: 8, minWidth: 0 }}>
                {p.would_return != null ? (
                  <>
                    <Meter value={p.would_return} max={100} color="var(--status-good)" />
                    <span title={`${p.answered} answered`} style={{ fontSize: 12.5, color: 'var(--ink-soft)', width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round(p.would_return)}%</span>
                  </>
                ) : <span style={{ fontSize: 13, color: 'var(--ink-mute)' }}>—</span>}
              </span>
              <span style={{ textAlign: 'right', fontSize: 12.5, fontWeight: p.full_stamp || p.custom_stamp ? 650 : 500, color: p.full_stamp || p.custom_stamp ? 'var(--admin-gold-ink)' : 'var(--ink-mute)' }}>
                {p.full_stamp ? 'Full' : p.custom_stamp ? 'Glyph' : 'Default'}
              </span>
            </Link>
          ))}
        </Panel>
      </div>

      {editing && (
        <ParkEditDialog
          code={editing.park_code}
          name={editing.name}
          parks={[...all].sort((a, c) => a.name.localeCompare(c.name)).map(p => ({ park_code: p.park_code, name: p.name, designation: p.designation, is_national_park: p.is_national_park }))}
          closeHref={`/admin/parks${params({})}`}
        />
      )}
    </>
  );
}
