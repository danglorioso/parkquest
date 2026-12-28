import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C, colorStr } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { getAdminUsage, type AdminUsage, type AdminUsageMeter } from '@/lib/api';
import { DASHBOARD_RANGES, getAdminDashboard, useDashboardRange, type AdminDashboard, type CheckStatus } from '@/lib/adminPages';
import {
  AdminScreen, BAD, BarChart, Chevron, Comparison, GOOD, Meter, Panel, Pie, RangeHeader, Row, Sparkline, Tile, TileGrid, WARN,
  bucketLabel, dayLabel, fmt, fmtBytes, pctOf, st, useAdminData, useIsWide,
} from '@/components/admin/AdminKit';
import { ActivityRow, fold, fromLatest } from '@/components/admin/ActivityRows';
import { sectionOf, useAdminLink } from '@/components/admin/AdminNav';
import { statesLabel } from '@/lib/stateNames';
import { AppHealthTile } from '@/components/admin/AppHealth';
import { MembersChart } from '@/components/admin/MembersChart';
import { ActiveNow } from '@/components/admin/ActiveNow';

// The app's admin dashboard (v2.1 redesign, item 58), on the web dashboard's
// data (/api/admin/dashboard) and words. The range control drives every
// number; each one is compared with the period of the same length before it.

const STATUS_ICON: Record<CheckStatus, { name: React.ComponentProps<typeof Ionicons>['name']; color: typeof GOOD }> = {
  ok: { name: 'checkmark-circle', color: GOOD },
  warn: { name: 'alert-circle', color: WARN },
  bad: { name: 'close-circle', color: BAD },
};

const ENGAGEMENT = [
  { key: 'visits', label: 'Visits logged', href: '/admin/visits' },
  { key: 'posts', label: 'Posts', href: '/admin/posts' },
  { key: 'likes', label: 'Likes', href: '/admin/activity' },
  { key: 'comments', label: 'Comments', href: '/admin/activity' },
  { key: 'friendships', label: 'New friendships', href: '/admin/activity' },
  { key: 'badges', label: 'Badges earned', href: '/admin/badges' },
] as const;

