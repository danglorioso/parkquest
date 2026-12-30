"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp, useUser } from "@clerk/nextjs";
import { Check, ChevronLeft, Eye, EyeOff } from "lucide-react";
import { ForgotPasswordForm } from "@/components/AuthHeroLayout";
import { isUsernameTaken, UsernameField, useUsernameCheck } from "@/components/auth/UsernameField";
import { signUpErrors } from "@parkquest/types";
import { LAST_METHOD_KEY, readLastAccount, type LastAccount } from "@/lib/lastAccount";
import { trackSignup } from "@/lib/signupSteps.client";

// Sign-in and create account on the web (v2.1 redesign, session 40), the same
// steps as the app (design doc: Sign-in, all platforms):
// - Welcome: Continue with Apple (white) / Google, or, Sign in with email,
//   "New to ParkQuest? Create an account", Terms.
// - Returning (an account was used in this browser): the last account's
//   card, one-tap Continue, Use another account.
// - Email sign-in: email or username, password with Show, Forgot password?
// - Create account: Apple / Google side by side, or with email: email,
//   password with a strength meter, and the Terms checkbox with "I'm at
//   least 13". The button stays faded until those are in, and pressing it
//   then points out what's missing.
// - Verify: six code boxes over one field (so browsers fill the code from
//   Mail or Messages), a resend countdown, Use a different email.
// - One last thing (session 48): optional names and the username with its
//   live check, then onboarding. Apple and Google sign-ups get the same step
//   on /onboarding/username, and a sign-up left there comes back to it.
// Clerk underneath, as before. Used on the landing page and in the header's
// sign-in / create-account dialogs.

export type AuthStep = "welcome" | "returning" | "email" | "trust" | "forgot" | "create" | "verify" | "username";

/** Set when a new account finishes signing up: /onboarding shows once for it. */
export const ONBOARDING_KEY = "pq_onboarding_pending";

const clerkMsg = (e: unknown, fallback = "Something went wrong. Try again.") => {
  const err = (e as { errors?: { code?: string; longMessage?: string; message?: string }[] })?.errors?.[0];
  return { code: err?.code, text: err?.longMessage ?? err?.message ?? fallback };
};

// Back from One last thing: don't reopen it until the page loads again.
let pendingSignUpDismissed = false;
const dismissPendingSignUp = () => { pendingSignUpDismissed = true; };

type SignUpLike = NonNullable<ReturnType<typeof useSignUp>["signUp"]>;

/** A sign-up with a verified email or a linked Apple / Google account, waiting only for its username. */
function needsUsername(su: SignUpLike) {
  if (su.status !== "missing_requirements" || !su.missingFields.includes("username")) return false;
  return su.verifications.emailAddress.status === "verified" || su.verifications.externalAccount.status === "verified";
}

const safeRedirect = (r: string | undefined) => (r && r.startsWith("/") && !r.startsWith("//") ? r : "/parks");

function strength(pw: string) {
  if (!pw) return 0;
  let s = pw.length >= 8 ? 1 : 0;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4);
}

