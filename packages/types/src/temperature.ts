// Temperatures in °F or °C (tester, Dec 18: add a Celsius setting). Forecasts
// come from the US weather service in °F; they're converted for display only.

export type TempUnit = 'F' | 'C';

// Regions that use Fahrenheit: the US and its territories, and a few others.
const FAHRENHEIT_REGIONS = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH']);

/** The unit for a locale like "en-US" or "zh-Hans-CN", until someone picks one. °F when there's no region. */
export function defaultTempUnit(locale?: string | null): TempUnit {
  const region = locale?.match(/[-_]([A-Za-z]{2})(?=[-_]|$)/)?.[1]?.toUpperCase();
  if (!region) return 'F';
  return FAHRENHEIT_REGIONS.has(region) ? 'F' : 'C';
}

/** A temperature rounded in `unit`. `from` is the unit it came in ('F' or 'C'; °F if unknown). */
export function tempIn(value: number, unit: TempUnit, from?: string | null): number {
  const f = from?.toUpperCase() === 'C' ? (value * 9) / 5 + 32 : value;
  return Math.round(unit === 'C' ? ((f - 32) * 5) / 9 : f);
}

export const TEMP_UNIT_LABEL: Record<TempUnit, string> = { F: 'Fahrenheit (°F)', C: 'Celsius (°C)' };