export default function Dashboard() {
  const go = useAdminLink();
  const range = useDashboardRange();
  const dash = useAdminData(tok => getAdminDashboard(tok, range), [range]);
  const d = dash.data;
  const wide = useIsWide();

  // Usage doesn't change with the range: load it once.
  const [usage, setUsage] = useState<AdminUsage | null>(null);
  const loadedUsage = useRef(false);
  useEffect(() => {
    if (loadedUsage.current) return;
    loadedUsage.current = true;
    dash.token().then(tok => { if (tok) return getAdminUsage(tok).then(setUsage); }).catch(() => {});
  }, [dash.token]);

  return (
    <AdminScreen refreshing={dash.refreshing} onRefresh={dash.refresh} loading={dash.loading} error={dash.error}>
      <RangeHeader value={range} start={d?.start} end={d?.end} priorLabel={d?.priorLabel} rangeLabel={d?.rangeLabel} ranges={DASHBOARD_RANGES} />
      {d && (
        <View style={{ gap: 16, opacity: dash.loading && d.range !== range ? 0.5 : 1 }}>
          <TopTiles d={d} go={go} />
          <NeedsAttention d={d} go={go} />
          {wide ? (
            <>
              <Split side={<AppHealthTile />}><Members d={d} /></Split>
              <Split side={<DownloadsByDevice d={d} />}><Funnel d={d} /></Split>
            </>
          ) : (
            <>
              <Members d={d} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}><AppHealthTile /></View>
                <View style={{ flex: 1 }}><DownloadsByDevice d={d} /></View>
              </View>
              <Funnel d={d} />
            </>
          )}
          <InstallLinks d={d} />

          <Text accessibilityRole="header" style={st.sectionTitle}>Engagement</Text>
          <TileGrid>
            {ENGAGEMENT.map(m => (
              <Tile key={m.key} label={m.label} value={fmt(d.periods[m.key].cur)} onPress={() => go(m.href)}
                compare={d.today
                  ? <Comparison cur={d.today.counts[m.key].cur} prev={d.today.counts[m.key].prev} priorLabel="yesterday by now" />
                  : <Comparison cur={d.periods[m.key].cur} prev={d.periods[m.key].prev} priorLabel={d.priorLabel} fallback={d.range === 'today' ? 'Today' : `Since ${dayLabel(d.start, true)}`} />}>
                {!d.today && <Sparkline values={d.series.map(s => s[m.key])} />}
              </Tile>
            ))}
          </TileGrid>

          <Panel title="When people use ParkQuest" sub="Every action and app open in the range, by day and hour (Eastern)">
            <DayHourHeatmap cells={d.heatmap} />
          </Panel>
          <Calendar d={d} />
          <TopParks d={d} go={go} />
          <Panel title="Downloads and sign-ups" sub="Two separate charts on their own scales">
            <View style={{ gap: 18 }}>
              <View>
                <Text style={st.rowTitle}>Downloads <Text style={[st.mute, { fontWeight: '500' }]}>· {fmt(d.appStore.downloads.cur)}</Text></Text>
                <BarChart height={72} color={C.bucket} data={d.series.map(s => ({ bucket: s.bucket, value: s.downloads }))}
                  idle="First-time downloads. The last 2 days fill in later."
                  label={(b, v) => `${bucketLabel(b, d.unit)} · ${v == null ? 'Not in yet' : `${fmt(v)} download${v === 1 ? '' : 's'}`}`} />
              </View>
              <View>
                <Text style={st.rowTitle}>Sign-ups <Text style={[st.mute, { fontWeight: '500' }]}>· {fmt(d.periods.signups.cur)}</Text></Text>
                <BarChart height={72} data={d.series.map(s => ({ bucket: s.bucket, value: s.signups }))}
                  idle="New accounts, web and app"
                  label={(b, v) => `${bucketLabel(b, d.unit)} · ${fmt(v ?? 0)} sign-up${v === 1 ? '' : 's'}`} />
              </View>
            </View>
          </Panel>
          <LatestActivity d={d} go={go} />
          <Panel title="Usage and limits">
            {usage ? (
              <View style={{ gap: 16 }}>
                <Gauge label="Database" used={usage.database.used_bytes} limit={usage.database.limit_bytes}
                  detail={usage.database.approximate ? 'Neon · this database’s live size' : 'Neon free plan'} />
                <Gauge label="Photo storage" used={usage.storage.used_bytes} limit={usage.storage.limit_bytes}
                  detail={`R2 · ${fmt(usage.storage.object_count)} objects`} />
                {usage.services?.some(s => s.meters.some(m => m.pace)) ? (
                  <Text style={st.rowMeta}>The line on a bar is where an even pace would be now. Past it, you’re using it faster than the cycle allows.</Text>
                ) : null}
                {usage.services?.map(s => (
                  <View key={s.id} style={{ gap: 12 }}>
                    <Text style={[st.rowTitle, { fontWeight: '700' }]}>{s.name}{s.plan ? <Text style={st.rowMeta}>  {s.plan}</Text> : null}</Text>
                    {s.problem ? <Text style={st.rowMeta}>{s.problem}</Text> : null}
                    {s.meters.map(m => <ServiceMeter key={m.label} {...m} />)}
                  </View>
                ))}
              </View>
            ) : <Text style={st.empty}>Loading…</Text>}
          </Panel>
        </View>
      )}
    </AdminScreen>
  );
}

/** An iPad row: three quarters, and a quarter beside it at the same height. */
function Split({ children, side }: { children: React.ReactNode; side: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 16 }}>
      <View style={{ flex: 3, minWidth: 0 }}>{children}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{side}</View>
    </View>
  );
}

