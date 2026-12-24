// Onboarding (v2.1 redesign) shows once, right after an account is created.
// Creating the account marks it pending, before the session goes live, so
// AuthSync and the auth screens send the new account to /onboarding instead
// of the tabs. Existing accounts never see it. The flag lives in memory: if
// the app is closed mid-way, onboarding is skipped, and interests and stamps
// can still be added from Explore and +.

let pending = false;

export function markOnboardingPending() { pending = true; }

export function isOnboardingPending() { return pending; }

export function finishOnboarding() { pending = false; }
