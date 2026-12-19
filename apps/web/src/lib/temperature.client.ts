"use client";

import { defaultTempUnit, tempIn, type TempUnit } from "@parkquest/types";
import { browserSetting } from "@/lib/browserSetting.client";

// °F or °C for every temperature on the site (Settings › Appearance ›
// Temperature), as in the app. Kept in this browser; until it's picked, it
// follows the browser's language region (US → °F, most other places → °C).
// °F while rendering on the server; the browser's choice right after.

const setting = browserSetting<TempUnit>("pq-temperature-unit", ["F", "C"], defaultTempUnit, "F");

export const useTemperatureUnit = setting.use;
export const setTemperatureUnit = setting.set;

/** `fmt(72)` → "72°" or "22°" in the chosen unit; `from` is the forecast's own unit. */
export function useFormatTemp() {
  const unit = useTemperatureUnit();
  return (value: number, from?: string | null) => `${tempIn(value, unit, from)}°`;
}
