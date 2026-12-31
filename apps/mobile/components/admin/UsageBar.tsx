import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { useSectionFocus } from '@/components/admin/AdminNav';
import { STATIC as C, useColors } from '@/lib/palette';
import { getAdminUsage, type AdminUsage, type AdminUsageMeter } from '@/lib/api';
import { BAD, GOOD, Meter, StatusCard, WARN, fmt, fmtBytes, st } from '@/components/admin/AdminKit';

// Usage and limits, under App health at the top of the app's admin dashboard.
// Closed while every plan limit has room. When one is close to running out, or
// on pace to, it opens by itself and shows only the limits in trouble, with
// the rest behind "Show all".

interface Service { id: string; name: string; plan: string; problem?: string; meters: AdminUsageMeter[] }

/** The services as the server sends them, with the two storage sizes added. */
function servicesOf(u: AdminUsage): Service[] {
  const size = (label: string, used: number, limit: number, detail?: string): AdminUsageMeter =>
    ({ label, amount: `${fmtBytes(used)} of ${fmtBytes(limit)}`, ratio: limit > 0 ? used / limit : 0, detail });
  // With a note, the plan has no storage allowance to measure against.
  const db: AdminUsageMeter = u.database.note
    ? { label: 'Database size', amount: fmtBytes(u.database.used_bytes), ratio: null, detail: u.database.note }
    : size('Database size', u.database.used_bytes, u.database.limit_bytes, u.database.approximate ? 'This database’s live size' : undefined);
  const sent: Service[] = u.services ?? [];
  const services = sent.some(s => s.id === 'neon')
    ? sent.map(s => (s.id === 'neon' ? { ...s, meters: [...s.meters, db] } : s))
    : [{ id: 'neon', name: 'Neon (database)', plan: '', meters: [db] }, ...sent];
  return [...services, {
    id: 'r2', name: 'Cloudflare R2 (photos)', plan: 'Free plan',
    meters: [size('Photo storage', u.storage.used_bytes, u.storage.limit_bytes, `${fmt(u.storage.object_count)} objects`)],
  }];
}

/** 0 fine, 1 getting close, 2 or 3 on pace to run out, or out. */
function levelOf({ ratio, pace }: AdminUsageMeter) {
  if (pace && (pace.projected !== null || pace.level > 0)) return pace.level;
  return ratio === null || ratio <= 0.85 ? 0 : ratio < 1 ? 1 : 2;
}
const shortName = (name: string) => name.replace(/ \(.*/, '');

export function UsageBar() {
  const T = useColors();
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [usage, setUsage] = useState<AdminUsage | null>(null);
  const [failed, setFailed] = useState(false);
  /** Null until it's tapped: open only when something needs a look. */
  const [open, setOpen] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);

  useSectionFocus(useCallback(() => {
    let live = true;
    (async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const u = await getAdminUsage(tok);
        if (live) { setUsage(u); setFailed(false); }
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; };
  }, []));

  const services = usage ? servicesOf(usage) : [];
  const alarms = services.flatMap(s => s.meters.map(m => ({ s, m, level: levelOf(m) }))).filter(a => a.level > 0)
    .sort((a, b) => b.level - a.level);
  const unchecked = services.filter(s => s.problem).map(s => shortName(s.name));
  const alarming = alarms.length > 0;
  const state = !usage ? (failed ? 'warn' : 'loading') : !alarming ? 'ok' : alarms[0].level > 1 ? 'bad' : 'warn';
  const status = !usage ? (failed ? 'Couldn’t check' : 'Loading…') : alarming ? `${alarms.length} to check` : 'All good';
  const line = !usage ? (failed ? 'Usage didn’t load' : ' ')
    : alarming ? `${shortName(alarms[0].s.name)} ${alarms[0].m.label.toLowerCase()}: ${alarms[0].m.pace?.text || alarms[0].m.amount}`
    : unchecked.length ? `Nothing near its limit · ${unchecked.join(', ')} not checked`
    : 'Nothing near its limit';

  const expanded = !!usage && (open ?? alarming);
  const onlyAlarms = alarming && !all;
  const shown = onlyAlarms
    ? services.map(s => ({ ...s, problem: undefined, meters: s.meters.filter(m => levelOf(m) > 0) })).filter(s => s.meters.length > 0)
    : services;

  return (
    <StatusCard title="Usage and limits" state={state} status={status} line={line} expanded={expanded}
      onPress={() => { if (usage) setOpen(!expanded); }}>
      {expanded && (
        <View style={{ gap: 16, marginTop: 14 }}>
          {shown.some(s => s.meters.some(m => m.pace)) && (
            <Text style={st.rowMeta}>The line on a bar is where an even pace would be now. Past it, you’re using it faster than the cycle allows.</Text>
          )}
          {shown.map(s => (
            <View key={s.id} style={{ gap: 12 }}>
              <Text style={[st.rowTitle, { fontWeight: '700' }]}>{s.name}{s.plan ? <Text style={st.rowMeta}>  {s.plan}</Text> : null}</Text>
              {s.problem ? <Text style={st.rowMeta}>{s.problem}</Text> : null}
              {s.meters.map(m => <UsageMeter key={m.label} {...m} />)}
            </View>
          ))}
          {alarming && (
            <Pressable onPress={() => setAll(!all)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
              <Text style={[st.panelLink, { color: T.primary }]}>{all ? 'Show less' : 'Show all'}</Text>
            </Pressable>
          )}
        </View>
      )}
    </StatusCard>
  );
}

function UsageMeter(m: AdminUsageMeter) {
  const { label, amount, ratio, detail, pace } = m;
  const pct = (ratio ?? 0) * 100;
  const color = [GOOD, WARN, BAD, BAD][levelOf(m)];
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
