import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { getAdminCollectionsData } from '@/lib/adminCollections';
import { AdminPageHeader, StatTile, StatStrip, StatusPill, Meter, fmt } from '@/components/admin/kit';
import { inSeason, monthDayText } from '@/lib/season';
import { CollectionTilePreview } from './CollectionTilePreview';
import { CollectionEditor } from './CollectionEditor';

// v2.1 redesign admin Collections (session 43): Explore's curated park sets in
// the order they show, each with how many members have started and finished
// it. A card opens the editor (?edit=id); New collection opens it empty.

export const dynamic = 'force-dynamic';

export default async function AdminCollectionsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const d = await getAdminCollectionsData();
  // On, but its release time hasn't come yet.
  const scheduled = (c: { enabled: boolean; release_at: string | null }) => c.enabled && !!c.release_at && new Date(c.release_at) > new Date();
  const shown = d.collections.filter(c => c.enabled && !scheduled(c) && inSeason(c));
  const covered = new Set(d.collections.flatMap(c => c.park_codes)).size;
  const editing = sp.edit === 'new' ? 'new' : sp.edit ? d.collections.find(c => String(c.id) === sp.edit) : undefined;
  const nextSort = d.collections.reduce((m, c) => Math.max(m, c.sort_order + 1), 0);
  const pct = (n: number) => (d.members ? Math.round((n / d.members) * 100) : 0);
  const mostStarted = [...d.collections].filter(c => c.kind === 'parks').sort((a, b) => b.started - a.started)[0];

  return (
    <>
      <AdminPageHeader
        title="Collections"
        subtitle="Explore’s park sets, in the order they show"
        actions={
          <Link href="/admin/collections?edit=new" scroll={false}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, background: 'var(--primary)', color: '#fff', fontSize: 13.5, fontWeight: 600, textDecoration: 'none' }}>
            <Plus style={{ width: 15, height: 15 }} /> New collection
          </Link>
        }
      />
      <style>{`.pq-lift { transition: transform 160ms, box-shadow 160ms } .pq-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.1) }`}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="On Explore" value={fmt(shown.length)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(d.collections.length - shown.length)} hidden</div>} />
          <StatTile label="Parks in one" value={fmt(covered)} compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Of {fmt(d.parks.length)} parks</div>} />
          <StatTile label="Most started" value={mostStarted ? `${pct(mostStarted.started)}%` : '—'}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{mostStarted ? `${mostStarted.name}, ${fmt(mostStarted.started)} members` : ''}</div>} />
          <StatTile label="Finished" value={fmt(d.collections.reduce((n, c) => n + c.finished, 0))}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Every park stamped, all collections</div>} />
        </StatStrip>

        {d.collections.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No collections yet.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {d.collections.map(c => (
              <Link key={c.id} href={`/admin/collections?edit=${c.id}`} scroll={false} className="pq-lift"
                style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10, borderRadius: 24, background: 'var(--surface)', border: '0.5px solid var(--hairline)', textDecoration: 'none' }}>
                <CollectionTilePreview c={{ ...c, total: c.park_codes.length }} dim={!c.enabled || scheduled(c) || !inSeason(c)} />
                <div style={{ padding: '0 4px 4px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>
                      #{c.sort_order} · {c.kind === 'near_you' ? 'From your location' : `${c.park_codes.length} ${c.park_codes.length === 1 ? 'park' : 'parks'}`}
                    </span>
                    {scheduled(c) ? (
                      <StatusPill tone="plain">
                        Out {new Date(c.release_at!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}
                      </StatusPill>
                    ) : c.enabled && !inSeason(c) ? (
                      <StatusPill tone="plain">Back {monthDayText(c.season_start!)}</StatusPill>
                    ) : (
                      <StatusPill tone={c.enabled ? 'good' : 'plain'}>{c.enabled ? 'Shown' : 'Hidden'}</StatusPill>
                    )}
                  </div>
                  {c.kind === 'parks' ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Meter value={c.started} max={d.members} width={90} />
                        <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>{pct(c.started)}% started</span>
                      </div>
                      <span style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>
                        {fmt(c.started)} {c.started === 1 ? 'member has' : 'members have'} a stamp · {fmt(c.finished)} finished
                      </span>
                    </>
                  ) : (
                    <span style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Parks within a day’s drive, worked out on the phone</span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <CollectionEditor key={JSON.stringify(editing)} collection={editing === 'new' ? null : editing} parks={d.parks} nextSort={nextSort} closeHref="/admin/collections" />
      )}
    </>
  );
}
