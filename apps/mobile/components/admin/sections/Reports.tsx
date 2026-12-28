import { useState } from 'react';
import { Alert, Pressable, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { EnrichedReport } from '@parkquest/types';
import { STATIC as C, colorStr } from '@/lib/palette';
import { actOnReport, getAdminReports } from '@/lib/api';
import { getAdminPage, useAdminRange } from '@/lib/adminPages';
import {
  AdminScreen, BAD, Chips, Comparison, GOOD, Panel, Pill, REASON_LABEL, RangeHeader, Row, Tile, TileGrid,
  ago, fmt, st, useAdminData, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';

// The app's admin reports (v2.1 redesign, item 58): Open / Dismissed /
// Actioned, "All clear" when the queue is empty, recently resolved and time
// to resolve. The summary is the web admin's (/api/admin/pages/reports); the
// queue and its actions are the endpoints the live app already uses.

const STATUSES = ['open', 'dismissed', 'actioned'] as const;
type Status = (typeof STATUSES)[number];
const LABEL: Record<Status, string> = { open: 'Open', dismissed: 'Dismissed', actioned: 'Actioned' };
type Action = 'dismiss' | 'remove_content' | 'ban_user';

/** "40 min", "5 h", "3 days". */
function duration(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} days`;
}

const kind = (t: string) => (t === 'user' ? 'Profile' : t === 'post' ? 'Post' : 'Comment');

export default function Reports() {
  const range = useAdminRange();
  const [status, setStatus] = useState<Status>('open');
  const sum = useAdminData(tok => getAdminPage(tok, 'reports', range), [range]);
  const queue = useAdminData(tok => getAdminReports(tok, status), [status]);
  const [done, setDone] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const s = sum.data;
  const b = s?.bounds;
  const since = b ? rangeSince(b) : undefined;

  const act = async (r: EnrichedReport, a: Action) => {
    setBusy(r.id);
    try {
      const tok = await queue.token();
      if (!tok) return;
      await actOnReport(tok, r.id, a);
      setDone(prev => ({ ...prev, [r.id]: a === 'dismiss' ? 'Dismissed' : a === 'remove_content' ? 'Content removed' : 'User banned' }));
      sum.refresh();
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const confirm = (r: EnrichedReport, a: Action) => {
    if (a === 'dismiss') { act(r, a); return; }
    const what = kind(r.target_type).toLowerCase();
    Alert.alert(
      a === 'remove_content' ? `Delete this ${what}?` : `Ban ${r.target_username ? `@${r.target_username}` : 'this person'}?`,
      a === 'remove_content' ? 'It goes for good, and the report is marked actioned.' : 'They’re signed out and can’t sign back in until you unban them.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: a === 'remove_content' ? `Delete ${what}` : 'Ban user', style: 'destructive', onPress: () => act(r, a) },
      ],
    );
  };

  const refresh = () => { sum.refresh(); queue.refresh(); };
  const list = queue.data ?? [];

  return (
    <AdminScreen refreshing={sum.refreshing || queue.refreshing} onRefresh={refresh} loading={sum.loading || queue.loading} error={sum.error ?? queue.error}>
      <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
      {s && b && (
        <TileGrid>
          <Tile label="Open now" value={fmt(s.byStatus.open)}
            compare={<Text style={[st.compare, { color: s.byStatus.open ? BAD : GOOD }]}>
              {s.byStatus.open ? `Oldest waiting ${s.oldestOpen ? ago(s.oldestOpen).replace(' ago', '') : ''}` : 'All clear'}
            </Text>} />
          <Tile label="New reports" value={fmt(s.added.cur)} compare={<Comparison {...s.added} priorLabel={b.priorLabel} goodWhenUp={false} fallback={since} />} />
          <Tile label="Resolved" value={fmt(s.resolved.cur)} compare={<Comparison {...s.resolved} priorLabel={b.priorLabel} fallback={since} />} />
          <Tile label="Time to resolve" value={s.medianHours.cur != null ? duration(s.medianHours.cur) : '—'}
            compare={s.medianHours.cur != null && s.medianHours.prev != null && b.priorLabel
              ? <Text style={[st.compare, { color: s.medianHours.cur <= s.medianHours.prev ? GOOD : BAD }]}>
                  {s.medianHours.cur <= s.medianHours.prev ? '↓' : '↑'} median <Text style={st.compareMute}>vs {duration(s.medianHours.prev)} {b.priorLabel}</Text>
                </Text>
              : <Text style={st.compareMute}>{s.medianHours.cur != null ? 'Median' : `Nothing resolved ${rangeDuring(b)}`}</Text>} />
          <Tile label="All time" value={fmt(s.byStatus.open + s.byStatus.dismissed + s.byStatus.actioned)}
            compare={<Text style={st.compareMute}>{fmt(s.byStatus.actioned)} actioned · {fmt(s.byStatus.dismissed)} dismissed</Text>} />
        </TileGrid>
      )}

      <Chips items={STATUSES.map(k => ({ key: k, label: LABEL[k], count: s?.byStatus[k] }))} value={status} onChange={k => { setStatus(k); }} />

      <Panel>
        {queue.data && list.length === 0 ? (
          status === 'open' ? (
            <View style={{ alignItems: 'center', paddingVertical: 28 }}>
              <Ionicons name="shield-checkmark-outline" size={30} color={colorStr(GOOD)} />
              <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink, marginTop: 8 }}>All clear</Text>
              <Text style={[st.rowMeta, { fontSize: 14 }]}>Nothing is waiting for a decision.</Text>
            </View>
          ) : <Text style={st.empty}>No {LABEL[status].toLowerCase()} reports.</Text>
        ) : list.map((r, i) => (
          <ReportCard key={r.id} r={r} first={i === 0} busy={busy === r.id} done={done[r.id]} onAct={a => confirm(r, a)} />
        ))}
        {list.length === 100 && <Text style={[st.rowMeta, { paddingTop: 10 }]}>Showing the latest 100.</Text>}
      </Panel>

      {s && (
        <Panel title="Recently resolved">
          {s.recent.length === 0 ? <Text style={st.empty}>Nothing resolved yet.</Text> : s.recent.map((r, i) => (
            <Row key={r.id} first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.rowTitle, { fontSize: 14 }]} numberOfLines={1}>
                  {kind(r.target_type)}{r.target_username ? ` by @${r.target_username}` : ''}
                </Text>
                <Text style={st.rowMeta}>
                  {REASON_LABEL[r.reason] ?? r.reason} · resolved in {duration(r.hours)}{r.reviewer ? ` by @${r.reviewer}` : ''} · {ago(r.reviewed_at)}
                </Text>
              </View>
              <Pill tone={r.status === 'actioned' ? 'bad' : 'plain'}>{r.status === 'actioned' ? 'Actioned' : 'Dismissed'}</Pill>
            </Row>
          ))}
        </Panel>
      )}
    </AdminScreen>
  );
}

function ReportCard({ r, first, busy, done, onAct }: {
  r: EnrichedReport; first: boolean; busy: boolean; done?: string; onAct: (a: Action) => void;
}) {
  const router = useRouter();
  const open = r.status === 'open';
  const what = kind(r.target_type);
  const created = r.created_at ? new Date(r.created_at).toISOString() : null;
  const reviewed = r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null;
  const person = (u: string, style: StyleProp<TextStyle> = st.person) => (
    <Text style={style} onPress={() => router.push(`/u/${encodeURIComponent(u)}` as never)}>@{u}</Text>
  );
  return (
    <View style={[{ paddingVertical: 14, opacity: done ? 0.55 : 1 }, !first && st.rowRule]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={[st.rowTitle, { flex: 1 }]}>
          {what}{r.target_username ? <> by {person(r.target_username)}</> : null}
          <Text style={{ color: BAD, fontWeight: '600' }}> · {REASON_LABEL[r.reason] ?? r.reason}</Text>
        </Text>
        {created && <Text style={[st.rowMeta, { marginTop: 0 }]}>{ago(created)}</Text>}
      </View>
      <Text style={[st.rowMeta, { fontSize: 13.5 }]}>
        Reported by {r.reporter_username ? person(r.reporter_username, [st.person, { color: C.inkSoft }]) : 'someone without a profile'}
      </Text>
      {(r.target_photos?.length || r.target_content) ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-start' }}>
          {r.target_photos?.slice(0, 3).map((url, i) => (
            <Image key={i} source={{ uri: url }} style={{ width: 64, height: 64, borderRadius: 10 }} contentFit="cover" />
          ))}
          {r.target_content ? (
            <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: C.surfaceAlt }}>
              <Text style={{ fontSize: 14, color: C.inkSoft, lineHeight: 20 }}>{r.target_content}</Text>
            </View>
          ) : null}
        </View>
      ) : r.target_type !== 'user' && !r.target_user_id ? (
        <Text style={[st.rowMeta, { marginTop: 8 }]}>The {what.toLowerCase()} is already gone.</Text>
      ) : null}
      {r.details ? <Text style={[st.rowText, { marginTop: 8, fontSize: 13.5 }]}>“{r.details}”</Text> : null}
      {r.target_type === 'post' && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/p/${r.target_id}` as never)} style={{ marginTop: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: C.visited }}>Open post</Text>
        </Pressable>
      )}
      {open && !done ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <ActionButton label="Dismiss" icon="checkmark" disabled={busy} onPress={() => onAct('dismiss')} />
          {r.target_type !== 'user' && (
            <ActionButton label={`Remove ${what.toLowerCase()}`} icon="trash-outline" bad disabled={busy} onPress={() => onAct('remove_content')} />
          )}
          <ActionButton label="Ban user" icon="remove-circle-outline" bad disabled={busy} onPress={() => onAct('ban_user')} />
        </View>
      ) : (
        <Text style={[st.rowMeta, { marginTop: 10 }]}>
          {done ?? (r.status === 'dismissed' ? 'Dismissed' : 'Actioned')}{!done && reviewed ? ` ${ago(reviewed)}` : ''}
        </Text>
      )}
    </View>
  );
}

function ActionButton({ label, icon, bad, disabled, onPress }: {
  label: string; icon: React.ComponentProps<typeof Ionicons>['name']; bad?: boolean; disabled?: boolean; onPress: () => void;
}) {
  const color = colorStr(bad ? BAD : C.inkSoft);
  return (
    <Pressable accessibilityRole="button"
      onPress={onPress} disabled={disabled}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 0.5, borderColor: bad ? BAD : C.hairline, backgroundColor: C.surface, opacity: disabled ? 0.5 : 1 }}
    >
      <Ionicons name={icon} size={14} color={color} />
      <Text style={{ fontSize: 13.5, fontWeight: '600', color: bad ? BAD : C.inkSoft }}>{label}</Text>
    </Pressable>
  );
}