/** "+4 today" under a tile, green when there's something new. */
function TodayCount({ n, tone = GOOD }: { n: number; tone?: typeof GOOD }) {
  return n > 0
    ? <Text style={[st.compare, { color: tone }]}>+{fmt(n)} today</Text>
    : <Text style={st.compareMute}>None today</Text>;
}

/** Today counts what's new since midnight Eastern; longer ranges compare with the period before. */
function TopTiles({ d, go }: { d: AdminDashboard; go: (href: string) => void }) {
  const isToday = d.range === 'today';
  const a = d.appStore;
  const since = `since ${dayLabel(d.start, true)}`;
  // Apple hasn't reported today yet, so Today shows its latest complete day.
  const last = d.appStoreLatest;
  const lastDay = last && <Text style={st.compareMute} numberOfLines={2}>{dayLabel(last.day)}, Apple’s latest</Text>;
  const conversion = isToday ? last?.conversion.cur : a.conversion.cur;
  const open = d.reports.open;
  return (
    <TileGrid>
      {/* Live, then the range's own total. Today has the last 7 days under it. */}
      <Tile label="Active members" value={<ActiveNow initial={d.activeNow.m15} />} onPress={() => go('/admin/activity')}
        compare={isToday
          ? <>
              <Text style={[st.compare, { color: C.inkSoft }]}>{fmt(d.activeNow.today)} today</Text>
              <Text style={st.compareMute}>{fmt(d.activeNow.d7)} in 7 days</Text>
            </>
          : <>
              <Text style={[st.compare, { color: C.inkSoft }]}>{fmt(d.periods.active.cur)} {d.priorLabel ? `in ${d.rangeLabel}` : since}</Text>
              <Comparison cur={d.periods.active.cur} prev={d.periods.active.prev} priorLabel={d.priorLabel} />
            </>} />
      <Tile label="Members" value={fmt(d.members.total)} onPress={() => go('/admin/users')}
        compare={isToday
          ? <TodayCount n={d.members.added.cur} />
          : <Comparison cur={d.members.added.cur} prev={d.members.added.prev} priorLabel={d.priorLabel} plus fallback={`+${fmt(d.members.added.cur)} ${since}`} />} />
      <Tile label="Downloads" value={isToday ? (last ? fmt(last.downloads.cur) : '—') : fmt(a.downloads.cur)}
        compare={isToday
          ? <>{lastDay}{last && <Comparison cur={last.downloads.cur} prev={last.downloads.prev} priorLabel="the day before" />}</>
          : <Comparison cur={a.downloads.cur} prev={a.downloads.prev} priorLabel={d.priorLabel} fallback="App Store" />} />
      <Tile label="App Store conversion" value={conversion != null ? `${conversion.toFixed(1)}%` : '—'}
        compare={isToday
          ? <>{lastDay}{last && <Comparison cur={last.conversion.cur} prev={last.conversion.prev} priorLabel="the day before" percent />}</>
          : <Comparison cur={a.conversion.cur} prev={a.conversion.prev} priorLabel={d.priorLabel} percent fallback="Downloads ÷ unique impressions" />} />
      <Tile label={open > 0 ? 'Reports to review' : 'Open reports'} value={fmt(open)} onPress={() => go('/admin/reports')} alert={open > 0}
        compare={isToday
          ? <TodayCount n={d.reports.added.cur} tone={BAD} />
          : <Comparison cur={d.reports.added.cur} prev={d.reports.added.prev} priorLabel={d.priorLabel} plus goodWhenUp={false} fallback={`${fmt(d.reports.added.cur)} reported so far`} />} />
    </TileGrid>
  );
}

