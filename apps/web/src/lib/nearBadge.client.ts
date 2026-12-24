"use client";

// "One more for {badge}" on Explore (v2.1 redesign, as in the app): the badge
// you're one park away from. GET /api/badges also awards badges, so the
// sidebar (DesktopShell) fetches it once a session and leaves the answer
// here; Explore waits a moment for it before picking its greeting.
// Kept per account, so a second account in the same tab never sees it.

const key = (userId: string) => `pq_near_badge:${userId}`;
const EVENT = "pq:near-badge";

type BadgeProgress = {
  earned: boolean;
  name: string;
  progress_target?: number | null;
  progress_current?: number | null;
};

export function rememberNearBadge(userId: string, badges: BadgeProgress[]) {
  const near = badges.find(b => !b.earned && b.progress_target && b.progress_target > 1
    && b.progress_target - (b.progress_current ?? 0) === 1);
  try { sessionStorage.setItem(key(userId), near?.name ?? ""); } catch { /* blocked */ }
  window.dispatchEvent(new Event(EVENT));
}

/** True once this session has an answer for this account (even "none"). */
export function hasNearBadge(userId: string) {
  try { return sessionStorage.getItem(key(userId)) !== null; } catch { return false; }
}

/** The badge name, or null. Waits up to `waitMs` for the sidebar's fetch. */
export function nearBadge(userId: string, waitMs = 2500): Promise<string | null> {
  const read = (): string | null | undefined => {
    try {
      const v = sessionStorage.getItem(key(userId));
      return v === null ? undefined : v || null;
    } catch { return null; }
  };
  const now = read();
  if (now !== undefined) return Promise.resolve(now);
  return new Promise(resolve => {
    const done = () => {
      window.removeEventListener(EVENT, done);
      clearTimeout(timer);
      resolve(read() ?? null);
    };
    const timer = setTimeout(done, waitMs);
    window.addEventListener(EVENT, done);
  });
}

/** After a log the answer may be stale: drop it so the sidebar asks again. */
export function forgetNearBadges() {
  try {
    const stale: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k?.startsWith("pq_near_badge:")) stale.push(k);
    }
    stale.forEach(k => sessionStorage.removeItem(k));
  } catch { /* blocked */ }
}
