import * as Location from 'expo-location';
import { router } from 'expo-router';

// The location primer (v2.1 redesign): before the iOS prompt, a small sheet
// says why ParkQuest wants location ("See what's close"). It only appears when
// a feature needs location: the Nearest sort, the map's locate button and
// the Near you collection. If location was turned off, the same sheet says
// so and offers Settings instead. The sheet is app/location.tsx.

export type PrimerMode = 'ask' | 'denied';

let pending: ((granted: boolean) => void) | null = null;

/**
 * Resolves true once location is allowed: at once if it already is,
 * otherwise after the primer sheet (and the iOS prompt) closes.
 */
export async function ensureLocationPermission(): Promise<boolean> {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status === 'granted') return true;
  const mode: PrimerMode = status === 'undetermined' ? 'ask' : 'denied';
  pending?.(false);
  return new Promise(resolve => {
    pending = resolve;
    router.push({ pathname: '/location', params: { mode } });
  });
}

/** Called by the sheet once, when it knows the answer or closes. */
export function finishLocationPrimer(granted: boolean) {
  const resolve = pending;
  pending = null;
  resolve?.(granted);
}
