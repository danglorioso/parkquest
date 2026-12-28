// What Create account needs before it can go, the same on the app and the web.
// Each field gets the message to show under it, or null when it's fine.

export const PASSWORD_MIN = 8;

/** One @, no spaces, and a dot in the domain. Clerk does the real check. */
export const isEmail = (email: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email.trim());

export interface SignUpErrors { email: string | null; password: string | null; terms: string | null }

export function signUpErrors(form: { email: string; password: string; agreed: boolean }): SignUpErrors {
  return {
    email: isEmail(form.email) ? null
      : form.email.trim() ? 'Enter a valid email, like name@example.com.' : 'Enter your email.',
    password: form.password.length >= PASSWORD_MIN ? null
      : form.password ? `Use at least ${PASSWORD_MIN} characters.` : 'Choose a password.',
    terms: form.agreed ? null : TERMS_ERROR,
  };
}

export const TERMS_ERROR = 'Check this box to continue.';
