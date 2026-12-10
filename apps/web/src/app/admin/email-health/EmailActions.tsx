'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, Send } from 'lucide-react';

const btn = (kind: 'plain' | 'primary' | 'danger'): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, fontSize: 13.5, fontWeight: 650, cursor: 'pointer',
  border: kind === 'plain' ? '0.5px solid var(--hairline)' : 'none',
  background: kind === 'primary' ? 'var(--primary)' : kind === 'danger' ? 'var(--destructive)' : 'var(--surface)',
  color: kind === 'plain' ? 'var(--ink-soft)' : '#fff',
});

/** Run checks re-reads the page; Send test emails only the signed-in admin, and takes a second click. */
export function EmailActions({ canSend }: { canSend: boolean }) {
  const router = useRouter();
  const [checking, startCheck] = useTransition();
  const [armed, setArmed] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const sendTest = async () => {
    if (sending) return;
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 5000); return; }
    setArmed(false);
    setSending(true);
    setResult(null);
    try {
      const res = await fetch('/api/admin/email-health', { method: 'POST' });
      const data = await res.json();
      setResult(res.ok ? { ok: true, text: `Sent to ${data.to}. It shows in the log below once Resend has it.` } : { ok: false, text: data.error ?? 'Couldn’t send' });
      if (res.ok) startCheck(() => router.refresh());
    } catch {
      setResult({ ok: false, text: 'Couldn’t reach the server' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => startCheck(() => router.refresh())} disabled={checking} style={btn('plain')}>
          <RefreshCw className={checking ? 'animate-spin' : undefined} style={{ width: 14, height: 14 }} />
          {checking ? 'Checking…' : 'Run checks'}
        </button>
        {canSend && (
          <button type="button" onClick={sendTest} disabled={sending} style={btn(armed ? 'danger' : 'primary')}>
            <Send style={{ width: 14, height: 14 }} />
            {sending ? 'Sending…' : armed ? 'Click again to send' : 'Send me a test'}
          </button>
        )}
      </div>
      {result && <span style={{ fontSize: 12.5, fontWeight: 600, color: result.ok ? 'var(--status-good)' : 'var(--destructive)' }}>{result.text}</span>}
    </div>
  );
}
