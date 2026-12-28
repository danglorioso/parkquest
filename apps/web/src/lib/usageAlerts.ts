import { db } from '@/lib/db';
import { usageAlerts } from '@/lib/db/schema';
import { getServiceUsage, type ServiceUsage } from '@/lib/serviceUsage';
import { notifyAdminUsage } from '@/lib/notifyAdmin';

// Emails support@ when a plan limit is on pace to run out before it resets
// (lib/usagePace.ts). Each limit is emailed once per billing cycle, and again
// only if it gets worse: close, then on pace to pass, then passed.

export interface UsageWarning {
  id: string; service: string; label: string; amount: string; text: string; detail?: string; level: number; resets: Date;
}

export function usageWarnings(services: ServiceUsage[]): UsageWarning[] {
  return services.flatMap(s => s.meters.flatMap(m => m.pace && m.pace.level > 0
    ? [{
        id: `${s.id}:${m.label}`, service: s.name, label: m.label, amount: m.amount,
        text: m.pace.text, detail: m.detail, level: m.pace.level, resets: new Date(m.pace.resets),
      }]
    : []));
}

/** Warnings not yet emailed this cycle at this level. */
export function unsentWarnings(warnings: UsageWarning[], sent: { id: string; period_end: Date; level: number }[]) {
  const prev = new Map(sent.map(r => [r.id, r]));
  return warnings.filter(w => {
    const p = prev.get(w.id);
    return !p || p.period_end.getTime() !== w.resets.getTime() || w.level > p.level;
  });
}

export async function sendUsageAlerts(): Promise<{ warnings: number; sent: number }> {
  const warnings = usageWarnings(await getServiceUsage({ skipCache: true }));
  // Nothing to say, so the database can stay asleep.
  if (warnings.length === 0) return { warnings: 0, sent: 0 };
  const due = unsentWarnings(warnings, await db.select().from(usageAlerts));
  // Recorded only once it's sent, so a failed email is tried again next time.
  if (due.length === 0 || !await notifyAdminUsage(due)) return { warnings: warnings.length, sent: 0 };
  await Promise.all(due.map(w => {
    const row = { id: w.id, period_end: w.resets, level: w.level, alerted_at: new Date() };
    return db.insert(usageAlerts).values(row).onConflictDoUpdate({ target: usageAlerts.id, set: row });
  }));
  return { warnings: warnings.length, sent: due.length };
}
