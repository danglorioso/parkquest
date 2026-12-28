'use client';

import { useEffect, useState } from 'react';
import type { ServiceUsage } from '@/lib/serviceUsage';
import type { UsagePace } from '@/lib/usagePace';

interface Usage {
  database: { used_bytes: number; limit_bytes: number; approximate: boolean };
  storage: { used_bytes: number; limit_bytes: number; object_count: number };
  services: ServiceUsage[];
}

// Decimal (SI) units, not binary — matches how Neon and Cloudflare display
// storage in their own dashboards, so this gauge's numbers line up with theirs.
function formatBytes(bytes: number) {
  if (bytes >= 1000 ** 3) return `${(bytes / 1000 ** 3).toFixed(2)} GB`;
  if (bytes >= 1000 ** 2) return `${(bytes / 1000 ** 2).toFixed(1)} MB`;
  if (bytes >= 1000) return `${(bytes / 1000).toFixed(0)} KB`;
  return `${bytes} B`;
}

const LEVEL_COLORS = ['var(--primary)', 'var(--status-warning)', 'var(--destructive)', 'var(--destructive)'];

function gaugeColor(ratio: number, pace?: UsagePace) {
  // With a cycle to compare against, 90% used on the last day is fine.
  if (pace && (pace.projected !== null || pace.level > 0)) return LEVEL_COLORS[pace.level];
  if (ratio >= 0.9) return 'var(--destructive)';
  if (ratio >= 0.7) return 'var(--status-warning)';
  return 'var(--primary)';
}

// Label and percent on one line, the meter, then the amounts: reads cleanly
// even in the dashboard's narrow side column.
function Gauge({ label, ratio, amount, detail, pace }: { label: string; ratio: number | null; amount: string; detail?: string; pace?: UsagePace }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{label}</span>
        <span className="text-xs font-semibold text-ink-mute">
          {ratio === null ? amount : `${(ratio * 100).toFixed(ratio > 0 && ratio < 0.01 ? 2 : 1)}%`}
        </span>
      </div>
      {ratio !== null && (
        <div className="relative">
          <div className="h-2 overflow-hidden rounded-full bg-surface-alt">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.min(Math.max(ratio * 100, 0.5), 100)}%`, background: gaugeColor(ratio, pace) }}
            />
          </div>
          {pace && (
            <div
              className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-ink"
              style={{ left: `${pace.elapsed * 100}%`, boxShadow: '0 0 0 1.5px var(--surface)' }}
              title={`An even pace would be at ${Math.round(pace.elapsed * 100)}% now`}
            />
          )}
        </div>
      )}
      <div className="text-xs text-ink-mute">
        {ratio !== null && <span className="font-semibold text-ink-soft">{amount}</span>}
        {ratio !== null && detail && ' · '}
        {detail}
      </div>
      {pace?.text && (
        <div className={`text-xs ${pace.level > 0 ? 'font-semibold' : 'text-ink-mute'}`} style={pace.level > 0 ? { color: LEVEL_COLORS[pace.level] } : undefined}>
          {pace.text}
        </div>
      )}
    </div>
  );
}

function Heading({ name, plan }: { name: string; plan: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 pb-1.5" style={{ borderBottom: '0.5px solid var(--hairline)' }}>
      <h3 className="text-sm font-bold text-ink">{name}</h3>
      <span className="text-xs text-ink-mute">{plan}</span>
    </div>
  );
}

export function UsageGauges() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('/api/admin/usage')
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then(setUsage)
      .catch(() => setError(true));
  }, []);

  if (error) return <p className="text-sm text-ink-mute">Couldn&apos;t load usage data.</p>;

  if (!usage) {
    return (
      <div className="flex flex-col gap-5">
        {[0, 1].map(i => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="h-4 w-40 animate-pulse rounded bg-surface-alt" />
            <div className="h-2 animate-pulse rounded-full bg-surface-alt" />
          </div>
        ))}
      </div>
    );
  }

  const { database: dbSize, storage } = usage;
  const sizes = (used: number, limit: number) => ({ ratio: used / limit, amount: `${formatBytes(used)} of ${formatBytes(limit)}` });
  const size = <Gauge label="Database size" {...sizes(dbSize.used_bytes, dbSize.limit_bytes)} detail={dbSize.approximate ? 'This database’s live size' : undefined} />;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-xs text-ink-mute">The line on a bar is where an even pace would be now. Past it, you&apos;re using it faster than the cycle allows.</p>
      {usage.services.map(s => (
        <section key={s.id} className="flex flex-col gap-3.5">
          <Heading name={s.name} plan={s.plan} />
          {s.problem && <p className="text-xs text-ink-mute">{s.problem}</p>}
          {s.meters.map(m => <Gauge key={m.label} {...m} />)}
          {s.id === 'neon' && size}
        </section>
      ))}
      <section className="flex flex-col gap-3.5">
        <Heading name="Cloudflare R2 (photos)" plan="Free plan" />
        <Gauge label="Photo storage" {...sizes(storage.used_bytes, storage.limit_bytes)} detail={`${storage.object_count.toLocaleString()} objects`} />
      </section>
    </div>
  );
}