function Members({ d }: { d: AdminDashboard }) {
  // Today still shows the last 7 days: one day alone would be a single bar.
  const isToday = d.range === 'today';
  const joined = (d.growth ?? []).reduce((n, g) => n + g.signups, 0);
  const side = [
    { label: 'Active now', value: fmt(d.activeNow.m15) },
    { label: 'Active today', value: fmt(d.activeNow.today) },
    { label: 'In 7 days', value: fmt(d.activeNow.d7) },
    ...(isToday ? [] : [{ label: 'Stickiness', value: d.activeNow.stickiness != null ? `${d.activeNow.stickiness}%` : '—' }]),
  ];
  return (
    <Panel title="Members">
      <Text style={{ fontSize: 40, fontWeight: '800', color: C.ink, letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{fmt(d.members.total)}</Text>
      <View style={{ marginTop: 4 }}>
        <Comparison cur={d.members.added.cur} prev={d.members.added.prev} priorLabel={d.priorLabel} plus
          fallback={isToday ? (d.growth ? `+${fmt(joined)} in the last 7 days` : `+${fmt(d.members.added.cur)} today`) : `+${fmt(d.members.added.cur)} since ${dayLabel(d.start, true)}`} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 10 }}>
        {side.map(s => (
          <View key={s.label} style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, color: C.inkMute }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{s.label}</Text>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.ink, fontVariant: ['tabular-nums'] }}>{s.value}</Text>
          </View>
        ))}
      </View>
      <Text style={[st.rowMeta, { marginTop: 0, marginBottom: 14 }]}>Now is the last 15 minutes.{isToday ? '' : ' Stickiness is the average day’s active members ÷ the range’s.'}</Text>
      {d.growth
        ? <MembersChart points={d.growth} unit={d.unit} />
        : <Text style={st.empty}>The chart shows up once the website is updated.</Text>}
    </Panel>
  );
}

/** Only what's wrong; nothing at all when every check passes. */
function NeedsAttention({ d, go }: { d: AdminDashboard; go: (href: string) => void }) {
  const problems = d.attention.filter(c => c.status !== 'ok');
  if (problems.length === 0) return null;
  return (
    <Panel
      flush
      title="Needs attention"
      aside={<Text style={{ fontSize: 14, fontWeight: '600', color: WARN }}>{problems.length} to check</Text>}
    >
      {problems.map((c, i) => {
        const icon = STATUS_ICON[c.status];
        // Web admin pages the app doesn't have (email health) aren't links here.
        const href = c.href && sectionOf(c.href) ? c.href : null;
        return (
          <Row key={c.id} first={i === 0} onPress={href ? () => go(href) : undefined} style={{ alignItems: 'flex-start' }}>
            <Ionicons name={icon.name} size={18} color={colorStr(icon.color)} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.rowText, { color: C.ink, fontWeight: '600' }]}>{c.label}</Text>
              {c.detail && <Text style={st.rowMeta}>{c.detail}</Text>}
            </View>
            {href && <Chevron />}
          </Row>
        );
      })}
    </Panel>
  );
}

function InstallLinks({ d }: { d: AdminDashboard }) {
  return (
    <Panel
      flush
      title="Install links"
      sub="Taps on each parkquest.me link, and first-time App Store downloads that came through it. Downloads come from App Store Connect, about 2 days behind."
    >
      {d.installLinks.map((r, i) => {
        const taps = r.taps.ios + r.taps.android + r.taps.other;
        return (
          <Row key={r.campaign} first={i === 0}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.rowTitle} numberOfLines={1}>{r.word ? `parkquest.me/${r.word}` : r.campaign}</Text>
              <Text style={st.rowMeta} numberOfLines={1}>{r.where}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', minWidth: 64 }}>
              <Text style={[st.rowTitle, { fontVariant: ['tabular-nums'] }]}>{fmt(taps)}</Text>
              <Text style={[st.rowMeta, { marginTop: 0 }]}>{taps === 1 ? 'tap' : 'taps'}{taps > 0 ? ` · ${fmt(r.taps.ios)} iPhone` : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', minWidth: 72 }}>
              <Text style={[st.rowTitle, { fontVariant: ['tabular-nums'] }]}>{fmt(r.downloads)}</Text>
              <Text style={[st.rowMeta, { marginTop: 0 }]}>{r.downloads === 1 ? 'download' : 'downloads'}</Text>
            </View>
          </Row>
        );
      })}
    </Panel>
  );
}