export function AuthFlow({ initial, redirectTo, onDone }: {
  /** Where to start. Defaults to Returning when this browser has a last account, else Welcome. */
  initial?: AuthStep;
  redirectTo?: string;
  /** Called after signing in or finishing sign-up (dialogs close themselves). */
  onDone?: () => void;
}) {
  const router = useRouter();
  const { signIn, setActive: setSIActive, isLoaded: siLoaded } = useSignIn();
  const { signUp, setActive: setSUActive, isLoaded: suLoaded } = useSignUp();
  const [last, setLast] = useState<LastAccount | null>(null);
  const [step, setStep] = useState<AuthStep>(initial ?? "welcome");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sign in
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState("");
  // A wrong or expired code (the code boxes show it); `shake` replays the shake.
  const [codeError, setCodeError] = useState<"wrong" | "expired" | null>(null);
  const [shake, setShake] = useState(0);
  // Create account
  const [email, setEmail] = useState("");
  const [newPw, setNewPw] = useState("");
  const [agreed, setAgreed] = useState(false);
  // The email shows what's wrong once you leave the field; everything does
  // after a press on Create account.
  const [tried, setTried] = useState(false);
  const [leftEmail, setLeftEmail] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const agreeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const l = readLastAccount();
    setLast(l);
    if (!initial && l) setStep("returning");
    if (l?.identifier) setIdentifier(l.identifier);
  }, [initial]);

  // A sign-up left on One last thing (email verified, or Apple / Google
  // linked) comes back to it: Clerk keeps it in this browser until it expires.
  // Checked once, as soon as Clerk has loaded (state set during render).
  const [resumeChecked, setResumeChecked] = useState(false);
  if (!resumeChecked && suLoaded && signUp) {
    setResumeChecked(true);
    if (!pendingSignUpDismissed && needsUsername(signUp)) setStep("username");
  }

  // For the admin dashboard: which screen people leave on. One last thing
  // reports itself, since Apple and Google sign-ups reach it on its own page.
  useEffect(() => {
    if (step === "create") trackSignup({ step });
    else if (step === "verify") trackSignup({ step, method: "email" });
  }, [step]);

  const go = (s: AuthStep) => { setError(null); setCodeError(null); setStep(s); };

  // Wrong code: clear, shake, red boxes. Expired: say so and offer Resend.
  const codeFailed = (err: unknown) => {
    const m = clerkMsg(err, "That code didn't work.");
    if (step === "verify" && m.code) trackSignup({ problem: m.code });
    setCode("");
    if (m.code === "form_code_incorrect") { setCodeError("wrong"); setShake(n => n + 1); }
    else if (m.code === "verification_expired") setCodeError("expired");
    else setError(m.text);
  };

  const finishSignIn = () => {
    try { localStorage.setItem("pq_returning", "1"); localStorage.setItem(LAST_METHOD_KEY, "email"); } catch { /* blocked */ }
    onDone?.();
    router.push(safeRedirect(redirectTo));
  };

  const finishSignUp = () => {
    try { sessionStorage.setItem(ONBOARDING_KEY, "1"); localStorage.setItem("pq_returning", "1"); localStorage.setItem(LAST_METHOD_KEY, "email"); } catch { /* blocked */ }
    onDone?.();
    router.push("/onboarding");
  };

  const oauth = async (provider: "apple" | "google", mode: "signin" | "signup") => {
    if (!siLoaded || !suLoaded) return;
    setBusy(provider);
    setError(null);
    // Welcome back is someone with an account already.
    if (step !== "returning") trackSignup({ step: "provider", method: provider });
    try {
      localStorage.setItem(LAST_METHOD_KEY, provider);
      if (redirectTo) sessionStorage.setItem("pq_auth_redirect", safeRedirect(redirectTo));
      const strategy = provider === "apple" ? "oauth_apple" : "oauth_google";
      // Either way Clerk signs in an existing account or makes a new one; sso-callback sends new ones to the username step.
      if (mode === "signin") await signIn!.authenticateWithRedirect({ strategy, redirectUrl: "/sso-callback", redirectUrlComplete: safeRedirect(redirectTo) });
      else await signUp!.authenticateWithRedirect({ strategy, redirectUrl: "/sso-callback", redirectUrlComplete: "/onboarding/username" });
    } catch (e) {
      const m = clerkMsg(e);
      if (m.code) trackSignup({ problem: m.code });
      setError(m.text);
      setBusy(null);
    }
  };

  const signInWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siLoaded) return;
    setBusy("email"); setError(null);
    try {
      const res = await signIn!.create({ identifier: identifier.trim(), password });
      if (res.status === "complete") {
        await setSIActive!({ session: res.createdSessionId });
        finishSignIn();
      } else if ((res.status as string) === "needs_client_trust") {
        // A new browser: Clerk asks for a code sent to the account's email.
        const f = res.supportedFirstFactors?.find(x => x.strategy === "email_code");
        if (f && "emailAddressId" in f) await signIn!.prepareFirstFactor({ strategy: "email_code", emailAddressId: f.emailAddressId });
        setCode(""); go("trust");
      } else {
        setError("Sign-in couldn't be finished. Try again.");
      }
    } catch (err) {
      setError(clerkMsg(err).text);
    } finally {
      setBusy(null);
    }
  };

  const verifyTrust = async (value: string) => {
    if (!siLoaded || value.length < 6) return;
    setBusy("code"); setError(null);
    try {
      const res = await signIn!.attemptFirstFactor({ strategy: "email_code", code: value });
      if (res.status === "complete") { await setSIActive!({ session: res.createdSessionId }); finishSignIn(); }
    } catch (err) {
      codeFailed(err);
    } finally {
      setBusy(null);
    }
  };

  const pwScore = strength(newPw);
  const wrong = signUpErrors({ email, password: newPw, agreed });
  const canCreate = !wrong.email && !wrong.password && !wrong.terms;

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) {
      setTried(true);
      (wrong.email ? emailRef : wrong.password ? passwordRef : agreeRef).current?.focus();
      return;
    }
    if (!suLoaded || busy) return;
    setBusy("create"); setError(null);
    try {
      // The username comes after Verify (One last thing).
      await signUp!.create({ emailAddress: email.trim(), password: newPw });
      await signUp!.prepareEmailAddressVerification({ strategy: "email_code" });
      setCode(""); go("verify");
    } catch (err) {
      const m = clerkMsg(err);
      if (m.code) trackSignup({ problem: m.code });
      if (m.code === "form_identifier_exists") { setIdentifier(email.trim()); go("email"); setError("That email already has an account. Sign in instead."); }
      else setError(m.text);
    } finally {
      setBusy(null);
    }
  };

  const verifySignUp = async (value: string) => {
    if (!suLoaded || value.length < 6) return;
    setBusy("code"); setError(null);
    try {
      const res = await signUp!.attemptEmailAddressVerification({ code: value });
      if (res.status === "complete") { await setSUActive!({ session: res.createdSessionId }); finishSignUp(); }
      // Still needs the username: One last thing.
      else if (res.status === "missing_requirements") go("username");
      else setError("Verification isn't finished yet. Try again.");
    } catch (err) {
      codeFailed(err);
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    try {
      if (step === "verify") await signUp!.prepareEmailAddressVerification({ strategy: "email_code" });
      else {
        const f = signIn!.supportedFirstFactors?.find(x => x.strategy === "email_code");
        if (f && "emailAddressId" in f) await signIn!.prepareFirstFactor({ strategy: "email_code", emailAddressId: f.emailAddressId });
      }
      setError(null); setCodeError(null);
    } catch (err) { setError(clerkMsg(err).text); }
  };

  const codeEntry = (verify: (v: string) => void, differentEmail: AuthStep) => (
    <>
      <CodeBoxes
        value={code}
        onChange={v => { setCode(v); setCodeError(null); }}
        onComplete={verify}
        disabled={busy === "code"}
        invalid={codeError === "wrong"}
        shake={shake}
      />
      {codeError && (
        <div role="alert" style={{ fontSize: 13.5, color: "#E5484D", margin: "10px 0 0" }}>
          {codeError === "wrong" ? "That code didn't work. Check the latest email." : "That code has expired. Send a new one."}
        </div>
      )}
      <button type="button" onClick={() => verify(code)} disabled={code.length < 6 || busy === "code"} style={{ ...primaryBtn, marginTop: 16, opacity: code.length < 6 ? 0.5 : 1 }}>
        {busy === "code" ? "Checking…" : "Verify"}
      </button>
      <ResendLine onResend={resend} ready={codeError === "expired"} onDifferentEmail={() => { setCode(""); go(differentEmail); }} />
    </>
  );

  const terms = (
    <p style={{ fontSize: 12.5, lineHeight: "18px", color: "var(--ink-mute)", textAlign: "center", margin: "16px 0 0" }}>
      By continuing you agree to the <Link href="/terms" style={linkStyle}>Terms</Link> and <Link href="/privacy" style={linkStyle}>Privacy Policy</Link>.
    </p>
  );
  const errorLine = error && <div role="alert" style={{ fontSize: 13.5, color: "#E5484D", margin: "10px 0 0" }}>{error}</div>;
  const back = (to: AuthStep, before?: () => void) => (
    <button type="button" onClick={() => { before?.(); go(to); }} aria-label="Back" style={{ display: "inline-flex", alignItems: "center", gap: 2, marginBottom: 14, padding: "6px 10px 6px 4px", borderRadius: 16, border: "0.5px solid var(--hairline)", background: "var(--surface)", cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
      <ChevronLeft size={17} /> Back
    </button>
  );

  if (step === "returning" && last) {
    const method = last.method ?? "email";
    return (
      <div>
        <Title title="Welcome back" sub="Pick up where you left off." />
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, background: "var(--surface)", border: "0.5px solid var(--hairline)", marginBottom: 14 }}>
          {last.imageUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={last.imageUrl} alt="" style={{ width: 46, height: 46, borderRadius: 23, objectFit: "cover" }} />
            : <span style={{ width: 46, height: 46, borderRadius: 23, background: "var(--primary)", color: "#FFFBF1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>{(last.name ?? "?")[0]?.toUpperCase()}</span>}
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>{last.name ?? last.identifier ?? "Your account"}</span>
            <span style={{ display: "block", fontSize: 13.5, color: "var(--ink-mute)" }}>Last signed in with {method === "apple" ? "Apple" : method === "google" ? "Google" : "email"}</span>
          </span>
        </div>
        {method === "email"
          ? <button type="button" onClick={() => go("email")} style={primaryBtn}>Continue</button>
          : <ProviderButton provider={method} busy={busy === method} onClick={() => oauth(method, "signin")} label={`Continue with ${method === "apple" ? "Apple" : "Google"}`} />}
        {/* Not "Use another account": one account each (Dan, Dec 23). */}
        <button type="button" onClick={() => go("welcome")} style={{ ...ghostBtn, marginTop: 10 }}>Not you? Sign in</button>
        {errorLine}
        {terms}
      </div>
    );
  }

  if (step === "email" || step === "trust") {
    return (
      <div>
        {back(step === "trust" ? "email" : last ? "returning" : "welcome")}
        {step === "trust" ? (
          <>
            <Title title="Check your email" sub="We sent a code to confirm it's you signing in on this browser." />
            {codeEntry(verifyTrust, "email")}
          </>
        ) : (
          <form onSubmit={signInWithPassword}>
            <Title title="Sign in" sub="Use your email or username." />
            <Input label="Email or username" value={identifier} onChange={setIdentifier} autoComplete="username" autoFocus />
            <div style={{ position: "relative" }}>
              <Input label="Password" type={showPw ? "text" : "password"} value={password} onChange={setPassword} autoComplete="current-password" />
              <button type="button" onClick={() => setShowPw(s => !s)} style={{ position: "absolute", right: 10, top: 33, background: "none", border: 0, cursor: "pointer", color: "var(--ink-mute)", display: "flex", alignItems: "center", gap: 4, fontFamily: "inherit", fontSize: 13, fontWeight: 600 }}>
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />} {showPw ? "Hide" : "Show"}
              </button>
            </div>
            <button type="button" onClick={() => go("forgot")} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 600, color: "var(--primary)", margin: "2px 0 16px" }}>Forgot password?</button>
            <button type="submit" disabled={!identifier.trim() || !password || busy === "email"} style={{ ...primaryBtn, opacity: !identifier.trim() || !password ? 0.5 : 1 }}>
              {busy === "email" ? "Signing in…" : "Sign in"}
            </button>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", textAlign: "center", margin: "14px 0 0" }}>
              Don&apos;t have an account? <button type="button" onClick={() => go("create")} style={inlineLink}>Create one</button>
            </p>
          </form>
        )}
        {errorLine}
      </div>
    );
  }

  if (step === "username") {
    return (
      <div>
        {/* Leaving keeps the sign-up: the next visit comes back here. */}
        {back(last ? "returning" : "welcome", dismissPendingSignUp)}
        <OneLastThing onDone={() => {
          try { localStorage.setItem(LAST_METHOD_KEY, "email"); } catch { /* blocked */ }
          onDone?.();
        }} />
      </div>
    );
  }

  if (step === "forgot") {
    return <ForgotPasswordForm initialEmail={identifier.includes("@") ? identifier : ""} onBack={() => go("email")} redirectTo={redirectTo ?? ""} />;
  }

  if (step === "create" || step === "verify") {
    return (
      <div>
        {/* Create has no Back (Dan, Dec 14): the dialog's X closes it, and
            "Already have an account? Sign in" covers the other way out. */}
        {step === "verify" && back("create")}
        {step === "verify" ? (
          <>
            <Title title="Check your email" sub={`Enter the 6-digit code we sent to ${email}. Check your spam folder if it's not there.`} />
            {codeEntry(verifySignUp, "create")}
          </>
        ) : (
          // noValidate: our own messages, not the browser's.
          <form onSubmit={createAccount} noValidate>
            <Title title="Create your account" sub="Free, no ads, and your data stays yours." />
            <div style={{ display: "flex", gap: 8 }}>
              <ProviderButton provider="apple" small busy={busy === "apple"} onClick={() => oauth("apple", "signup")} label="Apple" />
              <ProviderButton provider="google" small busy={busy === "google"} onClick={() => oauth("google", "signup")} label="Google" />
            </div>
            <Divider label="or with email" />
            <Input label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" inputRef={emailRef}
              // A beat late: the message moves the form down, and what you
              // clicked to leave the field mustn't move from under the click.
              onBlur={() => setTimeout(() => setLeftEmail(email.trim() !== ""), 250)} error={tried || leftEmail ? wrong.email : null} />
            <Input label="Password" type="password" value={newPw} onChange={setNewPw} autoComplete="new-password" inputRef={passwordRef} error={tried ? wrong.password : null} hint={newPw ? ["Too short (8+ characters)", "Fair", "Good", "Strong", "Very strong"][pwScore] : "8 or more characters"} />
            {newPw && (
              <div style={{ display: "flex", gap: 4, margin: "-6px 0 14px" }}>
                {[1, 2, 3, 4].map(i => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: pwScore >= i ? ["#E5484D", "#E5A03F", "var(--visited)", "var(--visited)"][pwScore - 1] : "var(--hairline)" }} />)}
              </div>
            )}
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13.5, lineHeight: "19px", color: "var(--ink-soft)", cursor: "pointer", margin: `4px 0 ${tried && wrong.terms ? 4 : 16}px` }}>
              <AgreeBox checked={agreed} onChange={setAgreed} inputRef={agreeRef} error={tried ? wrong.terms : null} />
              <span>I agree to the <Link href="/terms" style={linkStyle}>Terms</Link> and <Link href="/privacy" style={linkStyle}>Privacy Policy</Link>, and I&apos;m at least 13.</span>
            </label>
            {tried && wrong.terms && <p id="pq-agree-error" style={{ ...fieldError, margin: "0 0 16px 30px" }}>{wrong.terms}</p>}
            {/* Clerk's bot check mounts here. */}
            <div id="clerk-captcha" />
            <button type="submit" disabled={busy === "create"} aria-disabled={!canCreate} style={{ ...primaryBtn, opacity: canCreate ? 1 : 0.5 }}>
              {busy === "create" ? "Creating…" : "Create account"}
            </button>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", textAlign: "center", margin: "14px 0 0" }}>
              Already have an account? <button type="button" onClick={() => go("email")} style={inlineLink}>Sign in</button>
            </p>
          </form>
        )}
        {errorLine}
      </div>
    );
  }

  // Welcome
  return (
    <div>
      <Title title="Start your quest." sub="Free, no ads, and your data stays yours." />
      <ProviderButton provider="apple" busy={busy === "apple"} onClick={() => oauth("apple", "signin")} label="Continue with Apple" />
      <div style={{ height: 10 }} />
      <ProviderButton provider="google" busy={busy === "google"} onClick={() => oauth("google", "signin")} label="Continue with Google" />
      <Divider label="or" />
      <button type="button" onClick={() => go("email")} style={primaryBtn}>Sign in with email</button>
      <p style={{ fontSize: 14.5, color: "var(--ink-soft)", textAlign: "center", margin: "16px 0 0" }}>
        New to ParkQuest? <button type="button" onClick={() => go("create")} style={inlineLink}>Create an account</button>
      </p>
      {errorLine}
      {terms}
    </div>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

function Title({ title, sub }: { title: string; sub: string }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h2 style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.8, lineHeight: 1.08, color: "var(--ink)", margin: 0 }}>{title}</h2>
      <p style={{ fontSize: 15, color: "var(--ink-mute)", margin: "6px 0 0" }}>{sub}</p>
    </div>
  );
}

