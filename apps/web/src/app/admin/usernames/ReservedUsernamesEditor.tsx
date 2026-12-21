'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { sanitizeUsername } from '@parkquest/types';
import { StatusPill } from '@/components/admin/kit';
import type { AdminReservedUsername } from '@/lib/reservedUsernames';

const field: React.CSSProperties = {
  width: '100%', borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', padding: '9px 12px',
  fontSize: 14, color: 'var(--ink)', outline: 'none',
};
const btn = (kind: 'plain' | 'primary' | 'danger'): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, fontSize: 13.5, fontWeight: 650, cursor: 'pointer',
  border: kind === 'plain' ? '0.5px solid var(--hairline)' : 'none', whiteSpace: 'nowrap',
  background: kind === 'primary' ? 'var(--primary)' : kind === 'danger' ? 'var(--destructive)' : 'var(--surface)',
  color: kind === 'plain' ? 'var(--ink-soft)' : '#fff',
});

const etDate = (iso: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));

/** The add form and the list. Remove takes a second click. */
export function ReservedUsernamesEditor({ rows }: { rows: AdminReservedUsername[] }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [username, setUsername] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const call = async (key: string, req: Promise<Response>, done: (data: Record<string, string>) => string) => {
    setBusy(key);
    setMessage(null);
    try {
      const res = await req;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setMessage({ ok: false, text: data.error ?? 'That didn’t work' }); return false; }
      setMessage({ ok: true, text: done(data) });
      startRefresh(() => router.refresh());
      return true;
    } catch {
      setMessage({ ok: false, text: 'Couldn’t reach the server' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const reserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || busy) return;
    const ok = await call('add', fetch('/api/admin/usernames', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, note }),
    }), d => `Reserved @${d.reserved}.`);
    if (ok) { setUsername(''); setNote(''); }
  };

  const remove = (name: string) => {
    if (busy) return;
    if (armed !== name) { setArmed(name); setTimeout(() => setArmed(a => (a === name ? null : a)), 5000); return; }
    setArmed(null);
    void call(name, fetch(`/api/admin/usernames?username=${encodeURIComponent(name)}`, { method: 'DELETE' }), d => `@${d.freed} can be taken again.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form onSubmit={reserve} className="grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto]">
        <label style={{ position: 'relative', display: 'block' }}>
          <span className="sr-only">Username</span>
          <span style={{ position: 'absolute', left: 12, top: 9, fontSize: 14, color: 'var(--ink-mute)' }}>@</span>
          <input
            style={{ ...field, paddingLeft: 27 }} value={username} placeholder="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={e => setUsername(sanitizeUsername(e.target.value))}
          />
        </label>
        <label style={{ display: 'block' }}>
          <span className="sr-only">Note</span>
          <input style={field} value={note} maxLength={200} placeholder="Why (optional)" onChange={e => setNote(e.target.value)} />
        </label>
        <button type="submit" disabled={!username || busy === 'add'} style={{ ...btn('primary'), opacity: username ? 1 : 0.5 }}>
          <Plus style={{ width: 15, height: 15 }} />
          {busy === 'add' ? 'Reserving…' : 'Reserve'}
        </button>
      </form>
      {message && <span style={{ fontSize: 12.5, fontWeight: 600, color: message.ok ? 'var(--status-good)' : 'var(--destructive)' }}>{message.text}</span>}

      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>None yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', opacity: refreshing ? 0.6 : 1 }}>
          {rows.map((r, i) => (
            <div key={r.username} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>@{r.username}</span>
                  {r.held_by && (
                    <Link href={`/admin/users/${encodeURIComponent(r.held_by.username)}`} style={{ textDecoration: 'none' }}>
                      <StatusPill tone="warn">In use by {r.held_by.display_name ?? `@${r.held_by.username}`}</StatusPill>
                    </Link>
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', overflowWrap: 'anywhere' }}>
                  {r.note ? `${r.note} · ` : ''}{etDate(r.created_at)} by {r.reserved_by === 'an admin' ? r.reserved_by : `@${r.reserved_by}`}
                </div>
              </div>
              <button type="button" onClick={() => remove(r.username)} disabled={busy === r.username} style={btn(armed === r.username ? 'danger' : 'plain')}>
                {busy === r.username ? 'Removing…' : armed === r.username ? 'Click again to remove' : 'Remove'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
