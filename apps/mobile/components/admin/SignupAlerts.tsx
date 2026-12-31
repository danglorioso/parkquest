import { useCallback, useRef, useState } from 'react';
import { Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@clerk/clerk-expo';
import { useSectionFocus } from '@/components/admin/AdminNav';
import { useColors } from '@/lib/palette';
import { Panel, Row, st } from '@/components/admin/AdminKit';
import { getAdminAlerts, setAdminAlerts, type AdminAlertSettings } from '@/lib/adminPages';

// Admin › Users: how admins hear about new sign-ups, like the web's
// (apps/web/src/components/admin/SignupAlertsPanel.tsx). The email goes to
// the shared support inbox, so its switch is the same for every admin; the
// push switch is only this admin's own.

type Key = 'email_signups' | 'push_signups';

const ROWS: { key: Key; label: string; sub: string }[] = [
  { key: 'push_signups', label: 'Push notifications', sub: 'To your own devices only. Push has to be on in Settings › Notifications.' },
  { key: 'email_signups', label: 'Email notifications', sub: 'To support@parkquest.me, so this switch is shared by every admin. Has the new user’s username, profile link, and where they signed up.' },
];

export function SignupAlertsPanel() {
  const T = useColors();
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [alerts, setAlerts] = useState<AdminAlertSettings | null>(null);
  const [failed, setFailed] = useState(false);

  useSectionFocus(useCallback(() => {
    let live = true;
    (async () => {
      const tok = await getTokenRef.current();
      if (!tok || !live) return;
      const a = await getAdminAlerts(tok).catch(() => null);
      if (live && a) setAlerts(a);
    })();
    return () => { live = false; };
  }, []));

  async function toggle(key: Key, value: boolean) {
    if (!alerts) return;
    const before = alerts;
    setAlerts({ ...alerts, [key]: value });
    setFailed(false);
    try {
      const tok = await getTokenRef.current();
      if (!tok) throw new Error('No token');
      setAlerts(await setAdminAlerts(tok, { [key]: value }));
    } catch {
      setAlerts(before);
      setFailed(true);
    }
  }

  // A server from before the email switch doesn't send it: show only push.
  const rows = ROWS.filter(r => r.key !== 'email_signups' || typeof alerts?.email_signups === 'boolean');
  return (
    <Panel title="New user alerts" sub="When someone creates an account.">
      {rows.map((r, i) => (
        <Row key={r.key} first={i === 0} style={{ alignItems: 'center' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.rowText}>{r.label}</Text>
            <Text style={st.rowMeta}>{r.sub}</Text>
          </View>
          <Switch
            value={alerts?.[r.key] ?? false}
            onValueChange={v => toggle(r.key, v)}
            disabled={!alerts}
            trackColor={{ true: T.primary }}
            accessibilityLabel={r.label}
            accessibilityHint={r.sub}
          />
        </Row>
      ))}
      {failed ? <Row><Text style={st.rowMeta}>Couldn’t save that. Try again.</Text></Row> : null}
    </Panel>
  );
}
