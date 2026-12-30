import { isOnboardingPending } from '@/lib/onboarding';
import { trackSignup } from '@/lib/signupSteps';

// Leaving the sign-in screens once a session is live: onboarding for a new
// account, Explore for everyone else. Two places notice the new session at
// nearly the same moment, the screen that made it and AuthSync (app/_layout),
// and a second replace throws the page away and builds it again. So only the
// first one navigates.
const SAME_SIGN_IN_MS = 4000;
let lastEntered = 0;

export function enterApp(router: { replace: (href: never) => void }) {
  if (Date.now() - lastEntered < SAME_SIGN_IN_MS) return;
  lastEntered = Date.now();
  trackSignup({ outcome: isOnboardingPending() ? 'joined' : 'signed_in' });
  router.replace((isOnboardingPending() ? '/onboarding' : '/(tabs)/parks') as never);
}

/** Signed out: the next sign-in navigates again, however soon it comes. */
export function leftApp() { lastEntered = 0; }
