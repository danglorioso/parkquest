import {
  ActivityIndicator, PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, TouchableOpacity, View,
  useWindowDimensions, type ColorValue, type LayoutChangeEvent, type StyleProp, type ViewStyle,
} from 'react-native';
import { Text } from '@/components/Text';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { STATIC as C, colorStr, dyn, useColors } from '@/lib/palette';
import { useLargeText } from '@/lib/responsive';
import { ADMIN_RANGES, setAdminRange, type DashboardRange } from '@/lib/adminPages';

// The app's admin kit (v2.1 redesign, item 58), after the web admin's
// components/admin/kit.tsx: the gold "Admin mode" bar, the range control,
// stat tiles that compare each number with the period before, and the park
// page's cards. Plain sentence-case words; no tracked caps or icon boxes.

export const GOLD_INK = dyn('#8A5D1B', '#E0B454');
export const GOOD = C.visited;
export const BAD = dyn('#C0392B', '#E2685A');
export const WARN = dyn('#B7791F', '#E0A84A');

const BODY_MAX = 960;

// ── Formatting ──────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const fmt = (n: number) => n.toLocaleString('en-US');

/** "Dec 4", or "Dec 4, 2026". */
export function dayLabel(day: string, withYear = false) {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}

/** "3 pm" for an Eastern hour, 0 to 23. */
export function hourLabel(h: number) {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
}

/** "Dec 4" for a day, "Week of Dec 1" for a week, "3–4 pm" for an hour ("15"). */
export function bucketLabel(bucket: string, unit: 'day' | 'week' | 'hour') {
  if (unit === 'hour') {
    const h = Number(bucket);
    const [a, ap] = hourLabel(h).split(' ');
    const [b, bp] = hourLabel((h + 1) % 24).split(' ');
    return ap === bp ? `${a}–${b} ${bp}` : `${a} ${ap}–${b} ${bp}`;
  }
  return unit === 'week' ? `Week of ${dayLabel(bucket)}` : dayLabel(bucket);
}

/** The range as a phrase after a verb: "today", "in 30 days". */
export function rangeDuring(b: { range: string; label: string; during?: string }) {
  return b.during ?? (b.range === 'today' ? 'today' : `in ${b.label.toLowerCase()}`);
}

/** A comparison's fallback when there's no prior period: "Since midnight" for today, or "Since Dec 1, 2026". */
export function rangeSince(b: { range: string; start: string }) {
  return b.range === 'today' ? 'Since midnight' : `Since ${dayLabel(b.start, true)}`;
}

const ET_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const ET_TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

/** Today's YYYY-MM-DD in Eastern time. */
export const todayET = () => ET_DAY.format(new Date());

/** "3:05 pm", Eastern. */
export function etTime(iso: string) {
  return ET_TIME.format(new Date(iso)).replace(/\s?AM$/, ' am').replace(/\s?PM$/, ' pm');
}

/** "Today", "Yesterday" or "Wed, Dec 9". */
export function dayHeading(day: string, today: string) {
  if (day === today) return 'Today';
  const [y, m, d] = day.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const [ty, tm, td] = today.split('-').map(Number);
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - t) / 86_400_000);
  if (diff === 1) return 'Yesterday';
  return `${DOW[new Date(t).getUTCDay()]}, ${dayLabel(day, y !== ty)}`;
}