function Input({ label, value, onChange, type = "text", autoComplete, autoFocus, optional, hint, hintTone, error, onBlur, inputRef }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string; autoFocus?: boolean;
  optional?: boolean; hint?: string; hintTone?: "good" | "bad";
  /** What's wrong with it: a red border, and the message in place of the hint. */
  error?: string | null;
  onBlur?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div style={{ flex: 1, minWidth: 0, marginBottom: 14 }}>
      <label htmlFor={id} style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: "var(--ink)", marginBottom: 6 }}>
        {label}{optional && <span style={{ fontWeight: 600, color: "var(--ink-mute)" }}> Optional</span>}
      </label>
      <input id={id} ref={inputRef} type={type} onBlur={onBlur} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus}
        style={{ width: "100%", boxSizing: "border-box", height: 46, borderRadius: 12, padding: "0 13px", fontSize: 15.5, fontFamily: "inherit", color: "var(--ink)", background: "var(--surface)", border: error ? "1px solid #E5484D" : "0.5px solid var(--hairline)", outline: "none" }} />
      {error && <p id={`${id}-error`} role="alert" style={{ ...fieldError, margin: "5px 0 0" }}>{error}</p>}
      {hint && !error && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12.5, marginTop: 5, fontWeight: hintTone ? 700 : 500, color: hintTone === "good" ? "var(--visited)" : hintTone === "bad" ? "#E5484D" : "var(--ink-mute)" }}>
          {hintTone === "good" && <Check size={13} strokeWidth={3} />}{hint}
        </div>
      )}
    </div>
  );
}

