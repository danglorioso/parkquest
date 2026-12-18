import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { POST_FILTERS, getAdminPosts, type PostFilter } from '@/lib/adminPosts';
import { AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, dayLabel, fmt } from '@/components/admin/kit';
import { Pagination } from '../Pagination';
import { PostTile } from './PostTile';

// v2.1 redesign admin Posts (session 42): the range's posts as a 4-column
// photo grid, with Open and Delete on hover.

export const dynamic = 'force-dynamic';

export default async function AdminPostsPage({ searchParams }: { searchParams: Promise<{ range?: string; filter?: string; page?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const filter: PostFilter = POST_FILTERS.some(f => f.key === sp.filter) ? (sp.filter as PostFilter) : 'all';
  const page = Math.max(1, Number(sp.page) || 1);
  const d = await getAdminPosts(range, filter, page);
  const b = d.bounds;
  const since = `Since ${dayLabel(b.start, true)}`;
  const q = (f: PostFilter) => `?range=${range}${f === 'all' ? '' : `&filter=${f}`}`;

  return (
    <>
      <AdminPageHeader
        title="Posts"
        subtitle={<>Everything shared in {b.label.toLowerCase()}, newest first</>}
        actions={<RangeControl value={range} basePath="/admin/posts" query={filter === 'all' ? '' : `&filter=${filter}`} />}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="Posts" value={fmt(d.tiles.posts.cur)} compare={<Comparison {...d.tiles.posts} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="People posting" value={fmt(d.tiles.posters.cur)} compare={<Comparison {...d.tiles.posters} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Likes" value={fmt(d.tiles.likes.cur)} compare={<Comparison {...d.tiles.likes} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Comments" value={fmt(d.tiles.comments.cur)} compare={<Comparison {...d.tiles.comments} priorLabel={b.priorLabel} fallback={since} />} />
          <StatTile label="Reported, open" value={fmt(d.openReported)} href={d.openReported ? '/admin/reports' : undefined}
            compare={<div style={{ fontSize: 12.5, color: d.openReported ? 'var(--destructive)' : 'var(--ink-mute)', fontWeight: d.openReported ? 650 : 500 }}>{d.openReported ? 'Waiting in Reports' : 'All clear'}</div>} />
        </StatStrip>

        <Chips label="Filter" items={POST_FILTERS.map(f => ({ key: f.key, label: f.label, count: d.counts[f.key], href: `/admin/posts${q(f.key)}`, on: f.key === filter }))} />

        <Panel>
          {d.posts.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No posts here in {b.label.toLowerCase()}.</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3 lg:grid-cols-4">
              {d.posts.map(p => <PostTile key={p.id} post={p} />)}
            </div>
          )}
          {(page > 1 || d.hasMore) && (
            <div style={{ marginTop: 16 }}>
              <Pagination page={page} hasMore={d.hasMore} basePath="/admin/posts" extraParams={q(filter).replace(/^\?/, '&')} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