/** "3m ago", "5h ago", "4d ago", then "Dec 4". */
export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d}d ago` : dayLabel(iso.slice(0, 10));
}

/** "A", "A and B", "A, B and C". */
export function listOf(items: string[]) {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function pctOf(n: number, of: number) {
  if (of <= 0) return null;
  const p = (n / of) * 100;
  return p >= 10 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
}

export function fmtBytes(bytes: number): string {
  if (bytes >= 1000 ** 3) return `${(bytes / 1000 ** 3).toFixed(2)} GB`;
  if (bytes >= 1000 ** 2) return `${(bytes / 1000 ** 2).toFixed(1)} MB`;
  return `${Math.round(bytes / 1000)} KB`;
}

// ── Data ────────────────────────────────────────────────────────────────────

/**
 * Loads on focus and whenever `deps` change; pull to refresh. Keeps the last
 * result on screen while a new range loads (`loading` dims it).
 */
export function useAdminData<T>(load: (token: string) => Promise<T>, deps: unknown[]) {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render — keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (pull: boolean) => {
    const id = ++seq.current;
    setLoading(true);
    if (pull) setRefreshing(true);
    try {
      const tok = await getTokenRef.current();
      if (!tok) return;
      const r = await load(tok);
      if (id === seq.current) { setData(r); setError(null); }
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : 'Couldn’t load this');
    } finally {
      if (id === seq.current) setLoading(false);
      if (pull) setRefreshing(false);
    }
  }, deps);

  useFocusEffect(useCallback(() => { run(false); }, [run]));

  const token = useCallback(() => getTokenRef.current(), []);
  return { data, setData, error, loading, refreshing, refresh: () => run(true), token };
}

/**
 * Page 1 through useAdminData, then more pages appended on "Show more".
 * Resets to page 1 whenever `deps` change.
 */
export function useAdminPaged<T extends { hasMore: boolean }, I>(
  load: (token: string, page: number) => Promise<T>, items: (r: T) => I[], deps: unknown[],
) {
  const first = useAdminData(tok => load(tok, 1), deps);
  const [more, setMore] = useState<{ key: unknown; page: number; items: I[]; hasMore: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // `more` belongs to page 1's result: a new first page drops it.
  const fresh = more && more.key === first.data ? more : null;
  const all = first.data ? [...items(first.data), ...(fresh?.items ?? [])] : [];
  const hasMore = fresh ? fresh.hasMore : !!first.data?.hasMore;

  const loadMore = async () => {
    if (loadingMore || !hasMore || !first.data) return;
    setLoadingMore(true);
    try {
      const tok = await first.token();
      if (!tok) return;
      const page = (fresh?.page ?? 1) + 1;
      const r = await load(tok, page);
      setMore({ key: first.data, page, items: [...(fresh?.items ?? []), ...items(r)], hasMore: r.hasMore });
    } catch (e) {
      console.error('Admin load more failed:', e);
    } finally {
      setLoadingMore(false);
    }
  };
  return { ...first, all, hasMore, loadMore, loadingMore };
}

// ── Screen ──────────────────────────────────────────────────────────────────

/** The gold strip every admin screen starts with, as on the web admin. */
export function AdminBar() {
  return (
    <View style={st.bar}>
      <Ionicons name="shield-checkmark" size={16} color={colorStr(GOLD_INK)} />
      <Text style={st.barTitle}>Admin mode</Text>
    </View>
  );
}

export function AdminScreen({ children, refreshing, onRefresh, loading, error }: {
  children: React.ReactNode; refreshing: boolean; onRefresh: () => void; loading?: boolean; error?: string | null;
}) {
  return (
    <>
      <View style={st.screen}>
        <AdminBar />
        <ScrollView
          contentContainerStyle={st.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <View style={st.body}>
            {error && <Text style={st.error}>Couldn’t load this: {error}. Pull to try again.</Text>}
            {children}
          </View>
        </ScrollView>
        {loading && !refreshing && (
          <View pointerEvents="none" style={st.spinner}><ActivityIndicator color={C.inkMute} /></View>
        )}
      </View>
    </>
  );
}

/** The screen's date span under the range control. */
type RangeList = readonly { key: DashboardRange; label: string }[];

export function RangeHeader({ value, start, end, priorLabel, rangeLabel, ranges }: {
  value: DashboardRange; start?: string; end?: string; priorLabel?: string | null; rangeLabel?: string; ranges?: RangeList;
}) {
  const sub = !start ? ' ' : value === 'today'
    ? `${dayLabel(start)}, since midnight Eastern`
    : priorLabel && end
      ? `${dayLabel(start)} – ${dayLabel(end)}, compared with the ${rangeLabel ?? ADMIN_RANGES.find(r => r.key === value)?.label.toLowerCase()} before`
      : `Everything since ${dayLabel(start, true)}`;
  return (
    <View style={{ gap: 8 }}>
      <RangeControl value={value} ranges={ranges} />
      <Text style={st.sub}>{sub}</Text>
    </View>
  );
}

export function RangeControl({ value, ranges = ADMIN_RANGES }: { value: DashboardRange; ranges?: RangeList }) {
  return (
    <View style={st.segTrack}>
      {ranges.map(r => {
        const on = r.key === value;
        return (
          <Pressable accessibilityRole="button" key={r.key} onPress={() => setAdminRange(r.key)} style={[st.seg, on && st.segOn]}>
            <Text style={[st.segText, on && st.segTextOn]}>{r.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Numbers ─────────────────────────────────────────────────────────────────

/** "↑ +21 vs +17 prior 30 days", green when it's good news, red when it isn't. */
export function Comparison({ cur, prev, priorLabel, fallback, goodWhenUp = true, plus, percent }: {
  cur: number | null; prev: number | null; priorLabel: string | null | undefined;
  fallback?: string; goodWhenUp?: boolean; plus?: boolean; percent?: boolean;
}) {
  if (cur == null || prev == null || !priorLabel) {
    return fallback ? <Text style={st.compareMute} numberOfLines={2}>{fallback}</Text> : null;
  }
  const f = (n: number) => (percent ? `${n.toFixed(1)}%` : `${plus && n > 0 ? '+' : ''}${fmt(n)}`);
  if (cur === prev) return <Text style={st.compareMute} numberOfLines={2}>Same as {priorLabel}</Text>;
  const up = cur > prev;
  const good = up === goodWhenUp;
  // Something added is good news even when it's fewer than last time: only the arrow turns red.
  const gained = !!plus && goodWhenUp && cur > 0;
  return (
    <Text style={[st.compare, { color: good ? GOOD : BAD }]} numberOfLines={2}>
      {up ? '↑' : '↓'} <Text style={gained && { color: GOOD }}>{f(cur)}</Text> <Text style={st.compareMute}>vs {f(prev)} {priorLabel}</Text>
    </Text>
  );
}

/** `alert` turns the tile red, for something waiting on an admin. */
export function Tile({ label, value, compare, onPress, alert, children }: {
  label: string; value: React.ReactNode; compare?: React.ReactNode; onPress?: () => void; alert?: boolean; children?: React.ReactNode;
}) {
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {alert && <Ionicons name="warning" size={15} color={colorStr(BAD)} />}
        <Text style={[st.tileLabel, { flexShrink: 1 }, alert && { color: BAD, fontWeight: '700' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
      </View>
      <Text style={[st.tileValue, alert && { color: BAD }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {compare}
      {children}
    </>
  );
  return onPress
    ? <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[st.tile, alert && st.tileAlert]} accessibilityRole="button">{body}</TouchableOpacity>
    : <View style={[st.tile, alert && st.tileAlert]} accessible>{body}</View>;
}

/** Tiles two across on a phone, more on an iPad. */
export function TileGrid({ children, min = 150 }: { children: React.ReactNode; min?: number }) {
  const [w, setW] = useState(0);
  const cols = Math.max(2, Math.min(5, Math.floor((w + 10) / (min + 10))));
  const tileW = w > 0 ? (w - 10 * (cols - 1)) / cols : undefined;
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View
      onLayout={e => { const nw = Math.round(e.nativeEvent.layout.width); if (nw !== w) setW(nw); }}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}
    >
      {items.map((c, i) => {
        // A lone tile on the last row takes the whole row rather than leaving a hole.
        const lone = items.length % cols === 1 && i === items.length - 1;
        return <View key={i} style={{ width: lone ? '100%' : tileW ?? '48%' }}>{c}</View>;
      })}
    </View>
  );
}

// ── Cards ───────────────────────────────────────────────────────────────────

/** The park page's section card. With `onToggle`, tapping the title row opens and closes it. */
export function Panel({ title, sub, aside, link, onLink, children, flush, open = true, onToggle }: {
  title?: string; sub?: string; aside?: React.ReactNode; link?: string; onLink?: () => void;
  children: React.ReactNode; flush?: boolean; open?: boolean; onToggle?: () => void;
}) {
  const T = useColors();
  if (onToggle) {
    return (
      <View style={[st.panel, open && flush && { paddingBottom: 6 }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} hitSlop={12} style={[st.panelHead, !open && { marginBottom: 0 }]}>
          <Text style={st.panelTitle}>{title}</Text>
          <View style={{ flex: 1 }} />
          {aside}
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colorStr(C.inkMute)} />
        </Pressable>
        {open && sub && <Text style={st.panelSub}>{sub}</Text>}
        {open && children}
      </View>
    );
  }
  return (
    <View style={[st.panel, flush && { paddingBottom: 6 }]}>
      {(title || aside || link) && (
        <View style={st.panelHead}>
          {title && <Text style={st.panelTitle}>{title}</Text>}
          <View style={{ flex: 1 }} />
          {aside}
          {link && onLink && (
            <Pressable accessibilityRole="button" onPress={onLink} hitSlop={8}>
              <Text style={[st.panelLink, { color: T.primary }]}>{link}</Text>
            </Pressable>
          )}
        </View>
      )}
      {sub && <Text style={st.panelSub}>{sub}</Text>}
      {children}
    </View>
  );
}

/** A row inside a Panel, with a hairline above all but the first. */
export function Row({ first, onPress, children, style }: {
  first?: boolean; onPress?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const s = [st.row, !first && st.rowRule, style];
  return onPress
    ? <TouchableOpacity activeOpacity={0.6} onPress={onPress} style={s} accessibilityRole="button">{children}</TouchableOpacity>
    : <View style={s}>{children}</View>;
}

const STATUS_CARD = {
  loading: { tone: C.inkMute, style: null },
  ok: { tone: GOOD, style: { backgroundColor: dyn('#ECF0E2', '#22281E'), borderColor: dyn('#B9CDB6', '#3A5140') } },
  warn: { tone: WARN, style: { backgroundColor: dyn('#F7EBCF', '#33291A'), borderWidth: 1.5, borderColor: WARN } },
  bad: { tone: BAD, style: { backgroundColor: dyn('#F8E3DA', '#3A211C'), borderWidth: 1.5, borderColor: BAD } },
};
export type StatusState = keyof typeof STATUS_CARD;

/**
 * A bar at the top of the dashboard: green with a check while all is well,
 * amber or red with a flag when something needs a look. With `expanded` it
 * folds open around its children; otherwise tapping it opens something else.
 */
export function StatusCard({ title, state, status, line, hint, expanded, onPress, children }: {
  title: string; state: StatusState; status: string; line: string; hint?: string; expanded?: boolean;
  onPress: () => void; children?: React.ReactNode;
}) {
  const large = useLargeText();
  const { tone, style } = STATUS_CARD[state];
  // Centered at the right, or under the title at large text sizes, where they don't fit side by side.
  const statusText = <Text style={{ fontSize: 15, fontWeight: '700', color: tone }}>{status}</Text>;
  return (
    <View style={[st.panel, { flexGrow: 0, paddingVertical: 12 }, style]}>
      <Pressable
        onPress={onPress}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${status}, ${line}`}
        accessibilityHint={hint}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: state === 'loading' ? undefined : tone, alignItems: 'center', justifyContent: 'center' }}>
          {state === 'loading'
            ? <ActivityIndicator color={C.inkMute} />
            : <Ionicons name={state === 'ok' ? 'checkmark-sharp' : 'flag'} size={state === 'ok' ? 22 : 18} color={colorStr(C.surface)} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{title}</Text>
          {large && statusText}
          <Text style={{ fontSize: 13, color: C.inkMute, marginTop: 1 }} numberOfLines={3}>{line}</Text>
        </View>
        {!large && statusText}
        {expanded === undefined ? <Chevron /> : <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colorStr(C.inkMute)} />}
      </Pressable>
      {children}
    </View>
  );
}

