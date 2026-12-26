'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Check, Flag, RefreshCw, XCircle } from 'lucide-react';
import { PanelLink } from '@/components/admin/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Switch } from '@/components/log/fields';
import type { AppHealth, HealthStatus } from '@/lib/appHealth';
import type { AdminAlertSettings } from '@/lib/adminAlerts';

// App health on the admin dashboard (lib/appHealth.ts): a square tile, green with
// a check while everything passes and flagged when something doesn't. Clicking it
// opens the details: each check from the latest automatic run (every 10 minutes),
// Check now, and this admin's own push alert switch. The app's admin shows the
// same details (components/admin/sections/Dashboard.tsx).

const STATUS_ICON: Record<HealthStatus, { icon: typeof CheckCircle2; color: string }> = {
  ok: { icon: CheckCircle2, color: 'var(--status-good)' },
  warn: { icon: AlertTriangle, color: 'var(--status-warning)' },
  bad: { icon: XCircle, color: 'var(--destructive)' },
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

export function AppHealthTile({ initial, alerts: initialAlerts }: { initial: AppHealth | null; alerts: AdminAlertSettings }) {
  const [health, setHealth] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState(initialAlerts);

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
  const problems = checks.filter(c => c.status !== 'ok');
  const lastRun = health?.lastRunAt ?? null;
  const stale = !lastRun || Date.now() - Date.parse(lastRun) > STALE_MS;
  const healthy = checks.length > 0 && problems.length === 0 && !stale && !error;

  // The tile's face: green check, amber warning, or red when something is down.
  const down = problems.some(c => c.status === 'bad');
  const tone = healthy ? 'var(--status-good)' : down ? 'var(--destructive)' : 'var(--status-warning)';
  const Face = healthy ? Check : Flag;
  const headline = healthy ? 'All good' : problems.length ? `${problems.length} to check` : error ? 'Check didn’t finish' : 'Checks stopped';
  const line = !healthy && problems.length
    ? problems[0].label
    : lastRun ? `Checked ${ago(lastRun)}` : 'Not checked yet';

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="pq-health-tile flex aspect-square w-[calc(50%-6px)] flex-col lg:aspect-auto lg:w-[320px] lg:shrink-0"
          style={{
            alignItems: 'stretch', textAlign: 'left', cursor: 'pointer', minWidth: 0, padding: 20, borderRadius: 16, color: 'var(--ink)',
            background: `color-mix(in srgb, ${tone} ${healthy ? 9 : 13}%, var(--surface))`,
            border: healthy ? `0.5px solid color-mix(in srgb, ${tone} 30%, var(--hairline))` : `1.5px solid ${tone}`,
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <style>{`.pq-health-tile { transition: filter 120ms } .pq-health-tile:hover { filter: brightness(0.98) } .dark .pq-health-tile:hover { filter: brightness(1.12) }`}</style>
          <span style={{ fontSize: 16, fontWeight: 750 }}>App health</span>
          <span style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 'clamp(52px, 34%, 92px)', aspectRatio: '1', borderRadius: 999, background: tone, color: 'var(--surface)' }}>
              <Face aria-hidden style={{ width: '54%', height: '54%' }} strokeWidth={healthy ? 3 : 2.4} />
            </span>
          </span>
          <span style={{ fontSize: 15, fontWeight: 700, color: tone, textAlign: 'center' }}>{headline}</span>
          <span className="line-clamp-2" style={{ fontSize: 12.5, color: 'var(--ink-mute)', textAlign: 'center', marginTop: 2 }} suppressHydrationWarning>{line}</span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[86vh] overflow-y-auto rounded-[22px] border-[var(--hairline)] bg-[var(--surface)] p-[22px] sm:max-w-[560px]" style={{ display: 'block' }}>
        <DialogTitle style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: 'var(--ink)' }}>App health</DialogTitle>
        <DialogDescription style={{ fontSize: 13, color: 'var(--ink-mute)', margin: '4px 0 14px' }}>
          Checked automatically every 10 minutes. A check that fails twice in a row emails support@parkquest.me.
        </DialogDescription>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: tone }}>{headline}</span>
          <button
            type="button"
            onClick={checkNow}
            disabled={checking}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999,
              border: '0.5px solid var(--hairline)', background: 'var(--surface-alt)', color: 'var(--ink)',
              fontSize: 13.5, fontWeight: 650, cursor: checking ? 'default' : 'pointer', opacity: checking ? 0.6 : 1,
            }}
          >
            <RefreshCw className={checking ? 'animate-spin' : undefined} style={{ width: 14, height: 14 }} strokeWidth={2.4} />
            {checking ? 'Checking…' : 'Check now'}
          </button>
        </div>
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

      <div>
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
      </DialogContent>
    </Dialog>
  );
}
