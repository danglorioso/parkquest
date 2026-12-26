'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, RefreshCw, XCircle } from 'lucide-react';
import { Panel, PanelLink } from '@/components/admin/kit';
import { Switch } from '@/components/log/fields';
import type { AppHealth, HealthStatus } from '@/lib/appHealth';
import type { AdminAlertSettings } from '@/lib/adminAlerts';

// App health on the admin dashboard (lib/appHealth.ts): the latest automatic
// run (every 10 minutes), a Check now button, and this admin's own push alert
// switches. Collapsed while every check passes, with a button to expand it; a
// problem, or checks that have stopped running, expands it. The app's admin shows the same (components/admin/sections/Dashboard.tsx).

const STATUS_ICON: Record<HealthStatus, { icon: typeof CheckCircle2; color: string }> = {
  ok: { icon: CheckCircle2, color: 'var(--status-good)' },
  warn: { icon: AlertTriangle, color: 'var(--status-warning)' },
  bad: { icon: XCircle, color: 'var(--destructive)' },
};

const pill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999,
  border: '0.5px solid var(--hairline)', background: 'var(--surface-alt)', color: 'var(--ink)',
  fontSize: 13.5, fontWeight: 650, cursor: 'pointer',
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

export function AppHealthPanel({ initial, alerts: initialAlerts }: { initial: AppHealth | null; alerts: AdminAlertSettings }) {
  const [health, setHealth] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState(initialAlerts);
  // What the button was last set to; null follows the checks.
  const [choice, setChoice] = useState<boolean | null>(null);

  async function checkNow() {
    setChecking(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/health', { method: 'POST' });
      if (!res.ok) throw new Error(`The check didn’t finish (${res.status})`);
      setHealth(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The check didn’t finish');
    } finally {
      setChecking(false);
    }
  }

  async function setAlert(key: keyof AdminAlertSettings, value: boolean) {
    const before = alerts;
    setAlerts({ ...alerts, [key]: value });
    const res = await fetch('/api/admin/alerts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: value }),
    }).catch(() => null);
    if (!res?.ok) setAlerts(before);
  }

  const checks = health?.checks ?? [];
  const problems = checks.filter(c => c.status !== 'ok').length;
  const lastRun = health?.lastRunAt ?? null;
  const stale = !lastRun || Date.now() - Date.parse(lastRun) > STALE_MS;
  const healthy = checks.length > 0 && problems === 0 && !stale && !error;
  const open = choice ?? !healthy;
  // A new problem expands it, even if it was collapsed by hand.
  useEffect(() => setChoice(null), [healthy]);

  return (
    <Panel
      title="App health"
      sub={open ? 'Checked automatically every 10 minutes. A check that fails twice in a row emails support@parkquest.me.' : undefined}
      action={
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {checks.length > 0 && (
            <span style={{ fontSize: 13.5, fontWeight: 650, color: problems ? 'var(--status-warning)' : 'var(--status-good)' }}>
              {problems ? `${problems} to check` : 'All good'}
            </span>
          )}
          {open && (
            <button
              type="button"
              onClick={checkNow}
              disabled={checking}
              style={{ ...pill, cursor: checking ? 'default' : 'pointer', opacity: checking ? 0.6 : 1 }}
            >
              <RefreshCw className={checking ? 'animate-spin' : undefined} style={{ width: 14, height: 14 }} strokeWidth={2.4} />
              {checking ? 'Checking…' : 'Check now'}
            </button>
          )}
          <button type="button" onClick={() => setChoice(!open)} aria-expanded={open} style={pill}>
            {open ? 'Collapse' : 'Expand'}
            <ChevronDown style={{ width: 14, height: 14, transform: open ? 'rotate(180deg)' : undefined }} strokeWidth={2.4} />
          </button>
        </div>
      }
    >
      {open ? <>
      {stale && (
        <div style={{ display: 'flex', gap: 10, padding: '9px 12px', marginBottom: 6, borderRadius: 10, background: 'var(--surface-alt)' }}>
          <AlertTriangle style={{ width: 17, height: 17, color: 'var(--status-warning)', flexShrink: 0, marginTop: 1 }} strokeWidth={2.2} />
          <div style={{ fontSize: 13.5, color: 'var(--ink-soft)' }} suppressHydrationWarning>
            {lastRun
              ? <>Automatic checks haven’t run since {since(lastRun)}. Nothing will alert until they do. Check the <code>/api/cron/health</code> cron in Vercel.</>
              : <>Automatic checks haven’t run yet. They start once this is live; Check now runs them here.</>}
          </div>
        </div>
      )}

      {error && <p style={{ margin: '0 0 6px', fontSize: 13.5, color: 'var(--destructive)' }}>{error}</p>}

      <div className="grid lg:grid-cols-2" style={{ columnGap: 28 }}>
        {checks.map(c => {
          const { icon: Icon, color } = STATUS_ICON[c.status];
          return (
            <div key={c.id} style={{ display: 'flex', gap: 10, padding: '9px 0', borderTop: '0.5px solid var(--hairline-soft)', alignItems: 'flex-start' }}>
              <Icon style={{ width: 17, height: 17, color, flexShrink: 0, marginTop: 1 }} strokeWidth={2.2} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: c.status === 'ok' ? 500 : 650, color: c.status === 'ok' ? 'var(--ink-soft)' : 'var(--ink)' }}>{c.label}</div>
                {c.detail && c.status !== 'ok' && <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', marginTop: 1 }}>{c.detail}</div>}
                {c.status !== 'ok' && (
                  <div style={{ fontSize: 12, color: 'var(--ink-mute)', marginTop: 2 }} suppressHydrationWarning>Since {since(c.since)}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
        <span style={{ fontSize: 12.5, color: 'var(--ink-mute)' }} suppressHydrationWarning>
          {lastRun ? `Last checked ${ago(lastRun)}` : 'Not checked yet'}
        </span>
        <PanelLink href="/admin/email-health">Email details →</PanelLink>
      </div>

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '0.5px solid var(--hairline)' }}>
        <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--ink)' }}>Push alerts to my devices</div>
        <div style={{ fontSize: 12.5, color: 'var(--ink-mute)', margin: '2px 0 6px' }}>
          Only you get these. Push has to be on in the ParkQuest app on your phone.
        </div>
        {/* Sign-up alerts moved to Users (Dan, Dec 25). */}
        {([
          { key: 'push_health', label: 'App health problems', sub: 'When a check fails twice in a row, and when it’s back' },
        ] as const).map(row => (
          <div key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{row.label}</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-mute)' }}>{row.sub}</div>
            </div>
            <Switch checked={alerts[row.key]} onChange={v => setAlert(row.key, v)} label={row.label} />
          </div>
        ))}
      </div>
      </> : null}
    </Panel>
  );
}