export function Chevron() {
  return <Ionicons name="chevron-forward" size={16} color={colorStr(C.inkMute)} />;
}

/** Filter chips with counts; they wrap rather than scroll. */
export function Chips<K extends string>({ items, value, onChange }: {
  items: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(it => {
        const on = it.key === value;
        return (
          <Pressable accessibilityRole="button" key={it.key} onPress={() => onChange(it.key)} style={[st.chip, on && st.chipOn]}>
            <Text style={[st.chipText, on && st.chipTextOn]}>
              {it.label}
              {it.count != null && <Text style={[st.chipCount, on && st.chipTextOn]}>  {fmt(it.count)}</Text>}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type PillTone = 'good' | 'info' | 'warn' | 'bad' | 'plain';

const PILL_FG: Record<PillTone, ColorValue> = {
  good: GOOD, info: dyn('#2F5D7A', '#7FB2D4'), warn: WARN, bad: BAD, plain: C.inkMute,
};
const PILL_BG: Record<PillTone, ColorValue> = {
  good: dyn('rgba(47,122,74,0.12)', 'rgba(93,181,130,0.16)'),
  info: dyn('rgba(47,93,122,0.12)', 'rgba(127,178,212,0.16)'),
  warn: dyn('rgba(183,121,31,0.13)', 'rgba(224,168,74,0.16)'),
  bad: dyn('rgba(192,57,43,0.12)', 'rgba(226,104,90,0.16)'),
  plain: C.hairlineSoft,
};

export function Pill({ tone, children }: { tone: PillTone; children: React.ReactNode }) {
  return (
    <View style={[st.pill, { backgroundColor: PILL_BG[tone] }]}>
      <Text style={[st.pillText, { color: PILL_FG[tone] }]}>{children}</Text>
    </View>
  );
}

/** A thin horizontal fill, 0–1. */
export function Meter({ value, color = GOOD, width }: { value: number; color?: ColorValue; width?: number }) {
  return (
    <View style={[st.meter, width != null ? { width } : { alignSelf: 'stretch' }]}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
    </View>
  );
}

const SPLIT_SHADES = [1, 0.62, 0.34, 0.16];

/** One bar split into parts, with a legend of counts and shares. */
export function SplitBar({ parts, color }: { parts: { label: string; value: number }[]; color?: ColorValue }) {
  const T = useColors();
  const c = color ?? T.primary;
  const total = parts.reduce((s, p) => s + p.value, 0);
  const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  return (
    <View>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: C.surfaceAlt, gap: 2 }}>
        {parts.map((p, i) => p.value > 0 && (
          <View key={p.label} style={{ width: `${pct(p.value)}%`, backgroundColor: c, opacity: SPLIT_SHADES[i] ?? 0.1 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 6, marginTop: 10 }}>
        {parts.map((p, i) => (
          <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c, opacity: SPLIT_SHADES[i] ?? 0.1 }} />
            <Text style={{ fontSize: 13.5, color: C.inkSoft }}>
              {p.label} <Text style={{ color: C.ink, fontWeight: '700' }}>{fmt(p.value)}</Text>
              {total > 0 ? <Text style={st.mute}> {Math.round(pct(p.value))}%</Text> : null}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A slice from one share of the circle to another (0 to 1, clockwise from the top), in a 100 × 100 box. */
function slicePath(from: number, to: number) {
  const at = (t: number) => `${(50 + 50 * Math.sin(t * 2 * Math.PI)).toFixed(3)} ${(50 - 50 * Math.cos(t * 2 * Math.PI)).toFixed(3)}`;
  return `M50 50L${at(from)}A50 50 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}Z`;
}

/** A pie with its counts and shares: beside it on an iPad and under it on a phone, unless `row` says which. `muted` parts ("Not recorded") are gray. */
export function Pie({ parts, label, row }: { parts: { label: string; value: number; muted?: boolean }[]; label: string; row?: boolean }) {
  const T = useColors();
  const isWide = useIsWide();
  const wide = row ?? isWide;
  const MUTED = colorStr(dyn('#C4BCAD', '#5C564B'));
  const PIE_COLORS = [T.primary, T.accent, colorStr(dyn('#D89A3A', '#E0B454')), '#6E94AD', '#A98A6E'];
  const total = parts.reduce((s, p) => s + p.value, 0);
  let hue = 0;
  let from = 0;
  const slices = parts.map(p => {
    const share = total > 0 ? p.value / total : 0;
    const s = { ...p, share, from, color: p.muted ? MUTED : PIE_COLORS[hue++ % PIE_COLORS.length] };
    from += share;
    return s;
  });
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: wide ? 24 : 16 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        <Svg width={wide ? 140 : 120} height={wide ? 140 : 120} viewBox="-1 -1 102 102">
          {total === 0 && <Circle cx={50} cy={50} r={50} fill={colorStr(C.surfaceAlt)} />}
          {slices.filter(s => s.value > 0).map(s => s.share === 1
            ? <Circle key={s.label} cx={50} cy={50} r={50} fill={s.color} />
            : <Path key={s.label} d={slicePath(s.from, s.from + s.share)} fill={s.color} stroke={colorStr(C.surface)} strokeWidth={1.2} strokeLinejoin="round" />)}
        </Svg>
      </View>
      <View style={wide ? { flex: 1, gap: 8 } : { alignSelf: 'stretch', gap: 8 }}>
        {slices.map(s => (
          <View key={s.label} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: s.color }} />
            <Text style={{ flex: 1, fontSize: 13.5, color: C.inkSoft }}>{s.label}</Text>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: C.ink, fontVariant: ['tabular-nums'] }}>{fmt(s.value)}</Text>
            {total > 0 && <Text style={{ minWidth: 34, textAlign: 'right', fontSize: 13, color: C.inkMute, fontVariant: ['tabular-nums'] }}>{Math.round(s.share * 100)}%</Text>}
          </View>
        ))}
      </View>
    </View>
  );
}

/** How a report's reason reads. */
export const REASON_LABEL: Record<string, string> = {
  spam: 'Spam', harassment: 'Harassment', inappropriate: 'Inappropriate', impersonation: 'Impersonation',
  misleading: 'Misleading or fake', blocked: 'Blocked by someone', other: 'Other',
};

/** A search field in the card style. */
export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return (
    <View style={st.search}>
      <Ionicons name="search" size={16} color={colorStr(C.inkMute)} />
      <TextInput
        value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colorStr(C.inkMute)}
        autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search"
        style={st.searchInput}
      />
    </View>
  );
}

export function ShowMore({ hasMore, loading, onPress }: { hasMore: boolean; loading: boolean; onPress: () => void }) {
  if (!hasMore) return null;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={loading} style={st.more}>
      {loading ? <ActivityIndicator color={C.inkMute} /> : <Text style={st.moreText}>Show more</Text>}
    </Pressable>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <Text style={st.empty}>{children}</Text>;
}

// ── Charts ──────────────────────────────────────────────────────────────────

/** Which bar a finger is on, for a chart `n` bars wide. Lifting it clears the bar. */
export function useScrub(n: number) {
  const [width, setWidth] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const geo = useRef({ width: 0, n: 0 });
  geo.current = { width, n };
  const responder = useMemo(() => {
    const at = (x: number) => {
      const { width: w, n } = geo.current;
      if (w <= 0 || n === 0) return;
      setScrub(Math.min(n - 1, Math.max(0, Math.floor((x / w) * n))));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => at(e.nativeEvent.locationX),
      onPanResponderMove: e => at(e.nativeEvent.locationX),
      onPanResponderRelease: () => setScrub(null),
      onPanResponderTerminate: () => setScrub(null),
    });
  }, []);
  return {
    width, handlers: responder.panHandlers,
    // A new range can have fewer bars than the one being touched.
    scrub: scrub != null && scrub < n ? scrub : null,
    onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width),
  };
}

