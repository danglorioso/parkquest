import { nextSignupAttempt, type SignupAttempt, type SignupEvent } from '@parkquest/types';

// Reports sign-up screens for the admin dashboard (packages/types/src/signupSteps.ts).
// Kept for this tab only, which is enough to last through Apple's and Google's pages.
const KEY = 'pq_signup_attempt';

function read(): SignupAttempt | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}

/** Never throws and never waits: sign-up works the same if it fails. */
export function trackSignup(event: SignupEvent) {
  try {
    const next = nextSignupAttempt(read(), event, Date.now(), () => crypto.randomUUID());
    if (!next) return;
    if (next.outcome) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(next));
    fetch('/api/signup-steps', {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next),
    }).catch(() => {});
  } catch { /* storage blocked */ }
}
