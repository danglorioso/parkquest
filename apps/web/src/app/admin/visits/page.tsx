import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MapPin, Bookmark, History, ChevronRight } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { VISIT_FILTERS, getAdminVisits, type AdminVisit, type VisitFilter } from '@/lib/adminVisits';
import {
  AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, SplitBar, dayHeading, dayLabel, etTime, fmt, listOf,
} from '@/components/admin/kit';
import { Pagination } from '../Pagination';

// v2.1 redesign admin Visits (session 43): a visibility split, and a log where
// a batch of visits one person logged in one sitting (Add past trips) is one
// expandable row ("@lemon13 added 9 past trips in 8 minutes").

export const dynamic = 'force-dynamic';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const VIS: Record<string, string> = { private: 'Private', friends: 'Friends', public: 'Public' };

function when(v: AdminVisit) {
  if (v.bucket) return 'Bucket list';
  if (!v.visited) return 'No date';
  const [y, m] = v.visited.split('-').map(Number);
  if (v.precision === 'year') return String(y);
  if (!v.exact) return `${MONTHS[m - 1]} ${y}`;
  return dayLabel(v.visited, true);
}

/** Consecutive visits by one person, each within 10 minutes of the next. */
function batches(visits: AdminVisit[]): AdminVisit[][] {
  const out: AdminVisit[][] = [];
  for (const v of visits) {
    const g = out.at(-1);
    const last = g?.at(-1);
    if (g && last && v.username && v.username === last.username && v.day === last.day && v.bucket === last.bucket
      && Date.parse(last.created_at) - Date.parse(v.created_at) < 10 * 60_000) g.push(v);
    else out.push([v]);
  }
  return out;
}

function Who({ u }: { u: string | null }) {
  return u
    ? <Link href={`/admin/users/${encodeURIComponent(u)}`} className="pq-admin-person" style={{ fontWeight: 650, color: 'var(--ink)', textDecoration: 'none' }}>@{u}</Link>
    : <b style={{ fontWeight: 650, color: 'var(--ink)' }}>Someone</b>;
}

function Meta({ v }: { v: AdminVisit }) {
  const bits = [when(v), !v.bucket && VIS[v.visibility], v.rating != null && `${v.rating}★`, v.photos > 0 && `${v.photos} ${v.photos === 1 ? 'photo' : 'photos'}`].filter(Boolean);
  return <span style={{ color: 'var(--ink-mute)' }}>{bits.join(' · ')}</span>;
}

function Line({ v, first, nested }: { v: AdminVisit; first: boolean; nested?: boolean }) {
  const Icon = v.bucket ? Bookmark : v.past ? History : MapPin;
  return (
    <div className="grid grid-cols-[18px_1fr_auto] gap-x-3" style={{ alignItems: 'baseline', padding: nested ? '6px 0' : '9px 0', borderTop: first ? 'none' : '0.5px solid var(--hairline-soft)', fontSize: 14 }}>
      <Icon style={{ width: 16, height: 16, color: 'var(--ink-mute)', alignSelf: 'center' }} strokeWidth={1.9} />
      <div style={{ minWidth: 0, color: 'var(--ink-soft)', lineHeight: 1.45 }}>
        {!nested && <><Who u={v.username} /> {v.bucket ? 'added' : 'logged'} </>}
        <Link href={`/admin/parks?edit=${v.park_code}`} className="pq-admin-person" style={{ color: nested ? 'var(--ink)' : 'inherit', fontWeight: nested ? 600 : 500, textDecoration: 'none' }}>{v.park}</Link>
        {!nested && v.bucket && ' to their bucket list'}
        {' '}<span style={{ fontSize: 13 }}>· <Meta v={v} /></span>
      </div>
      <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{etTime(v.created_at)}</span>
    </div>
  );
}

