// Distances in miles or kilometers (Dan, Dec 18: a setting like Temperature).
// Miles go with feet for elevation; kilometers with meters. Everything is
// stored in meters (hikes) or computed in miles (how far a park is), and
// converted for display only.

export type DistanceUnit = 'mi' | 'km';

export const METERS_PER_MILE = 1609.344;
export const KM_PER_MILE = 1.609344;

// Regions that measure distance in miles: the US and its territories, the UK,
// Liberia, and Myanmar.
const MILES_REGIONS = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'GB', 'LR', 'MM']);

/** The unit for a locale like "en-US" or "en-GB", until someone picks one. Miles when there's no region. */
export function defaultDistanceUnit(locale?: string | null): DistanceUnit {
  const region = locale?.match(/[-_]([A-Za-z]{2})(?=[-_]|$)/)?.[1]?.toUpperCase();
  if (!region) return 'mi';
  return MILES_REGIONS.has(region) ? 'mi' : 'km';
}

export const DISTANCE_UNIT_LABEL: Record<DistanceUnit, string> = { mi: 'Miles (mi)', km: 'Kilometers (km)' };

/** "Miles" or "Kilometers", for a stat strip's label. */
export const DISTANCE_UNIT_WORD: Record<DistanceUnit, string> = { mi: 'Miles', km: 'Kilometers' };

/** Meters as a number in `unit`, unrounded. */
export function metersIn(meters: number, unit: DistanceUnit): number {
  return unit === 'km' ? meters / 1000 : meters / METERS_PER_MILE;
}

/** One decimal under 10, whole numbers from there ("4.2", "12", "1,240"). */
function fmtAmount(n: number): string {
  return n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US');
}

/** A hike's distance: "4.2 mi" or "6.8 km". */
export function fmtDistance(meters: number, unit: DistanceUnit): string {
  return `${fmtAmount(metersIn(meters, unit))} ${unit}`;
}

/** Just the number, for a stat strip that labels it "Miles" or "Kilometers". */
export function fmtDistanceNumber(meters: number, unit: DistanceUnit): string {
  return fmtAmount(metersIn(meters, unit));
}

/** How far away a park is, from a distance in miles: "38 mi" or "61 km". */
export function fmtMilesAway(miles: number, unit: DistanceUnit): string {
  return fmtDistance(miles * METERS_PER_MILE, unit);
}

/** A whole number of miles or kilometers with its word: "1,240 miles", "1,996 kilometers". */
export function fmtMilesLong(miles: number, unit: DistanceUnit): string {
  const n = Math.round(unit === 'km' ? miles * KM_PER_MILE : miles).toLocaleString('en-US');
  return `${n} ${unit === 'km' ? 'kilometers' : 'miles'}`;
}

/** Elevation gain: "1,250 ft" with miles, "381 m" with kilometers. */
export function fmtElevation(meters: number, unit: DistanceUnit): string {
  return unit === 'km'
    ? `${Math.round(meters).toLocaleString('en-US')} m`
    : `${Math.round(meters * 3.28084).toLocaleString('en-US')} ft`;
}

/** Pace: "18:30 /mi" or "11:30 /km". */
export function fmtPace(meters: number, seconds: number, unit: DistanceUnit): string {
  if (meters <= 0) return '—';
  const per = seconds / metersIn(meters, unit);
  let m = Math.floor(per / 60);
  let s = Math.round(per % 60);
  if (s === 60) { m += 1; s = 0; }
  return `${m}:${String(s).padStart(2, '0')} /${unit}`;
}
