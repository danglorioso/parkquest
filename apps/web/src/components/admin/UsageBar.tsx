'use client';

import { useEffect, useState } from 'react';
import type { ServiceUsage, UsageMeter } from '@/lib/serviceUsage';
import { StatusButton, statusCardStyle } from '@/components/admin/StatusBar';

// Usage and limits, under App health at the top of the admin dashboard, like the
// app's (apps/mobile/components/admin/UsageBar.tsx). Closed while every plan
// limit has room. When one is close to running out, or on pace to, it opens by
// itself and shows only the limits in trouble, with the rest behind "Show all".

interface Usage {
  /** `note`: the plan has no storage allowance, so this stands in for the limit. */
  database: { used_bytes: number; limit_bytes: number; approximate: boolean; note?: string | null };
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

const LEVEL_COLORS = ['var(--status-good)', 'var(--status-warning)', 'var(--destructive)', 'var(--destructive)'];

/** 0 fine, 1 getting close, 2 or 3 on pace to run out, or out. */
function levelOf({ ratio, pace }: UsageMeter) {
  // With a cycle to compare against, 90% used on the last day is fine.
  if (pace && (pace.projected !== null || pace.level > 0)) return pace.level;
  return ratio === null || ratio <= 0.85 ? 0 : ratio < 1 ? 1 : 2;
}

const shortName = (name: string) => name.replace(/ \(.*/, '');

type Service = Pick<ServiceUsage, 'name' | 'plan' | 'problem' | 'meters'> & { id: string };

/** The services as the server sends them, with the two storage sizes added. */
function servicesOf({ database, storage, services }: Usage): Service[] {
  const size = (label: string, used: number, limit: number, detail?: string): UsageMeter =>
    ({ label, amount: `${formatBytes(used)} of ${formatBytes(limit)}`, ratio: limit > 0 ? used / limit : 0, detail });
  const db: UsageMeter = database.note
    ? { label: 'Database size', amount: formatBytes(database.used_bytes), ratio: null, detail: database.note }
    : size('Database size', database.used_bytes, database.limit_bytes, database.approximate ? 'This database’s live size' : undefined);
  return [
    ...services.map(s => (s.id === 'neon' ? { ...s, meters: [...s.meters, db] } : s)),
    {
      id: 'r2', name: 'Cloudflare R2 (photos)', plan: 'Free plan',
      meters: [size('Photo storage', storage.used_bytes, storage.limit_bytes, `${storage.object_count.toLocaleString()} objects`)],
    },
  ];
}

// Label and percent on one line, the meter, then the amounts.
function Gauge(m: UsageMeter) {
  const { label, ratio, amount, detail, pace } = m;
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
          <div className="h-2 overflow-hidden rounded-full bg-ink/10">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.min(Math.max(ratio * 100, 0.5), 100)}%`, background: LEVEL_COLORS[levelOf(m)] }}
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

export function UsageBar() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [failed, setFailed] = useState(false);
  /** Null until it's clicked: open only when something needs a look. */
  const [open, setOpen] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    fetch('/api/admin/usage')
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then(setUsage)
      .catch(() => setFailed(true));
  }, []);

  const services = usage ? servicesOf(usage) : [];
  const alarms = services.flatMap(s => s.meters.map(m => ({ s, m, level: levelOf(m) }))).filter(a => a.level > 0)
    .sort((a, b) => b.level - a.level);
  const unchecked = services.filter(s => s.problem).map(s => shortName(s.name));
  const alarming = alarms.length > 0;
  const state = !usage ? (failed ? 'warn' : 'loading') : !alarming ? 'ok' : alarms[0].level > 1 ? 'bad' : 'warn';
  const status = !usage ? (failed ? 'Couldn’t check' : 'Loading…') : alarming ? `${alarms.length} to check` : 'All good';
  const line = !usage ? (failed ? 'Usage didn’t load' : 'Checking each plan’s limits')
    : alarming ? `${shortName(alarms[0].s.name)} ${alarms[0].m.label.toLowerCase()}: ${alarms[0].m.pace?.text || alarms[0].m.amount}`
    : unchecked.length ? `Nothing near its limit · ${unchecked.join(', ')} not checked`
    : 'Nothing near its limit';

  const expanded = !!usage && (open ?? alarming);
  const shown = alarming && !all
    ? services.map(s => ({ ...s, problem: undefined, meters: s.meters.filter(m => levelOf(m) > 0) })).filter(s => s.meters.length > 0)
    : services;

  return (
    <section style={statusCardStyle(state)}>
      <StatusButton title="Usage and limits" state={state} status={status} line={line} expanded={expanded}
        onClick={() => { if (usage) setOpen(!expanded); }} />
      {expanded && (
        <div className="px-5 pb-5 pt-1">
          {shown.some(s => s.meters.some(m => m.pace)) && (
            <p className="mb-4 text-[13px] text-ink-mute">The line on a bar is where an even pace would be now. Past it, you&apos;re using it faster than the cycle allows.</p>
          )}
          {/* Columns, not a grid: the services have different numbers of limits. */}
          <div className={shown.length > 1 ? 'gap-8 md:columns-2 xl:columns-3' : undefined}>
            {shown.map(s => (
              <section key={s.id} className="mb-6 flex break-inside-avoid flex-col gap-3.5">
                <Heading name={s.name} plan={s.plan} />
                {s.problem && <p className="text-xs text-ink-mute">{s.problem}</p>}
                {s.meters.map(m => <Gauge key={m.label} {...m} />)}
              </section>
            ))}
          </div>
          {alarming && (
            <button type="button" onClick={() => setAll(!all)} className="cursor-pointer text-[13.5px] font-semibold text-primary">
              {all ? 'Show less' : 'Show all'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
