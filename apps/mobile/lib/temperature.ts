import { defaultTempUnit, tempIn, type TempUnit } from '@parkquest/types';
import { deviceSetting, phoneLocale } from '@/lib/deviceSetting';

// °F or °C for every temperature in the app (Settings › Preferences ›
// Temperature). Kept on the phone; until it's picked, it follows the phone's
// region (US → °F, most other places → °C).

const setting = deviceSetting<TempUnit>('pq-temperature-unit', ['F', 'C'], () => defaultTempUnit(phoneLocale()));

export const useTemperatureUnit = setting.use;
export const setTemperatureUnit = setting.set;

/** `fmt(72)` → "72°" or "22°" in the chosen unit; `from` is the forecast's own unit. */
export function useFormatTemp() {
  const u = useTemperatureUnit();
  return (value: number, from?: string | null) => `${tempIn(value, u, from)}°`;
}
