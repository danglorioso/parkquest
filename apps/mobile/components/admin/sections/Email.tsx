import { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/Text';
import { colorStr } from '@/lib/palette';
import {
  AdminScreen, BAD, GOOD, Panel, Pill, Row, Tile, TileGrid, WARN, dayHeading, etTime, fmt, st, todayET, useAdminData, type PillTone,
} from '@/components/admin/AdminKit';
import { Btn, BtnRow, Note, confirm, useAdminAction } from '@/components/admin/AdminForm';
import { getEmailHealth, type EmailHealth } from '@/lib/adminEdit';
import { sendAdminTestEmail } from '@/lib/adminPages';

// Admin › Email, like the web's: whether ParkQuest's emails are landing, the
// numbers for the recent ones, and Resend's log. Pulling down checks again;
// the test is the only thing here that sends.

const ICON = {
  good: { name: 'checkmark-circle', color: GOOD }, warn: { name: 'warning', color: WARN }, bad: { name: 'close-circle', color: BAD },
} as const;

const STATUS: Record<string, { tone: PillTone; label: string }> = {
  delivered: { tone: 'good', label: 'Delivered' }, opened: { tone: 'good', label: 'Opened' }, clicked: { tone: 'good', label: 'Clicked' },
  sent: { tone: 'info', label: 'Sent' }, queued: { tone: 'info', label: 'Queued' }, scheduled: { tone: 'info', label: 'Scheduled' },
  delivery_delayed: { tone: 'warn', label: 'Delayed' }, bounced: { tone: 'bad', label: 'Bounced' }, complained: { tone: 'bad', label: 'Marked spam' },
  failed: { tone: 'bad', label: 'Failed' }, suppressed: { tone: 'bad', label: 'Suppressed' }, canceled: { tone: 'plain', label: 'Canceled' },
};

const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const etDayOf = (iso: string) => ET.format(new Date(iso));

function byDay(rows: EmailHealth['emails']) {
  const days: { day: string; rows: EmailHealth['emails'] }[] = [];
  for (const r of rows) {
    const day = etDayOf(r.at);
    const last = days[days.length - 1];
    if (last?.day === day) last.rows.push(r);
    else days.push({ day, rows: [r] });
  }
  return days;
}

export default function Email() {
  const res = useAdminData(getEmailHealth, []);
  const { run, busy, error } = useAdminAction();
  const [sent, setSent] = useState<string | null>(null);
  const h = res.data;
  const c = h?.counts;
  const pct = (n: number) => (c?.total ? `${Math.round((n / c.total) * 100)}%` : '—');
  const quiet = (s: string) => <Text style={st.compareMute}>{s}</Text>;
  const today = todayET();

  const test = () => confirm('Send yourself a test email?', 'It goes to your own address only.', 'Send', async () => {
    setSent(null);
    const r = await run('test', sendAdminTestEmail);
    if (!r) return;
    setSent(r.value.to);
    res.reload();
  }, false);

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      {h && c && (
        <>
          {h.configured && !h.logError && (
            <TileGrid>
              <Tile label="Recent emails" value={fmt(c.total)} compare={quiet(`The last ${fmt(c.total)} Resend kept`)} />
              <Tile label="Delivered" value={pct(c.delivered)} compare={quiet(`${fmt(c.delivered)} of ${fmt(c.total)}`)} />
              <Tile label="Opened" value={fmt(c.opened)} compare={quiet('Only if open tracking is on')} />
              <Tile label="Bounced" value={fmt(c.bounced)} compare={quiet(pct(c.bounced))} />
              <Tile label="Marked spam" value={fmt(c.complained)} compare={quiet(pct(c.complained))} />
              <Tile label="Failed or waiting" value={fmt(c.failed + c.pending)} compare={quiet(`${fmt(c.failed)} failed · ${fmt(c.pending)} waiting`)} />
            </TileGrid>
          )}

          <Panel title="Checks" sub={`${h.checks.filter(x => x.tone === 'good').length} of ${h.checks.length} passing`}>
            {h.checks.map((x, i) => (
              <Row key={x.id} first={i === 0} style={{ alignItems: 'flex-start' }}>
                <Ionicons name={ICON[x.tone].name} size={19} color={colorStr(ICON[x.tone].color)} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.rowTitle}>{x.label}</Text>
                  {(x.detail || x.at) && (
                    <Text style={st.rowMeta}>
                      {[x.detail, x.at && `${dayHeading(etDayOf(x.at), today)}, ${etTime(x.at)}`].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                </View>
              </Row>
            ))}
            {h.configured && (
              <View style={{ gap: 8, marginTop: 12 }}>
                <BtnRow><Btn icon="paper-plane-outline" label={busy ? 'Sending…' : 'Send me a test'} disabled={!!busy} onPress={test} /></BtnRow>
                {error && <Note tone="bad">{error.message}</Note>}
                {sent && <Note tone="good">Sent to {sent}. It shows in the log below once Resend has it.</Note>}
              </View>
            )}
          </Panel>

          <Panel title="Recent emails" sub={h.configured ? 'From Resend’s log, newest first. Sign-in codes come from Clerk and aren’t here.' : undefined}>
            {!h.configured ? <Text style={st.empty}>Needs the email key.</Text>
              : h.logError ? <Text style={st.empty}>Resend didn’t return the log: {h.logError}</Text>
              : h.emails.length === 0 ? <Text style={st.empty}>Nothing sent yet.</Text>
              : byDay(h.emails).map(d => (
                <View key={d.day} style={{ marginBottom: 10 }}>
                  <Text style={st.dayHead}>{dayHeading(d.day, today)}</Text>
                  {d.rows.map((r, i) => {
                    const s = STATUS[r.status] ?? { tone: 'plain' as PillTone, label: r.status };
                    return (
                      <Row key={r.id} first={i === 0}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={st.rowTitle} numberOfLines={1}>{r.subject}</Text>
                          <Text style={st.rowMeta} numberOfLines={2}>{r.kind} · {r.to} · {etTime(r.at)}</Text>
                        </View>
                        <Pill tone={s.tone}>{s.label}</Pill>
                      </Row>
                    );
                  })}
                </View>
              ))}
          </Panel>
        </>
      )}
    </AdminScreen>
  );
}
