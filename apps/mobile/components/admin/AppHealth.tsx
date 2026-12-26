import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@clerk/clerk-expo';
import { useFocusEffect } from 'expo-router';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { BAD, GOOD, Panel, Row, WARN, st } from '@/components/admin/AdminKit';
import {
  getAdminAlerts, getAdminHealth, runAdminHealth, sendAdminTestEmail, setAdminAlerts,
  type AdminAlertSettings, type AppHealth as Health, type HealthStatus,
} from '@/lib/adminPages';

// App health on the app's admin dashboard, like the web dashboard's
// (apps/web/src/components/admin/AppHealthPanel.tsx): the latest automatic
// run, Check now, a test email, and this admin's push alert switches. Collapsed
// while every check passes, and tapping its title row expands it; a problem, or
// checks that have stopped running, expands it.

const STATUS_ICON: Record<HealthStatus, { name: React.ComponentProps<typeof Ionicons>['name']; color: typeof GOOD }> = {
  ok: { name: 'checkmark-circle', color: GOOD },
  warn: { name: 'alert-circle', color: WARN },
  bad: { name: 'close-circle', color: BAD },
};

/** Automatic runs are 10 minutes apart; past this they've stopped. */
const STALE_MS = 30 * 60_000;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function since(iso: string) {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const SWITCHES: { key: 'push_signups' | 'push_health'; label: string; sub: string }[] = [
  // Sign-up alerts are under Users now (SignupAlerts.tsx).
  { key: 'push_health', label: 'App health problems', sub: 'When a check fails twice in a row, and when it’s back' },
];

export function AppHealthPanel() {
  const T = useColors();
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [health, setHealth] = useState<Health | null>(null);
  const [alerts, setAlerts] = useState<AdminAlertSettings | null>(null);
  const [checking, setChecking] = useState(false);
  // What a tap last set; null follows the checks.
  const [choice, setChoice] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<{ state: 'idle' | 'sending' | 'sent' | 'failed'; note?: string }>({ state: 'idle' });

  useFocusEffect(useCallback(() => {
    let live = true;
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok || !live) return;
      const [h, a] = await Promise.allSettled([getAdminHealth(tok), getAdminAlerts(tok)]);
      if (!live) return;
      if (h.status === 'fulfilled') setHealth(h.value);
      else setError(h.reason instanceof Error ? h.reason.message : 'Couldn’t load app health');
      if (a.status === 'fulfilled') setAlerts(a.value);
    })();
    return () => { live = false; };
  }, []));

  async function checkNow() {
    setChecking(true);
    setError(null);
    try {
      const tok = await getTokenRef.current();
      if (tok) setHealth(await runAdminHealth(tok));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The check didn’t finish');
    } finally {
      setChecking(false);
    }
  }

  async function toggle(key: keyof AdminAlertSettings, value: boolean) {
    if (!alerts) return;
    const before = alerts;
    setAlerts({ ...alerts, [key]: value });
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Signed out');
      setAlerts(await setAdminAlerts(tok, { [key]: value }));
    } catch {
      setAlerts(before);
    }
  }

  async function testEmail() {
    setEmail({ state: 'sending' });
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('Signed out');
      const r = await sendAdminTestEmail(tok);
      setEmail({ state: 'sent', note: `Sent to ${r.to}` });
    } catch (e) {
      setEmail({ state: 'failed', note: e instanceof Error ? e.message : 'Didn’t send' });
    }
  }

  const checks = health?.checks ?? [];
  const problems = checks.filter(c => c.status !== 'ok').length;
  const lastRun = health?.lastRunAt ?? null;
  const stale = health != null && (!lastRun || Date.now() - Date.parse(lastRun) > STALE_MS);
  // Still loading counts as healthy, so it doesn't open and then shut.
  const healthy = !error && (!health || (checks.length > 0 && problems === 0 && !stale));
  const open = choice ?? !healthy;
  // A new problem expands it, even if it was collapsed by hand.
  useEffect(() => setChoice(null), [healthy]);

  return (
    <Panel
      flush
      title="App health"
      open={open}
      onToggle={() => setChoice(!open)}
      sub="Checked automatically every 10 minutes. A check that fails twice in a row emails support@parkquest.me."
      aside={checks.length > 0
        ? <Text style={{ fontSize: 14, fontWeight: '600', color: colorStr(problems ? WARN : GOOD) }}>{problems ? `${problems} to check` : 'All good'}</Text>
        : undefined}
    >
      {stale && (
        <Row first style={{ alignItems: 'flex-start' }}>
          <Ionicons name="alert-circle" size={18} color={colorStr(WARN)} style={{ marginTop: 1 }} />
          <Text style={[st.rowText, { flex: 1, color: C.ink }]}>
            {lastRun
              ? `Automatic checks haven’t run since ${since(lastRun)}. Nothing will alert until they do.`
              : 'Automatic checks haven’t run yet. They start once this is live; Check now runs them here.'}
          </Text>
        </Row>
      )}

      {checks.map((c, i) => {
        const icon = STATUS_ICON[c.status];
        return (
          <Row key={c.id} first={i === 0 && !stale} style={{ alignItems: 'flex-start' }}>
            <Ionicons name={icon.name} size={18} color={colorStr(icon.color)} style={{ marginTop: 1 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.rowText, c.status !== 'ok' && { color: C.ink, fontWeight: '600' }]}>{c.label}</Text>
              {c.detail && c.status !== 'ok' && <Text style={st.rowMeta}>{c.detail}</Text>}
              {c.status !== 'ok' && <Text style={st.rowMeta}>Since {since(c.since)}</Text>}
            </View>
          </Row>
        );
      })}
      {!health && !error && <Text style={st.empty}>Loading…</Text>}
      {error && <Text style={[st.rowMeta, { color: colorStr(BAD) }]}>{error}</Text>}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <Text style={[st.rowMeta, { flex: 1, marginTop: 0 }]}>{lastRun ? `Last checked ${ago(lastRun)}` : 'Not checked yet'}</Text>
        <Pressable
          onPress={checkNow}
          disabled={checking}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: C.surfaceAlt, opacity: pressed || checking ? 0.6 : 1 })}
        >
          {checking ? <ActivityIndicator size="small" /> : <Ionicons name="refresh" size={15} color={colorStr(C.ink)} />}
          <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{checking ? 'Checking…' : 'Check now'}</Text>
        </Pressable>
      </View>

      <Row style={{ alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.rowTitle}>Test email</Text>
          <Text style={st.rowMeta}>
            {email.note ?? 'Sends one to your own address, from the same sender as the alerts'}
          </Text>
        </View>
        <Pressable onPress={testEmail} disabled={email.state === 'sending'} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontSize: 15, fontWeight: '600', color: T.primary, opacity: email.state === 'sending' ? 0.5 : 1 }}>
            {email.state === 'sending' ? 'Sending…' : email.state === 'sent' ? 'Send again' : 'Send'}
          </Text>
        </Pressable>
      </Row>

      <Row>
        <View style={{ flex: 1 }}>
          <Text style={st.rowTitle}>Push alerts to this account</Text>
          <Text style={st.rowMeta}>Only you get these. Push has to be on in Settings › Notifications.</Text>
        </View>
      </Row>
      {SWITCHES.map(s => (
        <Row key={s.key} style={{ alignItems: 'center' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.rowText}>{s.label}</Text>
            <Text style={st.rowMeta}>{s.sub}</Text>
          </View>
          <Switch
            value={alerts?.[s.key] ?? false}
            onValueChange={v => toggle(s.key, v)}
            disabled={!alerts}
            trackColor={{ true: T.primary }}
            accessibilityLabel={s.label}
          />
        </Row>
      ))}
    </Panel>
  );
}
