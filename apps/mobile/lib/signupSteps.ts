import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { nextSignupAttempt, type SignupAttempt, type SignupEvent } from '@parkquest/types';
import { req } from '@/lib/api';

// Reports sign-up screens for the admin dashboard (packages/types/src/signupSteps.ts).
// Saved on the phone, so closing the app partway and coming back is one attempt.
const KEY = 'pq_signup_attempt';

// One at a time: each event builds on the one before it.
let last: Promise<void> = Promise.resolve();

/** Never throws, and nothing waits for it: sign-up works the same if it fails. */
export function trackSignup(event: SignupEvent) {
  last = last.then(async () => {
    const prev = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as SignupAttempt | null;
    const next = nextSignupAttempt(prev, event, Date.now(), Crypto.randomUUID);
    if (!next) return;
    if (next.outcome) await AsyncStorage.removeItem(KEY);
    else await AsyncStorage.setItem(KEY, JSON.stringify(next));
    req('/api/signup-steps', null, { method: 'POST', body: JSON.stringify(next) }).catch(() => {});
  }).catch(() => {});
}
