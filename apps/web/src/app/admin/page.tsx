import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  CheckCircle2, AlertTriangle, XCircle, ChevronRight, Star, Trees,
} from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { DASHBOARD_RANGES } from '@/lib/adminRange';
import { getAdminDashboard, parseDashboardRange, type AdminDashboard, type CheckStatus } from '@/lib/adminDashboard';
import { getRecentActivity, type ActivityEvent } from '@/lib/adminActivity';
import { LatestRows } from '@/components/admin/ActivityRows';
import { statesLabel } from '@/lib/stateNames';
import { SIGNUP_STEP_LABEL, signupProblemLabel } from '@parkquest/types';
import {
  AdminPageHeader, RangeControl, Panel, PanelLink, Pie, StatTile, Comparison, Sparkline, dayLabel, fmt,
} from '@/components/admin/kit';
import { Columns, DayHourHeatmap, MembersChart, YearCalendar } from '@/components/admin/DashboardCharts';
import { ActiveNow } from '@/components/admin/ActiveNow';
import { AppHealthBar } from '@/components/admin/AppHealthBar';
import { UsageBar } from '@/components/admin/UsageBar';
import { getStoredHealth } from '@/lib/appHealth';
import { getAdminAlertSettings } from '@/lib/adminAlerts';

// v2.1 redesign admin dashboard (session 41). The range control is for the
// cards at the top, each against the period before (Today against yesterday by
// now). Everything under them follows it too, except that Today shows the last
// 7 days there, and the most-visited parks are of all time.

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

// ── Pieces ──────────────────────────────────────────────────────────────────

/** One gray line under a tile. */
function Note({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink-mute)', lineHeight: 1.35 }}>{children}</div>;
}

/** "+4 today" under a tile, in color when there's something new. */
function Added({ n, when, tone = 'var(--status-good)' }: { n: number; when: string; tone?: string }) {
  return n > 0
    ? <div style={{ fontSize: 12.5, fontWeight: 650, color: tone, lineHeight: 1.35 }}>+{fmt(n)} {when}</div>
    : <Note>None {when}</Note>;
}

/** "+3 vs yesterday by now": how far the number moved from the period before, green up and red down. */
function Change({ p, priorLabel, fallback }: { p: { cur: number; prev: number | null }; priorLabel: string | null; fallback: string }) {
  if (p.prev == null || !priorLabel) return <Note>{fallback}</Note>;
  const by = p.cur - p.prev;
  if (by === 0) return <Note>Same as {priorLabel}</Note>;
  return (
    <div style={{ fontSize: 12.5, fontWeight: 650, color: by > 0 ? 'var(--status-good)' : 'var(--destructive)', lineHeight: 1.35 }}>
      {by > 0 ? '+' : '−'}{fmt(Math.abs(by))} <span style={{ color: 'var(--ink-mute)', fontWeight: 500 }}>vs {priorLabel}</span>
    </div>
  );
}

/** The cards the range control is for: the totals, and how each one moved. */
function TopRow({ d }: { d: AdminDashboard }) {
  const since = `since ${dayLabel(d.start, true)}`;
  const when = d.range === 'today' ? 'today' : d.range === '7d' ? 'this week' : d.range === 'all' ? since : `in ${d.rangeLabel}`;
  const { top } = d;
  const open = d.reports.open;
  const change = (p: { cur: number; prev: number | null }) => <Change p={p} priorLabel={top.priorLabel} fallback={`Since ${dayLabel(d.start, true)}`} />;
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
      <StatTile label="Total members" value={fmt(d.members.total)} href="/admin/users" compare={<Added n={d.members.added.cur} when={when} />} />
      <StatTile label="Active members" value={fmt(top.active.cur)} href="/admin/activity" compare={change(top.active)} />
      <StatTile label="Visits added" value={fmt(top.visits.cur)} href="/admin/visits" compare={change(top.visits)} />
      <StatTile label="Posts made" value={fmt(top.posts.cur)} href="/admin/posts" compare={change(top.posts)} />
      <div className="col-span-2 grid xl:col-span-1">
        <StatTile label={open > 0 ? 'Open reports to review' : 'Open reports'} value={fmt(open)} href="/admin/reports" alert={open > 0}
          compare={<Added n={d.reports.added.cur} when={when} tone="var(--destructive)" />} />
      </div>
    </div>
  );
}

/** A section's name, and the days it covers. */
function SectionTitle({ children, range }: { children: React.ReactNode; range: string }) {
  return (
    <h2 style={{ margin: '6px 0 10px', fontSize: 16, fontWeight: 750, color: 'var(--ink)' }}>
      {children} <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink-mute)' }}>· {range}</span>
    </h2>
  );
}

