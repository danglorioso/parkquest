'use client';

import { useState } from 'react';
import { Panel } from '@/components/admin/kit';
import { Switch } from '@/components/log/fields';

// Admin › Users: how admins hear about new sign-ups. The email goes to the
// shared support inbox, so its switch is the same for every admin; the push
// switch is only the signed-in admin's own (api/admin/alerts).

type Key = 'email_signups' | 'push_signups';

export function SignupAlertsPanel({ initial }: { initial: Record<Key, boolean> }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState(false);

  async function set(key: Key, value: boolean) {
    const before = on;
    setOn({ ...on, [key]: value });
    setError(false);
    const res = await fetch('/api/admin/alerts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: value }),
    }).catch(() => null);
    if (!res?.ok) { setOn(before); setError(true); }
  }

  const rows: { key: Key; label: string; sub: string }[] = [
    { key: 'push_signups', label: 'Push notifications', sub: 'To your own devices only. Push has to be on in the ParkQuest app on your phone.' },
    { key: 'email_signups', label: 'Email notifications', sub: 'To support@parkquest.me, so this switch is shared by every admin. Has the new user’s username, profile link, and where they signed up.' },
  ];

  return (
    <Panel title="New user alerts" sub="When someone creates an account.">
      {rows.map(row => (
        <div key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{row.label}</div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{row.sub}</div>
          </div>
          <Switch checked={on[row.key]} onChange={v => set(row.key, v)} label={row.label} />
        </div>
      ))}
      {error && <div style={{ fontSize: 12.5, color: 'var(--destructive)', marginTop: 4 }}>Couldn’t save that. Try again.</div>}
    </Panel>
  );
}