function DownloadsByDevice({ d }: { d: AdminDashboard }) {
  const parts = d.appStore.devices.map(x => ({ label: x.device, value: x.downloads }));
  return (
    <Panel title="Downloads by device">
      {parts.length > 0
        ? <Pie parts={parts} label="Downloads by device" narrow />
        : <Text style={st.empty}>None reported for this range yet.</Text>}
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
    >
      {steps.map((s, i) => (
        <Row key={s.label} first={i === 0}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.rowTitle}>{i + 1}. {s.label}</Text>
            <Text style={st.rowMeta}>{s.note}</Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] }}>{s.value}</Text>
        </Row>
      ))}
    </Panel>
  );
}

// ── Day × hour heatmap (Eastern) ────────────────────────────────────────────

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOW_LONG = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];

function hourName(h: number) {
  const v = h % 12 === 0 ? 12 : h % 12;
  return `${v} ${h < 12 ? 'am' : 'pm'}`;
}
/** "8–9 pm", "11 am–12 pm". */
function hourSpan(h: number) {
  const [an, ap] = hourName(h).split(' ');
  const [bn, bp] = hourName((h + 1) % 24).split(' ');
  return ap === bp ? `${an}–${bn} ${bp}` : `${an} ${ap}–${bn} ${bp}`;
}

const HEAT_OPACITY = [0, 0.18, 0.36, 0.55, 0.77, 1];