/** The Terms checkbox, drawn darker than the browser's own so it isn't missed. */
function AgreeBox({ checked, onChange, inputRef, error }: {
  checked: boolean; onChange: (v: boolean) => void; inputRef?: React.Ref<HTMLInputElement>; error?: string | null;
}) {
  return (
    <span style={{ position: "relative", width: 20, height: 20, flexShrink: 0 }}>
      <input
        ref={inputRef} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        aria-invalid={error ? true : undefined} aria-describedby={error ? "pq-agree-error" : undefined}
        style={{
          appearance: "none", WebkitAppearance: "none", display: "block", width: 20, height: 20, margin: 0, borderRadius: 6, cursor: "pointer",
          background: checked ? "var(--primary)" : "var(--surface)",
          border: error ? "2px solid #E5484D" : `1.5px solid ${checked ? "var(--primary)" : "var(--ink-soft)"}`,
        }}
      />
      {checked && <Check size={14} strokeWidth={3.4} aria-hidden style={{ position: "absolute", left: 3, top: 3, color: "#FFFBF1", pointerEvents: "none" }} />}
    </span>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0" }}>
      <span style={{ flex: 1, height: 0.5, background: "var(--hairline)" }} />
      <span style={{ fontSize: 13, color: "var(--ink-mute)" }}>{label}</span>
      <span style={{ flex: 1, height: 0.5, background: "var(--hairline)" }} />
    </div>
  );
}

