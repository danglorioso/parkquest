import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  CheckCircle2, AlertTriangle, XCircle, ChevronRight, UserPlus, MapPin, Bookmark, Image as ImageIcon,
  MessageCircle, Users, Award, Flag, Star, Trees,
} from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { DASHBOARD_RANGES } from '@/lib/adminRange';
import { getAdminDashboard, parseDashboardRange, type AdminDashboard, type TodayStats, type CheckStatus, type LatestEvent, type Metric } from '@/lib/adminDashboard';
import { statesLabel } from '@/lib/stateNames';
import {
  AdminPageHeader, RangeControl, Panel, PanelLink, StatTile, Comparison, Sparkline, PersonAvatar, dayLabel, etTime, fmt,
} from '@/components/admin/kit';
import { Columns, DayHourHeatmap, YearCalendar } from '@/components/admin/DashboardCharts';
import { UsageGauges } from './UsageGauges';
import { AppHealthPanel } from '@/components/admin/AppHealthPanel';
import { getStoredHealth } from '@/lib/appHealth';
import { getAdminAlertSettings } from '@/lib/adminAlerts';
import { SIGNUP_PLATFORM_LABEL } from '@parkquest/types';

// v2.1 redesign admin dashboard (session 41). The range control drives every
// number; each one is compared with the period of the same length before it.
// Today puts its own panel first (against yesterday by now) and the rest
// covers just today, without comparisons.

export const dynamic = 'force-dynamic';

const STATUS_ICON: Record<CheckStatus, { icon: typeof CheckCircle2; color: string }> = {
  ok: { icon: CheckCircle2, color: 'var(--status-good)' },
  warn: { icon: AlertTriangle, color: 'var(--status-warning)' },
  bad: { icon: XCircle, color: 'var(--destructive)' },
};