/** A tooltip centered on `x`, `bottom` above the chart's floor, kept on the chart's card. */
export function ChartTip({ x, bottom, width, title, rows = [] }: {
  x: number; bottom: number; width: number; title: string;
  /** The legend's own mark, what it is, and the number. */
  rows?: { mark?: React.ReactNode; label: string; value: string }[];
}) {
  const [w, setW] = useState(0);
  const left = Math.max(-10, Math.min(x - w / 2, width - w + 10));
  return (
    // As wide as the chart, so the text never wraps to fit where it stands.
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, width, bottom, zIndex: 2, alignItems: 'flex-start' }}>
      <View
        onLayout={e => setW(e.nativeEvent.layout.width)}
        style={{ opacity: w > 0 ? 1 : 0, transform: [{ translateX: left }], backgroundColor: C.ink, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6 }}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: C.bg }} numberOfLines={1}>{title}</Text>
        {rows.map(r => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 }}>
            <View style={{ width: 14, alignItems: 'center' }}>{r.mark}</View>
            <Text style={{ flexGrow: 1, fontSize: 12, fontWeight: '500', color: C.bg, opacity: 0.85 }} numberOfLines={1}>{r.label}</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: C.bg, paddingLeft: 10, fontVariant: ['tabular-nums'] }} numberOfLines={1}>{r.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Columns you can scrub: press and drag to read a bucket's value in the line
 * above the chart. Null values are a gap (Apple hasn't published that day).
 */
export function BarChart({ data, height = 110, color = GOOD, label, idle, ends }: {
  data: { bucket: string; value: number | null }[];
  height?: number; color?: ColorValue;
  /** The tooltip for one bucket. */
  label: (bucket: string, value: number | null) => string;
  /** The line above the chart: what the bars are. */
  idle?: string;
  /** The axis's first and last labels, when buckets aren't days ("12 am", "11 pm"). */
  ends?: [string, string];
}) {
  const max = Math.max(1, ...data.map(d => d.value ?? 0));
  const { width, scrub, handlers, onLayout } = useScrub(data.length);
  const active = scrub != null ? data[scrub] : null;
  const gap = data.length > 40 ? 1 : 2;
  return (
    <View>
      {idle && <Text style={st.chartLine} numberOfLines={1}>{idle}</Text>}
      <View
        onLayout={onLayout}
        style={{ flexDirection: 'row', alignItems: 'flex-end', gap, height, zIndex: 1 }}
        {...handlers}
      >
        {data.map((d, i) => (
          <View key={d.bucket} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            {d.value != null && (
              <View style={{
                height: Math.max((d.value / max) * height, d.value > 0 ? 3 : 1),
                borderRadius: 2,
                backgroundColor: d.value > 0 ? color : C.hairline,
                opacity: scrub != null && scrub !== i ? 0.35 : 1,
              }} />
            )}
          </View>
        ))}
        {active && scrub != null && (
          <ChartTip x={((scrub + 0.5) / data.length) * width} bottom={((active.value ?? 0) / max) * height + 8} width={width} title={label(active.bucket, active.value)} />
        )}
      </View>
      {data.length > 0 && (
        <View style={st.axis}>
          <Text style={st.axisText}>{ends ? ends[0] : dayLabel(data[0].bucket)}</Text>
          <Text style={st.axisText}>Peak {fmt(max)}</Text>
          <Text style={st.axisText}>{ends ? ends[1] : dayLabel(data[data.length - 1].bucket)}</Text>
        </View>
      )}
    </View>
  );
}

/** A small line with a soft fill. */
export function Sparkline({ values, height = 30, color = GOOD }: { values: (number | null)[]; height?: number; color?: ColorValue }) {
  const n = values.length;
  if (n < 2) return <View style={{ height }} />;
  const w = 100;
  const max = Math.max(1, ...values.map(v => v ?? 0));
  const x = (i: number) => (i / (n - 1)) * w;
  const y = (v: number) => height - 2 - (v / max) * (height - 4);
  let line = '';
  values.forEach((v, i) => {
    if (v == null) return;
    line += `${line && values[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`;
  });
  const pts = values.map((v, i) => (v == null ? null : `${x(i).toFixed(2)},${y(v).toFixed(2)}`)).filter(Boolean);
  const area = `M0,${height} L${pts.join(' L')} L${w},${height} Z`;
  const c = colorStr(color);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" style={{ marginTop: 8 }}>
      <Path d={area} fill={c} fillOpacity={0.12} />
      <Path d={line} stroke={c} strokeWidth={1.6} fill="none" vectorEffect="non-scaling-stroke" />
    </Svg>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

export const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 16,
    backgroundColor: dyn('#EEE0C4', '#322917'),
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: dyn('rgba(216,154,58,0.45)', 'rgba(217,166,62,0.45)'),
  },
  barTitle: { fontSize: 14, fontWeight: '700', color: C.ink },
  scroll: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48 },
  body: { width: '100%', maxWidth: BODY_MAX, alignSelf: 'center', gap: 16 },
  spinner: { position: 'absolute', top: 52, right: 16 },
  error: { fontSize: 14, color: BAD },
  sub: { fontSize: 13.5, color: C.inkMute, lineHeight: 19 },

  segTrack: { flexDirection: 'row', padding: 3, borderRadius: 11, backgroundColor: C.surfaceAlt, borderWidth: 0.5, borderColor: C.hairline },
  seg: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segOn: { backgroundColor: C.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 13.5, fontWeight: '600', color: C.inkMute },
  segTextOn: { color: C.ink, fontWeight: '700' },

  compare: { fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  compareMute: { fontSize: 12.5, fontWeight: '500', color: C.inkMute, lineHeight: 17 },

  tile: {
    flexGrow: 1, // Tiles in a row match the tallest.
    backgroundColor: C.surface, borderRadius: 14, borderWidth: 0.5, borderColor: C.hairline,
    paddingHorizontal: 14, paddingVertical: 13, minHeight: 104,
  },
  tileAlert: { backgroundColor: dyn('#F8E3DA', '#3A211C'), borderWidth: 1.5, borderColor: BAD, paddingHorizontal: 13, paddingVertical: 12 },
  tileLabel: { fontSize: 13.5, fontWeight: '500', color: C.inkMute },
  tileValue: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4, marginTop: 2, marginBottom: 3, fontVariant: ['tabular-nums'] },

  panel: { flexGrow: 1, backgroundColor: C.surface, borderRadius: 18, borderWidth: 0.5, borderColor: C.hairline, padding: 16 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  panelTitle: { fontSize: 18, fontWeight: '800', color: C.ink, letterSpacing: -0.2, flexShrink: 1 },
  panelSub: { fontSize: 13.5, color: C.inkMute, lineHeight: 19, marginTop: -4, marginBottom: 12 },
  panelLink: { fontSize: 14, fontWeight: '600' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: C.ink, letterSpacing: -0.2, marginTop: 4 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.hairline },
  rowTitle: { fontSize: 15, fontWeight: '600', color: C.ink },
  rowMeta: { fontSize: 13, color: C.inkMute, marginTop: 2, lineHeight: 18 },
  rowText: { fontSize: 14.5, color: C.inkSoft, lineHeight: 20 },
  person: { fontWeight: '600', color: C.ink },
  mute: { color: C.inkMute },
  dayHead: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 4, marginBottom: 2 },

  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 13.5, fontWeight: '600', color: C.inkSoft },
  chipCount: { fontSize: 13, fontWeight: '500', color: C.inkMute },
  chipTextOn: { color: C.bg },

  pill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '600' },

  meter: { height: 6, borderRadius: 3, backgroundColor: C.surfaceAlt, overflow: 'hidden' },
  more: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, borderWidth: 0.5, borderColor: C.hairline, backgroundColor: C.surface, minWidth: 120, alignItems: 'center' },
  moreText: { fontSize: 14, fontWeight: '600', color: C.inkSoft },
  empty: { fontSize: 14, color: C.inkMute, paddingVertical: 6 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline },
  searchInput: { flex: 1, fontSize: 15, color: C.ink, paddingVertical: 0 },

  chartLine: { fontSize: 13, color: C.inkMute, marginBottom: 8, height: 18 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 11.5, color: C.inkMute },
});

export function useIsWide() {
  return useWindowDimensions().width >= 700;
}