function DayHourHeatmap({ cells }: { cells: AdminDashboard['heatmap'] }) {
  const { grid, max, byDay, byHour, total } = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
    for (const c of cells) if (c.dow >= 1 && c.dow <= 7 && c.hour >= 0 && c.hour < 24) grid[c.dow - 1][c.hour] = c.count;
    const byDay = grid.map(r => r.reduce((a, b) => a + b, 0));
    const byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0));
    return { grid, max: Math.max(1, ...grid.flat()), byDay, byHour, total: byDay.reduce((a, b) => a + b, 0) };
  }, [cells]);
  const [pick, setPick] = useState<{ d: number; h: number } | null>(null);

  let best = { d: 0, h: 0, v: -1 };
  grid.forEach((r, d) => r.forEach((v, h) => { if (v > best.v) best = { d, h, v }; }));
  const busiestDay = byDay.indexOf(Math.max(...byDay));
  const quietHour = byHour.indexOf(Math.min(...byHour));
  const level = (v: number) => (v <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((v / max) * 5))));

  return (
    <View>
      <Text style={[st.chartLine, pick && { color: C.ink, fontWeight: '600' }]} numberOfLines={1}>
        {pick ? `${DOW_LONG[pick.d]}, ${hourSpan(pick.h)} · ${fmt(grid[pick.d][pick.h])}` : 'Tap a square for its count'}
      </Text>
      {grid.map((r, d) => (
        <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 2 }}>
          <Text style={{ width: 30, fontSize: 11, color: C.inkMute }}>{DOW[d]}</Text>
          {r.map((v, h) => {
            const lv = level(v);
            const on = pick?.d === d && pick?.h === h;
            return (
              <Pressable
                key={h}
                onPress={() => setPick(on ? null : { d, h })}
                accessibilityRole="button"
                accessibilityLabel={`${DOW_LONG[d]}, ${hourSpan(h)}, ${fmt(v)}`}
                accessibilityState={{ selected: on }}
                style={{ flex: 1, aspectRatio: 1, borderRadius: 2, backgroundColor: on ? C.ink : lv ? GOOD : C.hairlineSoft, opacity: on ? 1 : lv ? HEAT_OPACITY[lv] : 1 }}
              />
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', marginLeft: 32, marginTop: 2 }}>
        {[0, 6, 12, 18].map(h => <Text key={h} style={{ flex: 1, fontSize: 11, color: C.inkMute }}>{hourName(h).replace(' ', '')}</Text>)}
      </View>
      {total > 0 && (
        <View style={{ marginTop: 12, gap: 6 }}>
          {[
            { label: 'Busiest hour', value: `${DOW_LONG[best.d]}, ${hourSpan(best.h)}` },
            { label: 'Busiest day', value: DOW_LONG[busiestDay] },
            { label: 'Quietest hour', value: hourSpan(quietHour) },
          ].map(c => (
            <Text key={c.label} style={{ fontSize: 13.5, color: C.inkMute }}>{c.label} <Text style={{ color: C.ink, fontWeight: '600' }}>{c.value}</Text></Text>
          ))}
        </View>
      )}
    </View>
  );
}

// ── Calendar ────────────────────────────────────────────────────────────────

function addDays(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Weeks as columns, Monday on top; a phone shows the last 6 months. */
function Calendar({ d }: { d: AdminDashboard }) {
  const wide = useIsWide();
  const weeks = wide ? 53 : 26;
  const { cols, max, activeDays } = useMemo(() => {
    const counts = new Map(d.calendar.map(c => [c.day.slice(0, 10), c.count]));
    const sorted = d.calendar.map(c => c.day.slice(0, 10)).sort();
    const last = sorted.length ? sorted[sorted.length - 1] : d.end;
    const end = last > d.end ? last : d.end;
    const [y, m, dd] = end.split('-').map(Number);
    const dow = (new Date(Date.UTC(y, m - 1, dd)).getUTCDay() + 6) % 7; // Mon = 0
    const firstMonday = addDays(end, -dow - (weeks - 1) * 7);
    const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, r) => {
      const day = addDays(firstMonday, w * 7 + r);
      return day > end ? null : { day, count: counts.get(day) ?? 0 };
    }));
    const flat = cols.flat().filter(Boolean) as { day: string; count: number }[];
    return { cols, max: Math.max(1, ...flat.map(c => c.count)), activeDays: flat.filter(c => c.count > 0).length };
  }, [d.calendar, d.end, weeks]);
  const [pick, setPick] = useState<{ day: string; count: number } | null>(null);
  return (
    <Panel title={wide ? 'The last 12 months' : 'The last 6 months'} sub="Days with at least one active member">
      <Text style={[st.chartLine, pick && { color: C.ink, fontWeight: '600' }]} numberOfLines={1}>
        {pick ? `${dayLabel(pick.day, true)} · ${fmt(pick.count)} active` : `${fmt(activeDays)} active days`}
      </Text>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {cols.map((col, w) => (
          <View key={w} style={{ flex: 1, gap: 2 }}>
            {col.map((c, r) => {
              if (!c) return <View key={r} style={{ aspectRatio: 1 }} />;
              const lv = c.count <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((c.count / max) * 5)));
              const on = pick?.day === c.day;
              return (
                <Pressable
                  key={r}
                  onPress={() => setPick(on ? null : c)}
                  accessibilityRole="button"
                  accessibilityLabel={`${dayLabel(c.day, true)}, ${fmt(c.count)} active`}
                  accessibilityState={{ selected: on }}
                  style={{ aspectRatio: 1, borderRadius: 2, backgroundColor: on ? C.ink : lv ? GOOD : C.hairlineSoft, opacity: on ? 1 : lv ? HEAT_OPACITY[lv] : 1 }}
                />
              );
            })}
          </View>
        ))}
      </View>
    </Panel>
  );
}

// ── Top parks ───────────────────────────────────────────────────────────────

