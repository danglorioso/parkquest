import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { getAdminBadges, type AdminBadge } from '@/lib/adminBadges';
import { describeCondition } from '@/lib/badges';
import { badgeLevel, badgeFamily } from '@parkquest/types';
import { BadgePatch } from '@/components/badges/BadgePatch';
import { AdminPageHeader, RangeControl, StatTile, StatStrip, Comparison, Chips, Meter, StatusPill, fmt, rangeSince } from '@/components/admin/kit';
import { BadgeEditor } from './BadgeEditor';

// v2.1 redesign admin Badges (session 43): a card grid with each patch, its
// level, criteria, how many people earned it and what share of members that
// is. A card opens the editor (?edit=id); New badge opens it empty.

export const dynamic = 'force-dynamic';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'never', label: 'Never earned' },
  { key: 'off', label: 'Off' },
] as const;
type Filter = (typeof FILTERS)[number]['key'];

const MATCH: Record<Filter, (b: AdminBadge) => boolean> = {
  all: () => true,
  earned: b => b.earned > 0,
  never: b => b.earned === 0,
  off: b => !b.enabled,
};

const FAMILY_LABEL: Record<string, string> = { forest: 'Forest', canyon: 'Canyon', glacier: 'Glacier', gold: 'Gold', ember: 'Ember', legend: 'Legend' };

export default async function AdminBadgesPage({ searchParams }: { searchParams: Promise<{ range?: string; filter?: string; edit?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const filter: Filter = FILTERS.some(f => f.key === sp.filter) ? (sp.filter as Filter) : 'all';
  const d = await getAdminBadges(range);
  const b = d.bounds;
  const q = (over: { filter?: string; edit?: string }) => {
    const p = new URLSearchParams({ range });
    const f = over.filter ?? filter;
    if (f !== 'all') p.set('filter', f);
    if (over.edit) p.set('edit', over.edit);
    return `?${p}`;
  };
  const parkNames = new Map(d.parks.map(p => [p.park_code, p.name]));
  const collectionNames = new Map(d.collections.map(c => [c.slug, c.name]));
  const pct = (n: number) => (d.members ? (n / d.members) * 100 : 0);
  const top = d.badges[0];
  const list = d.badges.filter(MATCH[filter]);
  const editing = sp.edit === 'new' ? 'new' : sp.edit ? d.badges.find(x => String(x.id) === sp.edit) : undefined;

  return (
    <>
      <AdminPageHeader
        title="Badges"
        subtitle={<>{fmt(d.badges.length)} badges · percentages are of all {fmt(d.members)} members</>}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <Link href={`/admin/badges${q({ edit: 'new' })}`} scroll={false}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, background: 'var(--primary)', color: '#fff', fontSize: 13.5, fontWeight: 600, textDecoration: 'none' }}>
              <Plus style={{ width: 15, height: 15 }} /> New badge
            </Link>
            <RangeControl value={range} basePath="/admin/badges" query={filter === 'all' ? '' : `&filter=${filter}`} />
          </div>
        }
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          <StatTile label="Earned" value={fmt(d.earned.cur)} compare={<Comparison {...d.earned} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
          <StatTile label="With a badge" value={`${Math.round(pct(d.membersWithBadge))}%`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(d.membersWithBadge)} members</div>} />
          <StatTile label="Most earned" value={<span style={{ fontSize: 20 }}>{top?.name ?? '—'}</span>}
            compare={top ? <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{fmt(top.earned)} · {Math.round(pct(top.earned))}% of members</div> : undefined} />
          <StatTile label="Never earned" value={fmt(d.badges.filter(MATCH.never).length)} href={`/admin/badges${q({ filter: 'never' })}`}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>Nobody has these yet</div>} />
          <StatTile label="Badges" value={fmt(d.badges.length)}
            compare={<div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{d.badges.filter(MATCH.off).length ? `${d.badges.filter(MATCH.off).length} off` : 'All on'}</div>} />
        </StatStrip>

        <Chips label="Filter" items={FILTERS.map(f => ({ key: f.key, label: f.label, count: d.badges.filter(MATCH[f.key]).length, href: `/admin/badges${q({ filter: f.key })}`, on: f.key === filter }))} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(x => {
            const level = badgeLevel(x.tier, x);
            const share = pct(x.earned);
            return (
              <Link key={x.id} href={`/admin/badges${q({ edit: String(x.id) })}`} scroll={false} className="pq-admin-tile"
                style={{ display: 'flex', gap: 14, padding: 16, borderRadius: 16, background: 'var(--surface)', border: '0.5px solid var(--hairline)', boxShadow: 'var(--shadow-card)', textDecoration: 'none', minWidth: 0, opacity: x.enabled ? 1 : 0.6 }}>
                <BadgePatch emoji={x.emoji} tier={x.tier} design={x} earned size={72} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 750, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
                    {!x.enabled && <StatusPill tone="plain">Off</StatusPill>}
                    {x.enabled && x.release_at && new Date(x.release_at) > new Date() && (
                      <StatusPill tone="plain">
                        Out {new Date(x.release_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}
                      </StatusPill>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', marginTop: 1 }}>
                    Level {level} · {FAMILY_LABEL[badgeFamily(x)]}{!x.icon && ' · no icon yet'}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 6, lineHeight: 1.4 }}>
                    {x.conditions.map((c, i) => { const t = describeCondition(c, parkNames, collectionNames); return i ? t.charAt(0).toLowerCase() + t.slice(1) : t; }).join(' and ')}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 9 }}>
                    <Meter value={share} max={100} />
                    <span style={{ fontSize: 12.5, color: 'var(--ink-soft)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      <b style={{ color: 'var(--ink)' }}>{fmt(x.earned)}</b> · {share >= 10 || share === 0 ? Math.round(share) : share.toFixed(1)}%
                    </span>
                  </div>
                  {x.earned_in_range > 0 && b.range !== 'all' && (
                    <div style={{ fontSize: 12, color: 'var(--status-good)', marginTop: 3 }}>+{x.earned_in_range} {b.during}</div>
                  )}
                </div>
              </Link>
            );
          })}
          {list.length === 0 && <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No badges here.</p>}
        </div>
      </div>

      {editing && (
        <BadgeEditor
          // Remounts when a refresh brings newer values, so it never shows old ones.
          key={JSON.stringify(editing)}
          badge={editing === 'new' ? null : editing}
          parks={d.parks}
          collections={d.collections}
          closeHref={`/admin/badges${q({})}`}
        />
      )}
    </>
  );
}
