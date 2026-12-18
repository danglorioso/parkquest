import { DeviceEventEmitter } from 'react-native';
import {
  INTERESTS, type InterestId, type InterestSuggestions, type UpdateUserInterests, type UserInterests,
} from '@parkquest/types';

// Your interests (v2.1 redesign): what you picked, or, until you pick, what your
// journal suggests (GET /api/interests/suggestions). They shape Picked for you
// on Explore. Kept here for the rest of the app open, so Explore and the
// Interests sheet agree without fetching twice.

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const CHANGE_EVENT = 'pq.interests.changed';

export interface InterestsState {
  /** null = never picked, so the suggestions stand in. */
  saved: InterestId[] | null;
  suggested: InterestId[];
  checkInDismissed: boolean;
}

let current: InterestsState | null = null;

/** The interests that count: what you picked, else what your journal suggests. */
export const activeInterests = (s: InterestsState | null): InterestId[] =>
  s ? (s.saved ?? s.suggested) : [];

/** "Big hikes and Dark skies" / "Big hikes, Wildlife and Dark skies". */
export function interestList(ids: InterestId[], joiner = ' and '): string {
  const labels = ids.map(id => INTERESTS.find(i => i.id === id)?.label ?? id);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')}${joiner}${labels[labels.length - 1]}`;
}

export const interestLabels = (ids: InterestId[]) =>
  ids.map(id => INTERESTS.find(i => i.id === id)?.label ?? id);

export function cachedInterests() {
  return current;
}

/** Loads (once per app open, unless `fresh`) your interests and the suggestions. */
export async function loadInterests(token: string, fresh = false): Promise<InterestsState | null> {
  if (current && !fresh) return current;
  try {
    const headers = { Authorization: `Bearer ${token}` };
    const [mine, sug] = await Promise.all([
      fetch(`${BASE}/api/interests`, { headers }),
      fetch(`${BASE}/api/interests/suggestions`, { headers }),
    ]);
    if (!mine.ok) return current;
    const m = await mine.json() as UserInterests;
    const s = sug.ok ? await sug.json() as InterestSuggestions : { interests: [] };
    current = { saved: m.interests, suggested: s.interests ?? [], checkInDismissed: m.check_in_dismissed };
    return current;
  } catch {
    return current;
  }
}

/** Saves your interests, dismisses the check-in card, or both. */
export async function saveInterests(token: string, update: UpdateUserInterests): Promise<boolean> {
  const before = current;
  if (current) {
    current = {
      ...current,
      saved: update.interests ?? current.saved,
      checkInDismissed: current.checkInDismissed || !!update.check_in_dismissed,
    };
    DeviceEventEmitter.emit(CHANGE_EVENT);
  }
  try {
    const res = await fetch(`${BASE}/api/interests`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const saved = await res.json() as UserInterests;
    current = {
      saved: saved.interests,
      suggested: current?.suggested ?? [],
      checkInDismissed: saved.check_in_dismissed,
    };
    DeviceEventEmitter.emit(CHANGE_EVENT);
    return true;
  } catch {
    current = before;
    DeviceEventEmitter.emit(CHANGE_EVENT);
    return false;
  }
}

export function onInterestsChange(cb: () => void) {
  const sub = DeviceEventEmitter.addListener(CHANGE_EVENT, cb);
  return () => sub.remove();
}