function TopParks({ d, go }: { d: AdminDashboard; go: (href: string) => void }) {
  const max = Math.max(1, ...d.topParks.map(p => p.visits));
  return (
    <Panel flush title="Top parks" link="All parks" onLink={() => go('/admin/parks')}>
      {d.topParks.length === 0 ? <Text style={st.empty}>No visits in this range yet.</Text> : d.topParks.map((p, i) => {
        const state = statesLabel(p.states, 20);
        return (
          <Row key={p.park_code} first={i === 0} onPress={() => go(`/park/${p.park_code}`)}>
            <View style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              {p.image_url
                ? <Image source={{ uri: npsImage(p.image_url) }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" />
                : <Ionicons name="leaf-outline" size={18} color={colorStr(C.inkMute)} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.rowTitle} numberOfLines={1}>{p.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 }}>
                <Meter value={p.visits / max} width={70} />
                <Text style={[st.rowMeta, { marginTop: 0, flexShrink: 1 }]} numberOfLines={1}>
                  {fmt(p.visits)} visit{p.visits === 1 ? '' : 's'}{state ? ` · ${state}` : ''}
                </Text>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', minWidth: 54 }}>
              {p.rating != null ? (
                <>
                  <Text style={{ fontSize: 14.5, fontWeight: '700', color: C.ink }}><Text style={{ color: C.bucket }}>★</Text> {p.rating.toFixed(1)}</Text>
                  <Text style={[st.rowMeta, { marginTop: 0 }]}>{p.ratings} rating{p.ratings === 1 ? '' : 's'}</Text>
                </>
              ) : <Text style={st.rowMeta}>No ratings</Text>}
            </View>
          </Row>
        );
      })}
    </Panel>
  );
}

function LatestActivity({ d, go }: { d: AdminDashboard; go: (href: string) => void }) {
  const groups = fold(fromLatest(d.latest)).slice(0, 8);
  return (
    <Panel flush title="Latest activity" link="Open activity" onLink={() => go('/admin/activity')}>
      {groups.length === 0
        ? <Text style={st.empty}>Nothing yet.</Text>
        : groups.map((g, i) => <ActivityRow key={`${g[0].type}-${g[0].at}-${i}`} g={g} first={i === 0} when="ago" />)}
    </Panel>
  );
}

function ServiceMeter({ label, amount, ratio, detail, pace }: AdminUsageMeter) {
  const pct = (ratio ?? 0) * 100;
  // With a cycle to compare against, 90% used on the last day is fine.
  const color = pace && (pace.projected !== null || pace.level > 0)
    ? [GOOD, WARN, BAD, BAD][pace.level]
    : pct > 85 ? BAD : pct > 60 ? WARN : GOOD;
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8, marginBottom: ratio === null ? 2 : 6 }}>
        <Text style={st.rowTitle}>{label}</Text>
        <Text style={{ fontSize: 13, color: C.inkSoft }}>{amount}{ratio === null ? '' : ` · ${pct.toFixed(pct > 0 && pct < 1 ? 2 : 1)}%`}</Text>
      </View>
      {ratio === null ? null : (
        <View>
          <Meter value={Math.min(ratio, 1)} color={color} />
          {pace ? (
            <View style={{
              position: 'absolute', top: -4, bottom: -4, left: `${pace.elapsed * 100}%`, marginLeft: -2.5, width: 5,
              borderRadius: 2.5, borderWidth: 1.5, borderColor: C.surface, backgroundColor: C.ink,
            }} />
          ) : null}
        </View>
      )}
      {detail ? <Text style={st.rowMeta}>{detail}</Text> : null}
      {pace?.text ? <Text style={[st.rowMeta, pace.level > 0 && { color, fontWeight: '600' }]}>{pace.text}</Text> : null}
    </View>
  );
}

function Gauge({ label, used, limit, detail }: { label: string; used: number; limit: number; detail?: string }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const color = pct > 85 ? BAD : pct > 60 ? WARN : GOOD;
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <Text style={st.rowTitle}>{label}</Text>
        <Text style={{ fontSize: 13, color: C.inkSoft }}>
          <Text style={{ fontWeight: '700', color: C.ink }}>{fmtBytes(used)}</Text> of {fmtBytes(limit)} · {pct.toFixed(pct < 1 ? 2 : 1)}%
        </Text>
      </View>
      <Meter value={pct / 100} color={color} />
      {detail && <Text style={st.rowMeta}>{detail}</Text>}
    </View>
  );
}