function ProviderButton({ provider, label, onClick, busy, small }: { provider: "apple" | "google"; label: string; onClick: () => void; busy?: boolean; small?: boolean }) {
  const apple = provider === "apple";
  return (
    <button type="button" onClick={onClick} disabled={busy} style={{
      flex: small ? 1 : undefined, width: small ? undefined : "100%", height: 48, borderRadius: 24, cursor: busy ? "default" : "pointer", fontFamily: "inherit",
      display: "flex", alignItems: "center", justifyContent: "center", gap: 9, fontSize: 15.5, fontWeight: 700, opacity: busy ? 0.6 : 1,
      background: apple ? "#FFFFFF" : "var(--surface)", color: "#111111", border: `0.5px solid ${apple ? "rgba(0,0,0,0.18)" : "var(--hairline)"}`,
      ...(apple ? {} : { color: "var(--ink)" }),
    }}>
      {apple ? (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79a4.46 4.46 0 0 0-3.77 2.29c-1.61 2.79-.41 6.92 1.16 9.18.77 1.1 1.68 2.35 2.88 2.3 1.16-.05 1.6-.75 3-.75 1.4 0 1.79.75 3.01.72 1.25-.02 2.04-1.12 2.8-2.23a9.9 9.9 0 0 0 1.27-2.6c-.03-.01-2.44-.94-2.46-3.7zM14.07 5.85c.64-.78 1.07-1.85.95-2.93-.92.04-2.04.61-2.7 1.38-.59.68-1.11 1.78-.97 2.83 1.03.08 2.08-.52 2.72-1.28z" /></svg>
      ) : (
        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden>
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.42 3.45 1.18 4.94l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
        </svg>
      )}
      {busy ? "Opening…" : label}
    </button>
  );
}