function AppStoreTiles({ d }: { d: AdminDashboard }) {
  const a = d.appStore;
  const { priorLabel } = d.detail;
  // Apple's last 2 days are missing, which would make any 7 days look worse than the 7 before.
  const short = d.range === 'today' || d.range === '7d';
  const late = <Note>Apple’s latest 2 days aren’t in yet</Note>;
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:gap-4">
      <StatTile label="Downloads" value={fmt(a.downloads.cur)}
        compare={short ? late : <Comparison cur={a.downloads.cur} prev={a.downloads.prev} priorLabel={priorLabel} fallback="First time, App Store" />} />
      <StatTile label="App Store conversion" value={a.conversion.cur != null ? `${a.conversion.cur.toFixed(1)}%` : '—'}
        compare={<Comparison cur={a.conversion.cur} prev={a.conversion.prev} priorLabel={priorLabel} percent fallback="Downloads ÷ unique impressions" />} />
    </div>
  );
}

function MembersHero({ d }: { d: AdminDashboard }) {
  const joined = d.periods.signups;
  const side: { label: string; value: React.ReactNode; hint?: string }[] = [
    { label: 'Active now', value: <ActiveNow initial={d.activeNow.m15} />, hint: 'last 15 minutes' },
    { label: 'Active today', value: fmt(d.activeNow.today) },
    { label: 'Active in 7 days', value: fmt(d.activeNow.d7) },
    { label: 'Stickiness', value: d.activeNow.stickiness != null ? `${d.activeNow.stickiness}%` : '—', hint: `${d.detail.label}: the average day’s active members ÷ everyone active` },
  ];
  return (
    <Panel title="Members" style={{ height: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '14px 32px', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
            {fmt(d.members.total)}
          </div>
          <div style={{ marginTop: 6 }}>
            <Comparison cur={joined.cur} prev={joined.prev} priorLabel={d.detail.priorLabel} plus fallback={`+${fmt(joined.cur)} since ${dayLabel(d.detail.start, true)}`} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px 26px', flexWrap: 'wrap' }}>
          {side.map(s => (
            <div key={s.label} title={s.hint}>
              <div style={{ fontSize: 13, color: 'var(--ink-mute)' }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 750, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>
      <MembersChart points={d.growth} unit={d.unit} />
    </Panel>
  );
}

/** Only what's wrong. The page leaves this out when `problems` is empty. */
function NeedsAttention({ problems }: { problems: AdminDashboard['attention'] }) {
  return (
    <Panel
      title="Needs attention"
      action={<span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--status-warning)' }}>{problems.length} to check</span>}
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {problems.map((c, i) => {
          const { icon: Icon, color } = STATUS_ICON[c.status];
          const row = (
            <div style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', alignItems: 'flex-start' }}>
              <Icon style={{ width: 17, height: 17, color, flexShrink: 0, marginTop: 1 }} strokeWidth={2.2} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>{c.label}</div>
                {c.detail && <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', marginTop: 1 }}>{c.detail}</div>}
              </div>
              {c.href && <ChevronRight style={{ width: 16, height: 16, color: 'var(--ink-mute)', flexShrink: 0, marginTop: 1 }} />}
            </div>
          );
          return c.href
            ? <Link key={c.id} href={c.href} style={{ textDecoration: 'none' }}>{row}</Link>
            : <div key={c.id}>{row}</div>;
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
  return (
    <Panel
      title="From App Store to active"
      sub="Impressions and downloads come from App Store Connect, about 2 days behind. Accounts include web sign-ups, so that step can pass 100%."
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: 10 }}>
        {steps.map((s, i) => (
          <div key={s.label} style={{ position: 'relative', background: 'var(--surface-alt)', borderRadius: 12, padding: '12px 14px', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: 13, color: 'var(--ink-mute)', whiteSpace: 'nowrap' }}>{i + 1}. {s.label}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', margin: '2px 0' }}>{s.value}</div>
            <div className="lg:min-h-[2lh]" style={{ fontSize: 12.5, color: i ? 'var(--ink-soft)' : 'var(--ink-mute)', fontWeight: i ? 600 : 500 }}>{s.note}</div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function SignupSteps({ d }: { d: AdminDashboard }) {
  return (
    <Panel
      title="Where people leave sign-up"
      sub="The last screen someone was on when they stopped for an hour or more. Anonymous, and people who already had an account aren’t counted. The website starts counting once someone picks a way to sign up."
    >
      {d.signupSteps.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nobody has started signing up in this range.</p>
      ) : (
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          {d.signupSteps.map(g => (
            <div key={g.where} style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ink)' }}>{g.where === 'app' ? 'App' : 'Website'}</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', margin: '1px 0 8px' }}>
                {fmt(g.started)} started, {fmt(g.joined)} joined, {fmt(g.left)} left{g.started > g.joined + g.left ? `, ${fmt(g.started - g.joined - g.left)} still going` : ''}
              </div>
              {g.steps.map(s => (
                <div key={s.step} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderTop: '0.5px solid var(--hairline-soft)' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>{SIGNUP_STEP_LABEL[s.step]}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>
                      {fmt(s.reached)} got here{s.problem ? `. Most common error: ${signupProblemLabel(s.problem)}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 15, fontWeight: 750, color: s.left ? 'var(--ink)' : 'var(--ink-mute)', fontVariantNumeric: 'tabular-nums' }}>{fmt(s.left)} left</div>
                    {s.left > 0 && <div style={{ fontSize: 12, color: 'var(--ink-mute)' }}>{pctOf(s.left, s.reached)}</div>}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function DownloadsByDevice({ d }: { d: AdminDashboard }) {
  const parts = d.appStore.devices.map(x => ({ label: x.device, value: x.downloads }));
  return (
    <Panel title="Downloads by device" style={{ height: '100%' }}>
      {parts.length > 0
        ? <Pie parts={parts} label="Downloads by device" narrow />
        : <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-mute)' }}>No device breakdown yet.</p>}
    </Panel>
  );
}

function InstallLinks({ d }: { d: AdminDashboard }) {
  const rows = d.installLinks;
  return (
    <Panel
      title="Install links"
      sub={`${d.detail.label}. ` + "Taps on each parkquest.me link, and first-time App Store downloads that came through it. Downloads come from App Store Connect, about 2 days behind."}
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
    <Panel title="Most-visited parks" sub="All time, with members’ average rating" action={<PanelLink href="/admin/parks">All parks →</PanelLink>}>
      {d.topParks.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>No visits logged yet.</p>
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

/** The top of the Activity tab: the same rows, links, and events. */
function LatestActivity({ events }: { events: ActivityEvent[] }) {
  return (
    <Panel title="Latest activity" style={{ height: '100%' }} action={<PanelLink href="/admin/activity">Open activity →</PanelLink>}>
      {events.length === 0
        ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing in the last 30 days.</p>
        : <LatestRows events={events} />}
    </Panel>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/');
  const range = parseDashboardRange((await searchParams).range);
  const [d, latest, health, alerts] = await Promise.all([
    getAdminDashboard(range),
    getRecentActivity(6),
    getStoredHealth().catch(() => null),
    getAdminAlertSettings(admin.id).catch(() => ({ push_signups: false, push_health: false })),
  ]);
  const since = `Since ${dayLabel(d.detail.start, true)}`;
  const a = d.appStore;
  const problems = d.attention.filter(c => c.status !== 'ok');

  const subtitle = range === 'today'
    ? <>{dayLabel(d.start)}, since midnight Eastern. Below the top cards, the last 7 days</>
    : d.priorLabel
      ? <>{dayLabel(d.start)} – {dayLabel(d.end)}, compared with the {d.rangeLabel} before</>
      : <>Everything since {dayLabel(d.start, true)}</>;

  return (
    <>
      <AdminPageHeader title="Dashboard" subtitle={subtitle} actions={<RangeControl value={range} basePath="/admin" ranges={DASHBOARD_RANGES} />} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="flex flex-col gap-3">
          <AppHealthBar initial={health} alerts={alerts} />
          <UsageBar />
        </div>

        <TopRow d={d} />

        {problems.length > 0 && <NeedsAttention problems={problems} />}

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="min-w-0 lg:col-span-3"><MembersHero d={d} /></div>
          <div className="min-w-0 lg:col-span-2"><LatestActivity events={latest} /></div>
        </div>

        <div>
          <SectionTitle range={d.detail.label}>App Store</SectionTitle>
          <AppStoreTiles d={d} />
          <div className="grid gap-4 lg:grid-cols-4">
            <div className="min-w-0 lg:col-span-3"><Funnel d={d} /></div>
            <DownloadsByDevice d={d} />
          </div>
        </div>

        <SignupSteps d={d} />

        <InstallLinks d={d} />

        <div>
          <SectionTitle range={d.detail.label}>Engagement</SectionTitle>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {ENGAGEMENT.map(m => (
              <StatTile key={m.key} label={m.label} value={fmt(d.periods[m.key].cur)} href={m.href}
                compare={<Comparison cur={d.periods[m.key].cur} prev={d.periods[m.key].prev} priorLabel={d.detail.priorLabel} fallback={since} />}>
                <Sparkline values={d.series.map(s => s[m.key])} />
              </StatTile>
            ))}
          </div>
        </div>

        <Panel title="When people use ParkQuest" sub={`${d.detail.label}: every action and app open, by day and hour (Eastern)`}>
          <DayHourHeatmap cells={d.heatmap} />
        </Panel>

        <Panel title="The last 12 months" sub="Days with at least one active member">
          <YearCalendar days={d.calendar} />
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <TopParks d={d} />
          <Panel title="Downloads and sign-ups" sub={`${d.detail.label}, on two separate scales`}>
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
      </div>
    </>
  );
}
