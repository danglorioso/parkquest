// Where people leave sign-up (Dan, Dec 30, 2026). The app and the website note
// each sign-up screen someone reaches, for the admin dashboard. Anonymous: a
// random ID made for the attempt, never an email, a name, or an account.
//
// Every report carries the whole attempt so far, numbered, so one that's lost
// or arrives late doesn't matter: the newest wins.

export const SIGNUP_STEPS = ['start', 'provider', 'create', 'verify', 'username'] as const;
export type SignupStep = (typeof SIGNUP_STEPS)[number];

/** Each screen by the title it has. The website's first screen is the landing page, which isn't counted. */
export const SIGNUP_STEP_LABEL: Record<SignupStep, string> = {
  start: 'Start your quest',
  provider: 'Apple or Google',
  create: 'Create your account',
  verify: 'Check your email',
  username: 'One last thing',
};

export const SIGNUP_METHODS = ['email', 'apple', 'google'] as const;
export type SignupMethod = (typeof SIGNUP_METHODS)[number];

/** joined: made an account. signed_in: had one already, so it wasn't a sign-up. */
export const SIGNUP_OUTCOMES = ['joined', 'signed_in'] as const;
export type SignupOutcome = (typeof SIGNUP_OUTCOMES)[number];

export interface SignupAttempt {
  id: string;
  /** Goes up by one with each report. */
  seq: number;
  /** The last screen they were on, and every one they reached. */
  step: SignupStep;
  seen: SignupStep[];
  method: SignupMethod | null;
  /** Clerk's code for the last error shown on `step`, such as form_code_incorrect. */
  problem: string | null;
  outcome: SignupOutcome | null;
  /** When it began, in milliseconds. */
  startedAt: number;
}

/** What just happened. A `step` can come with how they're signing up. */
export type SignupEvent =
  | { step: SignupStep; method?: SignupMethod }
  | { problem: string }
  | { outcome: SignupOutcome };

/** Someone who comes back within a week carries on with the same attempt. */
const ATTEMPT_MS = 7 * 86_400_000;

/** The attempt after `event`, or null when there's nothing new to report. */
export function nextSignupAttempt(prev: SignupAttempt | null, event: SignupEvent, now: number, newId: () => string): SignupAttempt | null {
  const current = prev && !prev.outcome && now - prev.startedAt < ATTEMPT_MS ? prev : null;
  if ('step' in event) {
    const { step, method = null } = event;
    if (!current) return { id: newId(), seq: 1, step, seen: [step], method, problem: null, outcome: null, startedAt: now };
    if (current.step === step && (!method || method === current.method)) return null;
    return {
      ...current, seq: current.seq + 1, step, problem: null,
      seen: current.seen.includes(step) ? current.seen : [...current.seen, step],
      method: method ?? current.method,
    };
  }
  // An error or an ending only means something once a sign-up has begun.
  if (!current) return null;
  if ('problem' in event) return current.problem === event.problem ? null : { ...current, seq: current.seq + 1, problem: event.problem };
  return { ...current, seq: current.seq + 1, outcome: event.outcome };
}

const PROBLEM_LABEL: Record<string, string> = {
  form_code_incorrect: 'wrong code',
  verification_expired: 'expired code',
  verification_failed: 'too many wrong codes',
  form_identifier_exists: 'email or username taken',
  form_password_pwned: 'password found in a data breach',
  form_password_length_too_short: 'password too short',
  form_param_format_invalid: 'email not valid',
  captcha_invalid: 'bot check failed',
  too_many_requests: 'too many tries',
};

export const signupProblemLabel = (code: string) => PROBLEM_LABEL[code] ?? code.replace(/_/g, ' ');

/** The admin dashboard's numbers for one kind of device. */
export interface SignupStepStats {
  where: 'app' | 'web';
  started: number;
  joined: number;
  /** Not finished, with nothing for an hour. The rest are still going. */
  left: number;
  /** Screens anyone reached, in order. `problem` is the most common error among those who left there. */
  steps: { step: SignupStep; reached: number; left: number; problem: string | null }[];
}