/**
 * One last thing (v2.1.1): first and last name (optional, filled in when Apple
 * or Google share them) and the username with its live check. Enter
 * ParkQuest stays faded until the name is available, and pressing it before
 * then points at the username. Finishes a sign-up that's
 * waiting for its username (email after Verify, or Apple / Google from
 * /onboarding/username), or sets one on a signed-in account that has none.
 */
export function OneLastThing({ onDone }: { onDone?: () => void }) {
  const router = useRouter();
  const { user, isLoaded: userLoaded } = useUser();
  const { signUp, setActive, isLoaded: suLoaded } = useSignUp();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const check = useUsernameCheck(username, { first: firstName, last: lastName });

  useEffect(() => { trackSignup({ step: "username" }); }, []);

  // Names from Apple or Google (or the account), once.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!userLoaded || !suLoaded || prefilled.current) return;
    prefilled.current = true;
    setFirstName(signUp?.firstName ?? user?.firstName ?? "");
    setLastName(signUp?.lastName ?? user?.lastName ?? "");
  }, [userLoaded, suLoaded, signUp, user]);

  // GET /api/profile also creates the user_profiles row on its first call.
  const ensureProfileCreated = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      if ((await fetch("/api/profile")).ok) return;
      if (attempt === 0) await new Promise(r => setTimeout(r, 600));
    }
    throw new Error("Couldn't finish setting up your profile. Try again.");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (check.state !== "available") { setTried(true); usernameRef.current?.focus(); return; }
    setBusy(true); setError(null);
    const names = {
      ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
      ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
    };
    try {
      if (signUp?.status === "missing_requirements") {
        const res = await signUp.update({ username: check.name, ...names });
        if (res.status !== "complete" || !res.createdSessionId) { setError("Your account couldn't be finished. Try again."); return; }
        await setActive!({ session: res.createdSessionId });
      } else if (user) {
        await user.update({ username: check.name, ...names });
      } else {
        router.replace("/");
        return;
      }
      await ensureProfileCreated();
      try { sessionStorage.setItem(ONBOARDING_KEY, "1"); localStorage.setItem("pq_returning", "1"); } catch { /* blocked */ }
      onDone?.();
      router.push("/onboarding");
    } catch (err) {
      const { code } = clerkMsg(err);
      if (code) trackSignup({ problem: code });
      // Taken since the check: show Taken with fresh suggestions.
      if (isUsernameTaken(err)) check.retry();
      else setError(err instanceof Error && !(err as { errors?: unknown }).errors ? err.message : clerkMsg(err).text);
    } finally {
      setBusy(false);
    }
  };

  const ready = check.state === "available" && !busy;
  return (
    <form onSubmit={submit}>
      <Title title="One last thing." sub="Choose a username for your explorer profile." />
      <div style={{ display: "flex", gap: 8 }}>
        <Input label="First name" value={firstName} onChange={setFirstName} autoComplete="given-name" optional />
        <Input label="Last name" value={lastName} onChange={setLastName} autoComplete="family-name" optional />
      </div>
      <UsernameField value={username} onChange={setUsername} check={check} autoFocus missing={tried} inputRef={usernameRef} />
      <button type="submit" disabled={busy} aria-disabled={!ready} style={{ ...primaryBtn, marginTop: 4, opacity: ready ? 1 : 0.5, cursor: busy ? "default" : "pointer" }}>
        {busy ? "Finishing…" : "Enter ParkQuest →"}
      </button>
      {error && <div role="alert" style={{ fontSize: 13.5, color: "#E5484D", margin: "10px 0 0" }}>{error}</div>}
    </form>
  );
}