function Batch({ g, first }: { g: AdminVisit[]; first: boolean }) {
  const v = g[0];
  const minutes = Math.max(1, Math.round((Date.parse(g[0].created_at) - Date.parse(g.at(-1)!.created_at)) / 60_000));
  const past = g.every(x => x.past);
  const what = v.bucket ? `${g.length} parks to their bucket list` : past ? `${g.length} past trips` : `${g.length} visits`;
  const preview = [...new Set(g.map(x => x.park.replace(/ National Park$/, '')))];
  return (
    <details style={{ borderTop: first ? 'none' : '0.5px solid var(--hairline-soft)' }}>
      <summary className="grid grid-cols-[18px_1fr_auto] gap-x-3" style={{ alignItems: 'baseline', padding: '9px 0', cursor: 'pointer', listStyle: 'none', fontSize: 14 }}>
        <ChevronRight className="pq-batch-chev" style={{ width: 16, height: 16, color: 'var(--ink-mute)', alignSelf: 'center', transition: 'transform .15s' }} />
        <div style={{ minWidth: 0, color: 'var(--ink-soft)', lineHeight: 1.45 }}>
          <Who u={v.username} /> {v.bucket ? 'added' : past ? 'added' : 'logged'} <b style={{ color: 'var(--ink)', fontWeight: 650 }}>{what}</b> in {minutes} {minutes === 1 ? 'minute' : 'minutes'}
          <span style={{ color: 'var(--ink-mute)', fontSize: 13 }}> · {preview.length > 3 ? `${listOf(preview.slice(0, 3))}…` : listOf(preview)}</span>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{etTime(v.created_at)}</span>
      </summary>
      <div style={{ padding: '0 0 8px 30px' }}>
        {g.map((x, i) => <Line key={x.id} v={x} first={i === 0} nested />)}
      </div>
    </details>
  );
}

export default async function AdminVisitsPage({ searchParams }: { searchParams: Promise<{ range?: string; filter?: string; page?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const filter: VisitFilter = VISIT_FILTERS.some(f => f.key === sp.filter) ? (sp.filter as VisitFilter) : 'all';
  const page = Math.max(1, Number(sp.page) || 1);
  const d = await getAdminVisits(range, filter, page);
  const b = d.bounds;
  const since = `Since ${dayLabel(b.start, true)}`;
  const q = (f: VisitFilter) => `?range=${range}${f === 'all' ? '' : `&filter=${f}`}`;

  const days: { day: string; groups: AdminVisit[][] }[] = [];
  for (const g of batches(d.visits)) {
    const last = days.at(-1);
    if (last && last.day === g[0].day) last.groups.push(g);
    else days.push({ day: g[0].day, groups: [g] });
  }
  const logged = d.tiles.visits.cur;

  return (
    <>
      <AdminPageHeader
        title="Visits"
        subtitle={<>Everything logged in {b.label.toLowerCase()}, newest first. Times are Eastern.</>}
        actions={<RangeControl value={range} basePath="/admin/visits" query={filter === 'all' ? '' : `&filter=${filter}`} />}
      />
      <style>{`details[open] > summary .pq-batch-chev { transform: rotate(90deg); } details > summary::-webkit-details-marker { display: none; }`}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="Visits logged" value={fmt(logged)} compare={<Comparison {...d.tiles.visits} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="People logging" value={fmt(d.tiles.people.cur)} compare={<Comparison {...d.tiles.people} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Past trips" value={fmt(d.tiles.past.cur)} compare={<Comparison {...d.tiles.past} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Bucket list adds" value={fmt(d.tiles.bucket.cur)} compare={<Comparison {...d.tiles.bucket} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="With photos" value={logged ? `${Math.round((d.withPhotos / logged) * 100)}%` : '—'}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(d.withPhotos)} of {fmt(logged)}</div>} />
          <StatTile label="Average rating" value={d.rating != null ? d.rating.toFixed(1) : '—'}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Of visits logged</div>} />
        </StatStrip>

        <Panel title="Who can see them" sub={`Visits logged in ${b.label.toLowerCase()}`}>
          <SplitBar parts={[
            { label: 'Private', value: d.visibility.private },
            { label: 'Friends', value: d.visibility.friends },
            { label: 'Public', value: d.visibility.public },
          ]} />
        </Panel>

        <Chips label="Filter" items={VISIT_FILTERS.map(f => ({ key: f.key, label: f.label, count: d.counts[f.key], href: `/admin/visits${q(f.key)}`, on: f.key === filter }))} />

        <Panel>
          {days.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing logged in {b.label.toLowerCase()}.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {days.map(day => (
                <section key={day.day}>
                  <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: 'var(--ink)' }}>
                    {dayHeading(day.day, b.end)}{' '}
                    <span style={{ fontWeight: 500, color: 'var(--ink-mute)', fontSize: 12.5 }}>{fmt(day.groups.reduce((s, g) => s + g.length, 0))}</span>
                  </h3>
                  {day.groups.map((g, i) => (g.length >= 3 ? <Batch key={g[0].id} g={g} first={i === 0} /> : g.map((v, j) => <Line key={v.id} v={v} first={i === 0 && j === 0} />)))}
                </section>
              ))}
            </div>
          )}
          {(page > 1 || d.hasMore) && (
            <div style={{ marginTop: 14 }}>
              <Pagination page={page} hasMore={d.hasMore} basePath="/admin/visits" extraParams={q(filter).replace(/^\?/, '&')} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