function pctOf(n: number, of: number) {
  if (of <= 0) return null;
  const p = (n / of) * 100;
  return p >= 10 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d}d ago` : dayLabel(iso.slice(0, 10));
}

// ── Pieces ──────────────────────────────────────────────────────────────────

// ── Today ─────────────────────────────────────────────────────────────────────
// The Today range's first panel: each number against yesterday up to the same
// time, so a morning isn't compared with a whole day.

const SIGN_IN_WORD = { apple: 'Apple', google: 'Google', email: 'Email' } as const;

const TODAY_METRICS: { key: Metric; label: string; href: string }[] = [
  { key: 'signups', label: 'Sign-ups', href: '/admin/users' },
  { key: 'active', label: 'Active members', href: '/admin/activity' },
  { key: 'visits', label: 'Visits logged', href: '/admin/visits' },
  { key: 'posts', label: 'Posts', href: '/admin/posts' },
  { key: 'likes', label: 'Likes', href: '/admin/activity' },
  { key: 'comments', label: 'Comments', href: '/admin/activity' },
  { key: 'friendships', label: 'New friendships', href: '/admin/activity' },
  { key: 'badges', label: 'Badges earned', href: '/admin/badges' },
];

function Today({ t }: { t: TodayStats }) {
  return (
    <Panel title="So far today" sub="Compared with yesterday up to this time">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {TODAY_METRICS.map(m => (
          <Link key={m.key} href={m.href} style={{ textDecoration: 'none', minWidth: 0 }}>
            <div style={{ fontSize: 13.5, color: 'var(--ink-mute)', fontWeight: 550, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.label}</div>
            <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink)', lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{fmt(t.counts[m.key].cur)}</div>
            <Comparison cur={t.counts[m.key].cur} prev={t.counts[m.key].prev} priorLabel="yesterday by now" />
          </Link>
        ))}
      </div>
      {t.joined.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '0.5px solid var(--hairline-soft)' }}>
          <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)', marginBottom: 8 }}>Joined today</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px' }}>
            {t.joined.map((j, i) => {
              const who = (
                <>
                  <PersonAvatar url={j.avatar_url} name={j.display_name ?? j.username} size={26} />
                  <span style={{ fontWeight: 650, color: 'var(--ink)' }}>{j.username ? `@${j.username}` : 'No username yet'}</span>
                  <span style={{ color: 'var(--ink-mute)' }}>
                    {[etTime(j.at), j.signup_platform && SIGNUP_PLATFORM_LABEL[j.signup_platform], j.sign_in && SIGN_IN_WORD[j.sign_in]].filter(Boolean).join(' · ')}
                  </span>
                </>
              );
              const style = { display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, textDecoration: 'none' } as const;
              return j.username
                ? <Link key={j.username} href={`/admin/users/${encodeURIComponent(j.username)}`} className="pq-admin-person" style={style}>{who}</Link>
                : <div key={`anon-${i}`} style={style}>{who}</div>;
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

function ActiveHero({ d }: { d: AdminDashboard }) {
  const side = [
    { label: 'Now', value: fmt(d.activeNow.m15), hint: 'last 15 minutes' },
    { label: 'Today', value: fmt(d.activeNow.today) },
    { label: '7 days', value: fmt(d.activeNow.d7) },
    { label: 'Stickiness', value: d.activeNow.stickiness != null ? `${d.activeNow.stickiness}%` : '—', hint: 'average day ÷ range' },
  ];
  const avg = d.unit === 'day' ? 7 : 4;
  return (
    <Panel title="Active members">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '14px 32px', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
            {fmt(d.periods.active.cur)}
          </div>
          <div style={{ marginTop: 6 }}>
            <Comparison cur={d.periods.active.cur} prev={d.periods.active.prev} priorLabel={d.priorLabel} fallback={d.range === 'today' ? 'Today' : `Since ${dayLabel(d.start, true)}`} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
          {side.map(s => (
            <div key={s.label} title={s.hint}>
              <div style={{ fontSize: 13, color: 'var(--ink-mute)' }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 750, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>
      <Columns
        points={d.series.map(s => ({ bucket: s.bucket, value: s.active }))}
        unit={d.unit}
        noun="active members"
        average={avg}
        idle={<>Active members each {d.unit} · <span style={{ color: 'var(--accent)', fontWeight: 650 }}>line</span>: {avg}-{d.unit} average</>}
      />
    </Panel>
  );
}

function NeedsAttention({ d }: { d: AdminDashboard }) {
  const open = d.attention.filter(c => c.status !== 'ok').length;
  return (
    <Panel
      title="Needs attention"
      action={<span style={{ fontSize: 13.5, fontWeight: 650, color: open ? 'var(--status-warning)' : 'var(--status-good)' }}>{open ? `${open} to check` : 'All clear'}</span>}
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {d.attention.map((c, i) => {
          const { icon: Icon, color } = STATUS_ICON[c.status];
          const row = (
            <div style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', alignItems: 'flex-start' }}>
              <Icon style={{ width: 17, height: 17, color, flexShrink: 0, marginTop: 1 }} strokeWidth={2.2} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: c.status === 'ok' ? 500 : 650, color: c.status === 'ok' ? 'var(--ink-soft)' : 'var(--ink)' }}>{c.label}</div>
                {c.detail && c.status !== 'ok' && <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', marginTop: 1 }}>{c.detail}</div>}
              </div>
              {c.href && <ChevronRight style={{ width: 16, height: 16, color: 'var(--ink-mute)', flexShrink: 0, marginTop: 1 }} />}
            </div>
          );
          return c.href
            ? <Link key={c.id} href={c.href} style={{ textDecoration: 'none' }}>{row}</Link>
            : <div key={c.id} title={c.detail}>{row}</div>;
        })}
      </div>
    </Panel>
  );
}

function Funnel({ d }: { d: AdminDashboard }) {
  const f = d.funnel;
  const steps = [
    { label: 'Impressions', value: fmt(f.impressions), note: 'Seen on the App Store' },
    { label: 'Downloads', value: fmt(f.downloads), note: pctOf(f.downloads, f.impressions) ? `${pctOf(f.downloads, f.impressions)} of impressions` : '—' },
    { label: 'Accounts', value: fmt(f.accounts), note: pctOf(f.accounts, f.downloads) ? `${pctOf(f.accounts, f.downloads)} of downloads` : 'Web and app' },
    { label: 'First visit', value: fmt(f.firstVisit), note: pctOf(f.firstVisit, f.accounts) ? `${pctOf(f.firstVisit, f.accounts)} of accounts` : '—' },
    f.week2Eligible > 0
      ? { label: 'Back in week 2', value: fmt(f.week2), note: `${pctOf(f.week2, f.week2Eligible)} of ${fmt(f.week2Eligible)} old enough` }
      : { label: 'Back in week 2', value: '—', note: 'Too soon to tell' },
  ];
  const dev = d.appStore.devices;
  const devTotal = dev.reduce((a, b) => a + b.downloads, 0);
  const devColors = ['var(--primary)', 'var(--accent)', 'var(--bucket)', 'var(--unvisited)'];
  return (
    <Panel
      title="From App Store to active"
      sub="Impressions and downloads come from App Store Connect, about 2 days behind. Accounts include web sign-ups, so that step can pass 100%."
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 10 }}>
        {steps.map((s, i) => (
          <div key={s.label} style={{ position: 'relative', background: 'var(--surface-alt)', borderRadius: 12, padding: '12px 14px', minWidth: 0 }}>
            <div style={{ fontSize: 13, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>{i + 1}. {s.label}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', margin: '2px 0' }}>{s.value}</div>
            <div style={{ fontSize: 12.5, color: i ? 'var(--ink-soft)' : 'var(--ink-mute)', fontWeight: i ? 600 : 500 }}>{s.note}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 18 }}>
        <div style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--ink)', marginBottom: 8 }}>Downloads by device</div>
        {devTotal > 0 ? (
          <>
            <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: 'var(--surface-alt)' }}>
              {dev.map((x, i) => (
                <div key={x.device} title={`${x.device}: ${x.downloads}`} style={{ width: `${(x.downloads / devTotal) * 100}%`, background: devColors[i % devColors.length] }} />
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px', marginTop: 8 }}>
              {dev.map((x, i) => (
                <span key={x.device} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--ink-soft)' }}>
                  <span style={{ width: 9, height: 9, borderRadius: 3, background: devColors[i % devColors.length] }} />
                  {x.device} <span style={{ color: 'var(--ink-mute)' }}>{fmt(x.downloads)} · {pctOf(x.downloads, devTotal)}</span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-mute)' }}>No device breakdown for this range yet.</p>
        )}
      </div>
    </Panel>
  );
}

function InstallLinks({ d }: { d: AdminDashboard }) {
  const rows = d.installLinks;
  return (
    <Panel
      title="Install links"
      sub="Taps on each parkquest.me link, and first-time App Store downloads that came through it. Downloads come from App Store Connect, about 2 days behind."
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px 132px', gap: 12, padding: '0 0 6px', fontSize: 12.5, color: 'var(--ink-mute)' }}>
          <span>Link</span>
          <span style={{ textAlign: 'right' }}>Taps</span>
          <span style={{ textAlign: 'right' }}>Downloads</span>
        </div>
        {rows.map(r => {
          const taps = r.taps.ios + r.taps.android + r.taps.other;
          return (
            <div key={r.campaign} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px 132px', gap: 12, alignItems: 'center', padding: '9px 0', borderTop: '0.5px solid var(--hairline-soft)' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>{r.word ? `parkquest.me/${r.word}` : r.campaign}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{r.where}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 15, fontWeight: 750, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{fmt(taps)}</div>
                {taps > 0 && <div style={{ fontSize: 12, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>{fmt(r.taps.ios)} iPhone</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 15, fontWeight: 750, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{fmt(r.downloads)}</div>
                {r.downloads > 0 && r.taps.ios > 0 && <div style={{ fontSize: 12, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>{pctOf(r.downloads, r.taps.ios)} of iPhone taps</div>}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

const ENGAGEMENT: { key: 'visits' | 'posts' | 'likes' | 'comments' | 'friendships' | 'badges'; label: string; href: string }[] = [
  { key: 'visits', label: 'Visits logged', href: '/admin/visits' },
  { key: 'posts', label: 'Posts', href: '/admin/posts' },
  { key: 'likes', label: 'Likes', href: '/admin/activity' },
  { key: 'comments', label: 'Comments', href: '/admin/activity' },
  { key: 'friendships', label: 'New friendships', href: '/admin/activity' },
  { key: 'badges', label: 'Badges earned', href: '/admin/badges' },
];

function TopParks({ d }: { d: AdminDashboard }) {
  const max = Math.max(1, ...d.topParks.map(p => p.visits));
  return (
    <Panel title="Most-visited parks" sub={`Visits logged in the range, with members' average rating`} action={<PanelLink href="/admin/parks">All parks →</PanelLink>}>
      {d.topParks.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No visits logged in this range.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {d.topParks.map(p => {
            const state = statesLabel(p.states, 20);
            return (
              <Link key={p.park_code} href={`/admin/parks?edit=${p.park_code}`} style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', minWidth: 0 }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', flexShrink: 0, background: 'var(--surface-alt)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {p.image_url
                    ? <img src={p.image_url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <Trees style={{ width: 18, height: 18, color: 'var(--ink-mute)' }} strokeWidth={1.8} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 650, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                    <div style={{ flex: 1, maxWidth: 160, height: 6, borderRadius: 999, background: 'var(--surface-alt)', overflow: 'hidden' }}>
                      <div style={{ width: `${(p.visits / max) * 100}%`, height: '100%', background: 'var(--visited)', borderRadius: 999 }} />
                    </div>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {fmt(p.visits)} visit{p.visits === 1 ? '' : 's'}{state ? ` · ${state}` : ''}
                    </span>
                  </div>
                </div>
                <div style={{ flexShrink: 0, textAlign: 'right', minWidth: 54 }}>
                  {p.rating != null ? (
                    <>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
                        <Star style={{ width: 13, height: 13, color: 'var(--bucket)', fill: 'var(--bucket)' }} />{p.rating.toFixed(1)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-mute)' }}>{p.ratings} rating{p.ratings === 1 ? '' : 's'}</div>
                    </>
                  ) : <span style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>No ratings</span>}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

const LATEST_ICON: Record<LatestEvent['type'], typeof UserPlus> = {
  joined: UserPlus, visit: MapPin, bucket: Bookmark, post: ImageIcon, comment: MessageCircle,
  friends: Users, badge: Award, report: Flag,
};

/** "A", "A and B", "A, B and C". */
function listOf(items: string[]) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

const FOLDS = new Set<LatestEvent['type']>(['visit', 'post', 'badge', 'bucket']);

/**
 * One row per burst: a person's visits, posts and badges within 10 minutes
 * of each other become "@x logged Zion and Arches, posted and earned Hot
 * Streak" instead of five rows.
 */
function foldLatest(events: LatestEvent[], max: number): LatestEvent[][] {
  const groups: LatestEvent[][] = [];
  for (const e of events) {
    const g = groups.at(-1);
    const last = g?.at(-1);
    if (g && last && FOLDS.has(e.type) && FOLDS.has(g[0].type) && e.actor && e.actor === last.actor
      && Math.abs(Date.parse(last.at) - Date.parse(e.at)) < 10 * 60_000) {
      g.push(e);
    } else {
      if (groups.length === max) break;
      groups.push([e]);
    }
  }
  return groups;
}

function groupSentence(g: LatestEvent[]): React.ReactNode {
  const e = g[0];
  const who = <b style={{ fontWeight: 650, color: 'var(--ink)' }}>{e.actor ? `@${e.actor}` : 'Someone'}</b>;
  const other = e.target ? `@${e.target}` : 'someone';
  if (!FOLDS.has(e.type)) {
    switch (e.type) {
      case 'joined': return <>{who} joined</>;
      case 'comment': return <>{who} commented on {other}’s post</>;
      case 'friends': return <>{who} and {other} are now friends</>;
      case 'report': return <>{who} reported a {e.detail ?? 'post'}</>;
    }
  }
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  const visits = uniq(g.filter(x => x.type === 'visit').map(x => x.park));
  const posts = g.filter(x => x.type === 'post');
  const bucket = uniq(g.filter(x => x.type === 'bucket').map(x => x.park));
  const badges = uniq(g.filter(x => x.type === 'badge').map(x => x.badge));
  const parts: string[] = [];
  if (visits.length) parts.push(`logged ${visits.length > 2 ? `${visits.length} parks` : listOf(visits)}`);
  if (posts.length) {
    const postParks = uniq(posts.map(p => p.park));
    const sameAsVisits = visits.length > 0 && postParks.every(p => visits.includes(p));
    parts.push(sameAsVisits ? (posts.length > 1 ? `shared ${posts.length} posts` : 'posted')
      : posts.length > 1 ? `shared ${posts.length} posts` : `posted${postParks[0] ? ` from ${postParks[0]}` : ''}`);
  }
  if (bucket.length) parts.push(`added ${bucket.length > 2 ? `${bucket.length} parks` : listOf(bucket)} to their bucket list`);
  if (badges.length) parts.push(`earned ${badges.length > 3 ? `${badges.slice(0, 2).join(', ')} and ${badges.length - 2} more` : listOf(badges)}`);
  return <>{who} {listOf(parts)}</>;
}

function LatestActivity({ d }: { d: AdminDashboard }) {
  const groups = foldLatest(d.latest, 8);
  return (
    <Panel title="Latest activity" action={<PanelLink href="/admin/activity">Open activity →</PanelLink>}>
      {groups.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {groups.map((g, i) => {
            const lead = g.find(x => x.type === 'visit') ?? g[0];
            const Icon = LATEST_ICON[lead.type];
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '8px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', minWidth: 0 }}>
                <Icon style={{ width: 16, height: 16, color: lead.type === 'report' ? 'var(--destructive)' : 'var(--ink-mute)', flexShrink: 0 }} strokeWidth={1.9} />
                <div style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--ink-soft)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{groupSentence(g)}</div>
                <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', flexShrink: 0 }}>{ago(g[0].at)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/');
  const range = parseDashboardRange((await searchParams).range);
  const [d, health, alerts] = await Promise.all([
    getAdminDashboard(range),
    getStoredHealth().catch(() => null),
    getAdminAlertSettings(admin.id).catch(() => ({ push_signups: false, push_health: false })),
  ]);
  const since = range === 'today' ? 'Today' : `Since ${dayLabel(d.start, true)}`;
  const a = d.appStore;

  const subtitle = range === 'today'
    ? <>{dayLabel(d.start)}, since midnight Eastern</>
    : d.priorLabel
      ? <>{dayLabel(d.start)} – {dayLabel(d.end)}, compared with the {d.rangeLabel} before</>
      : <>Everything since {dayLabel(d.start, true)}</>;

  return (
    <>
      <AdminPageHeader title="Dashboard" subtitle={subtitle} actions={<RangeControl value={range} basePath="/admin" ranges={DASHBOARD_RANGES} />} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {d.today && <Today t={d.today} />}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatTile label="Members" value={fmt(d.members.total)} href="/admin/users"
            compare={<Comparison cur={d.members.added.cur} prev={d.members.added.prev} priorLabel={d.priorLabel} plus fallback={`+${fmt(d.members.added.cur)} ${range === 'today' ? 'today' : `since ${dayLabel(d.start, true)}`}`} />} />
          <StatTile label="Downloads" value={fmt(a.downloads.cur)}
            compare={<Comparison cur={a.downloads.cur} prev={a.downloads.prev} priorLabel={d.priorLabel} fallback="App Store" />} />
          <StatTile label="App Store conversion" value={a.conversion.cur != null ? `${a.conversion.cur.toFixed(1)}%` : '—'}
            compare={<Comparison cur={a.conversion.cur} prev={a.conversion.prev} priorLabel={d.priorLabel} percent fallback="Downloads ÷ unique impressions" />} />
          <StatTile label="Product page views" value={fmt(a.pageViews.cur)}
            compare={<Comparison cur={a.pageViews.cur} prev={a.pageViews.prev} priorLabel={d.priorLabel} fallback="App Store" />} />
          <StatTile label="Open reports" value={fmt(d.reports.open)} href="/admin/reports"
            compare={<Comparison cur={d.reports.added.cur} prev={d.reports.added.prev} priorLabel={d.priorLabel} plus goodWhenUp={false} fallback={`${fmt(d.reports.added.cur)} reported so far`} />} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 min-w-0"><ActiveHero d={d} /></div>
          <NeedsAttention d={d} />
        </div>

        <AppHealthPanel initial={health} alerts={alerts} />

        <Funnel d={d} />

        <InstallLinks d={d} />

        {/* Today's own panel already has these, against yesterday by now. */}
        {!d.today && <div>
          <h2 style={{ margin: '6px 0 10px', fontSize: 16, fontWeight: 750, color: 'var(--ink)' }}>Engagement</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {ENGAGEMENT.map(m => (
              <StatTile key={m.key} label={m.label} value={fmt(d.periods[m.key].cur)} href={m.href}
                compare={<Comparison cur={d.periods[m.key].cur} prev={d.periods[m.key].prev} priorLabel={d.priorLabel} fallback={since} />}>
                <Sparkline values={d.series.map(s => s[m.key])} />
              </StatTile>
            ))}
          </div>
        </div>}

        <Panel title="When people use ParkQuest" sub="Every action and app open in the range, by day and hour (Eastern)">
          <DayHourHeatmap cells={d.heatmap} />
        </Panel>

        <Panel title="The last 12 months" sub="Days with at least one active member">
          <YearCalendar days={d.calendar} />
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <TopParks d={d} />
          <Panel title="Downloads and sign-ups" sub="Two separate charts on their own scales">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>Downloads <span style={{ fontWeight: 500, color: 'var(--ink-mute)' }}>· {fmt(a.downloads.cur)}</span></div>
                <Columns points={d.series.map(s => ({ bucket: s.bucket, value: s.downloads }))} unit={d.unit} noun="downloads" height={72} color="var(--accent)"
                  idle="First-time downloads. The last 2 days fill in later." />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>Sign-ups <span style={{ fontWeight: 500, color: 'var(--ink-mute)' }}>· {fmt(d.periods.signups.cur)}</span></div>
                <Columns points={d.series.map(s => ({ bucket: s.bucket, value: s.signups }))} unit={d.unit} noun="sign-ups" height={72}
                  idle="New accounts, web and app" />
              </div>
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 min-w-0"><LatestActivity d={d} /></div>
          <Panel title="Usage and limits"><UsageGauges /></Panel>
        </div>
      </div>
    </>
  );
}