const CODE_CSS = `
.pq-code-input::selection { background: transparent; }
.pq-code-input:-webkit-autofill, .pq-code-input:autofill {
  -webkit-box-shadow: 0 0 0 100px transparent inset !important;
  -webkit-text-fill-color: transparent !important;
  transition: background-color 600000s 0s;
}
@keyframes pq-code-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-8px); }
  40% { transform: translateX(7px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(2px); }
}
@media (prefers-reduced-motion: reduce) { .pq-code-row { animation: none !important; } }
`;

/**
 * Six boxes drawn over one real, invisible field, so Safari and Chrome can
 * fill the code from Mail or Messages (`one-time-code` on a single input).
 * Never a password field, and never inside a password form. Pasted text
 * keeps only its digits. Calls `onComplete` on the sixth digit.
 */
function CodeBoxes({ value, onChange, onComplete, disabled, invalid, shake }: {
  value: string; onChange: (v: string) => void; onComplete: (v: string) => void;
  disabled?: boolean; invalid?: boolean; shake: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const set = (raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, 6);
    onChange(v);
    if (v.length === 6) onComplete(v);
  };
  // A wrong code clears the boxes: focus goes back to the first.
  useEffect(() => { if (shake) ref.current?.focus(); }, [shake]);
  // The caret always sits after the last digit.
  const toEnd = () => { const el = ref.current; if (el) el.setSelectionRange(el.value.length, el.value.length); };
  return (
    <div style={{ position: "relative" }}>
      <style>{CODE_CSS}</style>
      <div
        key={shake}
        className="pq-code-row"
        aria-hidden
        style={{ display: "flex", gap: 8, justifyContent: "space-between", animation: shake ? "pq-code-shake 0.42s ease" : undefined }}
      >
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && !disabled && i === Math.min(value.length, 5);
          return (
            <span key={i} style={{
              flex: 1, minWidth: 0, height: 56, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 24, fontWeight: 800, color: "var(--ink)", background: "var(--surface)",
              border: invalid ? "1.5px solid #E5484D" : active ? "1.5px solid var(--primary)" : "1px solid var(--hairline)",
              opacity: disabled ? 0.6 : 1,
            }}>
              {value[i] ?? ""}
            </span>
          );
        })}
      </div>
      <input
        ref={ref}
        className="pq-code-input"
        type="text"
        name="code"
        value={value}
        onChange={e => set(e.target.value)}
        onPaste={e => { e.preventDefault(); set(e.clipboardData.getData("text")); }}
        onFocus={() => { setFocused(true); toEnd(); }}
        onBlur={() => setFocused(false)}
        onSelect={toEnd}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={6}
        autoFocus
        disabled={disabled}
        aria-label="Verification code, 6 digits"
        aria-invalid={invalid || undefined}
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%", boxSizing: "border-box",
          margin: 0, padding: 0, border: 0, outline: "none", background: "transparent",
          color: "transparent", caretColor: "transparent", fontSize: 16, letterSpacing: "-0.5em",
          cursor: "text",
        }}
      />
    </div>
  );
}

