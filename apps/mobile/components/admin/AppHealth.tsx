import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Switch, TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@clerk/clerk-expo';
import { useFocusEffect } from 'expo-router';
import { STATIC as C, colorStr, dyn, useColors } from '@/lib/palette';
import { BAD, Chevron, GOOD, Row, WARN, st } from '@/components/admin/AdminKit';
import { useLargeText } from '@/lib/responsive';
import {
  getAdminAlerts, getAdminHealth, runAdminHealth, sendAdminTestEmail, setAdminAlerts,
  type AdminAlertSettings, type AppHealth as Health, type HealthStatus,
} from '@/lib/adminPages';

// App health on the app's admin dashboard, like the web dashboard's
// (apps/web/src/components/admin/AppHealthTile.tsx): the latest automatic
// run, Check now, a test email, and this admin's push alert switch. A bar at the
// top of the dashboard, green with a check while every check passes, and amber
// or red with a flag when one doesn't or they've stopped running. Tapping it
// opens the details.

const STATUS_ICON: Record<HealthStatus, { name: React.ComponentProps<typeof Ionicons>['name']; color: typeof GOOD }> = {
  ok: { name: 'checkmark-circle', color: GOOD },
  warn: { name: 'alert-circle', color: WARN },
  bad: { name: 'close-circle', color: BAD },
};

/** Results are stored at least every 3 hours; past this the checks have stopped. */
const STALE_MS = 3.5 * 60 * 60_000;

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

export function AppHealthBar() {
  const T = useColors();
  const large = useLargeText();
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [health, setHealth] = useState<Health | null>(null);
  const [alerts, setAlerts] = useState<AdminAlertSettings | null>(null);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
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
  const problems = checks.filter(c => c.status !== 'ok');
  const lastRun = health?.lastRunAt ?? null;
  const stale = health != null && (!lastRun || Date.now() - Date.parse(lastRun) > STALE_MS);
  const loading = !health && !error;
  const healthy = checks.length > 0 && problems.length === 0 && !stale && !error;

  const down = problems.some(c => c.status === 'bad');
  const tone = loading ? C.inkMute : healthy ? GOOD : down ? BAD : WARN;
  const headline = loading ? 'Loading…' : healthy ? 'All good' : problems.length ? `${problems.length} to check` : error ? 'Couldn’t check' : 'Checks stopped';
  const line = loading ? ' ' : !healthy && problems.length ? problems[0].label : lastRun ? `Checked ${ago(lastRun)}` : 'Not checked yet';

  // Centered at the right, or under the title at large text sizes, where they don't fit side by side.
  const status = <Text style={{ fontSize: 15, fontWeight: '700', color: tone }}>{headline}</Text>;

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`App health, ${headline}, ${line}`}
        accessibilityHint="Opens the checks and alert switch"
        style={[st.panel, { flexGrow: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }, loading ? null : healthy
          ? { backgroundColor: dyn('#ECF0E2', '#22281E'), borderColor: dyn('#B9CDB6', '#3A5140') }
          : { backgroundColor: down ? dyn('#F8E3DA', '#3A211C') : dyn('#F7EBCF', '#33291A'), borderWidth: 1.5, borderColor: tone }]}
      >
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: loading ? undefined : tone, alignItems: 'center', justifyContent: 'center' }}>
          {loading
            ? <ActivityIndicator color={C.inkMute} />
            : <Ionicons name={healthy ? 'checkmark-sharp' : 'flag'} size={healthy ? 22 : 18} color={colorStr(C.surface)} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>App health</Text>
          {large && status}
          <Text style={{ fontSize: 13, color: C.inkMute, marginTop: 1 }} numberOfLines={3}>{line}</Text>
        </View>
        {!large && status}
        <Chevron />
      </TouchableOpacity>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={() => setOpen(false)}>
        <ScrollView style={{ flex: 1, backgroundColor: C.surface }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <Text accessibilityRole="header" style={{ flex: 1, fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.4 }}>App health</Text>
            <Text style={{ fontSize: 14.5, fontWeight: '700', color: tone }}>{headline}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"
              style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={19} color={colorStr(C.ink)} />
            </Pressable>
          </View>
          <Text style={[st.rowMeta, { marginBottom: 10 }]}>Checked every 10 minutes, and the database every 3 hours. Failures email support@parkquest.me.</Text>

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
      {loading && <Text style={st.empty}>Loading…</Text>}
      {error && <Text style={[st.rowMeta, { color: colorStr(BAD) }]}>{error}</Text>}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <Text style={[st.rowMeta, { flex: 1, marginTop: 0 }]}>{lastRun ? `Last checked ${ago(lastRun)}` : 'Not checked yet'}</Text>
        <TouchableOpacity
          activeOpacity={0.6}
          onPress={checkNow}
          disabled={checking}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: C.surfaceAlt, opacity: checking ? 0.6 : 1 }}
        >
          {checking ? <ActivityIndicator size="small" /> : <Ionicons name="refresh" size={15} color={colorStr(C.ink)} />}
          <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>{checking ? 'Checking…' : 'Check now'}</Text>
        </TouchableOpacity>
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

      <Row style={{ alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.rowTitle}>Notify my phone when something breaks</Text>
          <Text style={st.rowMeta}>
            Sends you a push notification when a check above keeps failing, usually within 20 minutes (up to 3 hours for the database), and another when it’s working again, which can take 3 hours. Notifications have to be on in Settings › Notifications. Other admins have their own switch, and support@parkquest.me is emailed either way.
          </Text>
        </View>
        <Switch
          value={alerts?.push_health ?? false}
          onValueChange={v => toggle('push_health', v)}
          disabled={!alerts}
          trackColor={{ true: T.primary }}
          accessibilityLabel="Notify my phone when something breaks"
        />
      </Row>
        </ScrollView>
      </Modal>
    </>
  );
}
