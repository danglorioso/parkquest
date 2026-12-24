"use client";

import {
  INTERESTS, type InterestId, type InterestSuggestions, type UpdateUserInterests, type UserInterests,
} from "@parkquest/types";

// Your interests on the web (v2.1 redesign), the same rules as the app's
// apps/mobile/lib/interests.ts: what you picked, or, until you pick, what
// your journal suggests. They shape Picked for you on Explore. Kept for the
// page session, so Explore and the Interests dialog agree without fetching
// twice. The Interests dialog opens anywhere with openInterestsDialog().

const CHANGE_EVENT = "pq:interests-changed";
const OPEN_EVENT = "pq:open-interests";

export interface InterestsState {
  /** null = never picked, so the suggestions stand in. */
  saved: InterestId[] | null;
  suggested: InterestId[];
  checkInDismissed: boolean;
}

let current: InterestsState | null = null;

export const activeInterests = (s: InterestsState | null): InterestId[] =>
  s ? (s.saved ?? s.suggested) : [];

export const interestLabels = (ids: InterestId[]) =>
  ids.map(id => INTERESTS.find(i => i.id === id)?.label ?? id);

/** "Big hikes and Dark skies" / "Big hikes, Wildlife and Dark skies". */
export function interestList(ids: InterestId[], joiner = " and "): string {
  const labels = interestLabels(ids);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")}${joiner}${labels[labels.length - 1]}`;
}

/** "Big hikes, Dark skies + 3 more": two names, then a count (as in the app). */
export function basedOnLine(ids: InterestId[]) {
  const labels = interestLabels(ids);
  if (labels.length <= 2) return labels.join(" and ");
  return `${labels.slice(0, 2).join(", ")} + ${labels.length - 2} more`;
}

export const cachedInterests = () => current;

export async function loadInterests(fresh = false): Promise<InterestsState | null> {
  if (current && !fresh) return current;
  try {
    const [mine, sug] = await Promise.all([fetch("/api/interests"), fetch("/api/interests/suggestions")]);
    if (!mine.ok) return current;
    const m = (await mine.json()) as UserInterests;
    const s = sug.ok ? ((await sug.json()) as InterestSuggestions) : { interests: [] as InterestId[] };
    current = { saved: m.interests, suggested: s.interests ?? [], checkInDismissed: m.check_in_dismissed };
    return current;
  } catch {
    return current;
  }
}

const emit = () => window.dispatchEvent(new CustomEvent(CHANGE_EVENT));

/** Saves your interests, dismisses the check-in card, or both. */
export async function saveInterests(update: UpdateUserInterests): Promise<boolean> {
  const before = current;
  if (current) {
    current = {
      ...current,
      saved: update.interests ?? current.saved,
      checkInDismissed: current.checkInDismissed || !!update.check_in_dismissed,
    };
    emit();
  }
  try {
    const res = await fetch("/api/interests", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const saved = (await res.json()) as UserInterests;
    current = { saved: saved.interests, suggested: current?.suggested ?? [], checkInDismissed: saved.check_in_dismissed };
    emit();
    return true;
  } catch {
    current = before;
    emit();
    return false;
  }
}

export function onInterestsChange(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  return () => window.removeEventListener(CHANGE_EVENT, cb);
}

/** Opens the Interests dialog (hosted by the signed-in shell). */
export function openInterestsDialog(opts: { fromCheckIn?: boolean } = {}) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: opts }));
}

export function onOpenInterestsDialog(cb: (opts: { fromCheckIn?: boolean }) => void) {
  const h = (e: Event) => cb((e as CustomEvent).detail ?? {});
  window.addEventListener(OPEN_EVENT, h);
  return () => window.removeEventListener(OPEN_EVENT, h);
}
