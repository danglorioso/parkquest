// The Open or Closed tag beside Operating hours on a park's page, app and web.

// Each state's time zone, close enough for "open now" (a few states span two
// zones; this picks the one their national parks are in).
const STATE_TZ: Record<string, string> = {
  AK: 'America/Anchorage', AZ: 'America/Phoenix', HI: 'Pacific/Honolulu',
  CA: 'America/Los_Angeles', NV: 'America/Los_Angeles', OR: 'America/Los_Angeles', WA: 'America/Los_Angeles',
  CO: 'America/Denver', ID: 'America/Denver', MT: 'America/Denver', NM: 'America/Denver', UT: 'America/Denver',
  WY: 'America/Denver', SD: 'America/Denver', ND: 'America/Denver',
  AL: 'America/Chicago', AR: 'America/Chicago', IA: 'America/Chicago', IL: 'America/Chicago', KS: 'America/Chicago',
  KY: 'America/Chicago', LA: 'America/Chicago', MN: 'America/Chicago', MO: 'America/Chicago', MS: 'America/Chicago',
  NE: 'America/Chicago', OK: 'America/Chicago', TX: 'America/Chicago', WI: 'America/Chicago',
  MI: 'America/Detroit', IN: 'America/Indiana/Indianapolis',
  VI: 'America/St_Thomas', PR: 'America/Puerto_Rico', AS: 'Pacific/Pago_Pago', GU: 'Pacific/Guam', MP: 'Pacific/Guam',
};

/**
 * Whether a park is open right now, from today's NPS standard hours in the
 * park's time zone: "All Day", "Closed" or "9:00AM - 5:00PM". Null for any
 * other wording (no guess).
 */
export function openNow(hours: { standardHours?: Record<string, string> } | undefined, states: string, now = new Date()): 'open' | 'closed' | null {
  const std = hours?.standardHours;
  if (!std) return null;
  const tz = STATE_TZ[states.split(',')[0]?.trim() ?? ''] ?? 'America/New_York';
  let day = '', mins = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(now);
    day = parts.find(p => p.type === 'weekday')?.value.toLowerCase() ?? '';
    mins = Number(parts.find(p => p.type === 'hour')?.value ?? 0) * 60 + Number(parts.find(p => p.type === 'minute')?.value ?? 0);
  } catch { return null; }
  const today = (std[day] ?? '').trim();
  if (!today) return null;
  if (/all day|24 hours/i.test(today)) return 'open';
  if (/^closed/i.test(today)) return 'closed';
  const m = today.match(/(\d{1,2})(?::(\d{2}))?\s*([AP]M)\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*([AP]M)/i);
  if (!m) return null;
  const toMins = (h: string, mm: string | undefined, ap: string) =>
    ((Number(h) % 12) + (/p/i.test(ap) ? 12 : 0)) * 60 + Number(mm ?? 0);
  const start = toMins(m[1], m[2], m[3]);
  const end = toMins(m[4], m[5], m[6]);
  const inside = end > start ? mins >= start && mins < end : mins >= start || mins < end;
  return inside ? 'open' : 'closed';
}