/** "Didn't get it? Resend in 0:42", then Resend code; and Use a different email. */
function ResendLine({ onResend, ready, onDifferentEmail }: { onResend: () => Promise<void> | void; ready?: boolean; onDifferentEmail: () => void }) {
  const [left, setLeft] = useState(60);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const canResend = left <= 0 || ready;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", fontSize: 14, color: "var(--ink-soft)", margin: "14px 0 0" }}>
      <span>
        Didn&apos;t get it?{" "}
        {canResend
          ? <button type="button" onClick={async () => { setLeft(60); await onResend(); }} style={inlineLink}>Resend code</button>
          : <span style={{ fontVariantNumeric: "tabular-nums" }}>Resend in 0:{String(left).padStart(2, "0")}</span>}
      </span>
      <button type="button" onClick={onDifferentEmail} style={inlineLink}>Use a different email</button>
    </div>
  );
}

const fieldError: React.CSSProperties = { fontSize: 13, lineHeight: 1.4, fontWeight: 600, color: "#E5484D" };
const primaryBtn: React.CSSProperties = {
  width: "100%", height: 48, borderRadius: 24, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 15.5, fontWeight: 800,
  background: "var(--primary)", color: "#FFFBF1",
};
const ghostBtn: React.CSSProperties = {
  width: "100%", height: 46, borderRadius: 23, cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: 700,
  background: "transparent", border: "0.5px solid var(--hairline)", color: "var(--ink)",
};
const inlineLink: React.CSSProperties = { background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit", fontWeight: 700, color: "var(--primary)" };
const linkStyle: React.CSSProperties = { color: "var(--ink-soft)", fontWeight: 600 };
