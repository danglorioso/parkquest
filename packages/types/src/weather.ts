// The Weather section on a park's page, app and web. Everything comes from the
// National Weather Service, whose times carry the park's own UTC offset
// ("2027-01-01T13:00:00-05:00"), so the clock time in the text is already the
// park's local time.

export interface ForecastPeriod {
  name: string;
  startTime: string;
  endTime?: string;
  temperature: number;
  temperatureUnit: string;
  shortForecast: string;
  /** NWS's own sentence or two about the period. */
  detailedForecast?: string;
  /** Chance of rain or snow, 0 to 100. */
  precip?: number | null;
  icon: string;
  windSpeed: string;
  windDirection: string;
  isDaytime: boolean;
}

export interface WeatherForecast {
  periods: ForecastPeriod[];
  /** The closest town, "Bar Harbor, ME". The forecast itself is for the park's own spot. */
  place?: string | null;
}

export interface ForecastHour {
  startTime: string;
  temperature: number;
  temperatureUnit: string;
  shortForecast: string;
  precip: number | null;
  humidity: number | null;
  windSpeed: string;
  windDirection: string;
  isDaytime: boolean;
}

export interface WeatherAlert {
  id: string;
  /** "Winter Storm Warning" */
  event: string;
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  onset: string | null;
  /** When the weather ends, if NWS gives one. */
  ends: string | null;
  /** When this message lapses; often replaced by a newer one before then. */
  expires: string | null;
  area: string;
  description: string;
  instruction: string | null;
  sender: string;
}

export interface ForecastDay { day: ForecastPeriod; night: ForecastPeriod | null }

/**
 * The cards in the forecast strip: a day with the night after it. Once today's
 * daytime forecast is gone (about 6 PM), tonight gets a card of its own.
 */
export function forecastDays(periods: ForecastPeriod[]): ForecastDay[] {
  const out: ForecastDay[] = [];
  periods.forEach((p, i) => {
    if (!p.isDaytime) {
      if (i === 0) out.push({ day: p, night: null });
      return;
    }
    const next = periods[i + 1];
    out.push({ day: p, night: next && !next.isDaytime ? next : null });
  });
  return out.slice(0, 7);
}

/** The hours that belong to a card, leaving out any that are over. */
export function hoursFor(hours: ForecastHour[], { day }: ForecastDay, now = Date.now()): ForecastHour[] {
  const from = Date.parse(day.startTime);
  const to = day.endTime ? Date.parse(day.endTime) : from + 12 * 3600_000;
  const date = day.startTime.slice(0, 10);
  return hours.filter(h => {
    const t = Date.parse(h.startTime);
    if (t + 3600_000 <= now) return false;
    return day.isDaytime ? h.startTime.slice(0, 10) === date : t >= from && t < to;
  });
}

// The park's clock time, read as if it were UTC so no device zone gets in.
const parkClock = (iso: string) => new Date(`${iso.slice(0, 19)}Z`);

/** "1 PM" */
export function hourLabel(iso: string): string {
  return parkClock(iso).toLocaleTimeString('en-US', { hour: 'numeric', timeZone: 'UTC' });
}

/** "Saturday, January 2" */
export function forecastDate(iso: string): string {
  return parkClock(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/**
 * "Today", "Tomorrow", or the weekday, for a card in the strip. NWS's own names
 * can be a holiday ("New Year's Day"), so the weekday comes from the date.
 */
export function forecastDayLabel(p: ForecastPeriod, weekday: 'short' | 'long', now = new Date()): string {
  if (!p.isDaytime) return p.name;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((Date.parse(`${p.startTime.slice(0, 10)}T00:00:00Z`) - today) / 86400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return parkClock(p.startTime).toLocaleDateString('en-US', { weekday, timeZone: 'UTC' });
}

function alertTime(iso: string): string {
  const d = parkClock(iso);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).replace(':00', '');
  return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}, ${time}`;
}

/** "Until Sun, Jan 3, 8 AM", or when it starts if that's still ahead. Null when NWS gives no end. */
export function alertWhen(a: WeatherAlert, now = Date.now()): string | null {
  if (a.onset && Date.parse(a.onset) > now) {
    return a.ends ? `${alertTime(a.onset)} to ${alertTime(a.ends)}` : `From ${alertTime(a.onset)}`;
  }
  return a.ends ? `Until ${alertTime(a.ends)}` : null;
}

/** Whether an alert still stands; a saved copy can be a few minutes old. */
export function alertStands(a: WeatherAlert, now = Date.now()): boolean {
  const end = a.ends ?? a.expires;
  return !end || Date.parse(end) > now;
}

/** NWS wraps its text at 69 characters; keep only the breaks between paragraphs. */
export function alertText(text: string): string {
  return text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map(p => p.replace(/\s*\n\s*/g, ' ').replace(/^\*\s*([A-Z][A-Z /]+)\.\.\.\s*/, (_, k: string) => `${k[0]}${k.slice(1).toLowerCase()}: `).trim())
    .filter(Boolean)
    .join('\n\n');
}

/** NWS gives "5 to 10 mph"; kilometers for people who use them. */
export function windLabel(speed: string, direction: string, unit: 'mi' | 'km'): string {
  const s = unit === 'km'
    ? speed.replace(/\d+/g, n => String(Math.round(Number(n) * 1.609344))).replace('mph', 'km/h')
    : speed;
  return direction ? `${s} ${direction}` : s;
}

/** A clear night isn't sunny. */
export function isClearNight(p: { isDaytime: boolean; shortForecast: string }): boolean {
  return !p.isDaytime && /clear|sunny/i.test(p.shortForecast);
}
