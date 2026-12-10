"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp } from "@clerk/nextjs";
import { Check, ChevronLeft, Eye, EyeOff } from "lucide-react";
import { ForgotPasswordForm } from "@/components/AuthHeroLayout";

// Sign-in and create account on the web (v3 redesign, session 40), the same
// steps as the app (design doc: Sign-in, all platforms):
// - Welcome: Continue with Apple (white) / Google, or, Sign in with email,
//   "New to ParkQuest? Create an account", Terms.
// - Returning (an account was used in this browser): the last account's
//   card, one-tap Continue, Use another account.
// - Email sign-in: email or username, password with Show, Forgot password?
// - Create account: Apple / Google side by side, or with email: first and
//   last name, username with a live "Available" check, email, password with
//   a strength meter, and the Terms checkbox with "I'm at least 13".
// - Verify: six code boxes and Resend, then onboarding.
// Clerk underneath, as before. Used on the landing page and in the header's
// sign-in / create-account dialogs.

export type AuthStep = "welcome" | "returning" | "email" | "trust" | "forgot" | "create" | "verify";

interface LastAccount { name?: string | null; imageUrl?: string | null; method?: "apple" | "google" | "email"; identifier?: string | null }

/** Kept in this browser after a sign-in, for the Returning step (DesktopShell writes it). */
export const LAST_ACCOUNT_KEY = "pq_last_account";
export const LAST_METHOD_KEY = "pq_last_method";
/** Set when a new account finishes signing up: /onboarding shows once for it. */
export const ONBOARDING_KEY = "pq_onboarding_pending";

function readLastAccount(): LastAccount | null {
  try { return JSON.parse(localStorage.getItem(LAST_ACCOUNT_KEY) ?? "null"); } catch { return null; }
}

const clerkMsg = (e: unknown, fallback = "Something went wrong. Try again.") => {
  const err = (e as { errors?: { code?: string; longMessage?: string; message?: string }[] })?.errors?.[0];
  return { code: err?.code, text: err?.longMessage ?? err?.message ?? fallback };
};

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
  // Create account
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [userCheck, setUserCheck] = useState<{ u: string; available: boolean; reason?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [newPw, setNewPw] = useState("");
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    const l = readLastAccount();
    setLast(l);
    if (!initial && l) setStep("returning");
    if (l?.identifier) setIdentifier(l.identifier);
  }, [initial]);

  // The live "Available" check.
  useEffect(() => {
    const u = username.trim().toLowerCase();
    if (u.length < 3) { setUserCheck(null); return; }
    const t = setTimeout(() => {
      fetch(`/api/username-available?u=${encodeURIComponent(u)}`)
        .then(r => r.json())
        .then((d: { available?: boolean; reason?: string }) => setUserCheck({ u, available: !!d.available, reason: d.reason }))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [username]);

  const go = (s: AuthStep) => { setError(null); setStep(s); };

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
    try {
      localStorage.setItem(LAST_METHOD_KEY, provider);
      if (redirectTo) sessionStorage.setItem("pq_auth_redirect", safeRedirect(redirectTo));
      const strategy = provider === "apple" ? "oauth_apple" : "oauth_google";
      // Either way Clerk signs in an existing account or makes a new one; sso-callback sends new ones to the username step.
      if (mode === "signin") await signIn!.authenticateWithRedirect({ strategy, redirectUrl: "/sso-callback", redirectUrlComplete: safeRedirect(redirectTo) });
      else await signUp!.authenticateWithRedirect({ strategy, redirectUrl: "/sso-callback", redirectUrlComplete: "/onboarding/username" });
    } catch (e) {
      setError(clerkMsg(e).text);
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
      setError(clerkMsg(err, "That code didn't work.").text);
    } finally {
      setBusy(null);
    }
  };

  const pwScore = strength(newPw);
  const userOk = !!userCheck && userCheck.u === username.trim().toLowerCase() && userCheck.available;
  const canCreate = userOk && /\S+@\S+\.\S+/.test(email) && newPw.length >= 8 && agreed;

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suLoaded || !canCreate) return;
    setBusy("create"); setError(null);
    try {
      await signUp!.create({
        emailAddress: email.trim(), password: newPw, username: username.trim().toLowerCase(),
        ...(firstName.trim() ? { firstName: firstName.trim() } : {}), ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
      });
      await signUp!.prepareEmailAddressVerification({ strategy: "email_code" });
      setCode(""); go("verify");
    } catch (err) {
      const m = clerkMsg(err);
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
      else setError("Verification isn't finished yet. Try again.");
    } catch (err) {
      setError(clerkMsg(err, "That code didn't work.").text);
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
      setError(null);
    } catch (err) { setError(clerkMsg(err).text); }
  };

  const terms = (
    <p style={{ fontSize: 12.5, lineHeight: "18px", color: "var(--ink-mute)", textAlign: "center", margin: "16px 0 0" }}>
      By continuing you agree to the <Link href="/terms" style={linkStyle}>Terms</Link> and <Link href="/privacy" style={linkStyle}>Privacy Policy</Link>.
    </p>
  );
  const errorLine = error && <div role="alert" style={{ fontSize: 13.5, color: "#E5484D", margin: "10px 0 0" }}>{error}</div>;
  const back = (to: AuthStep) => (
    <button type="button" onClick={() => go(to)} aria-label="Back" style={{ display: "inline-flex", alignItems: "center", gap: 2, marginBottom: 14, padding: "6px 10px 6px 4px", borderRadius: 16, border: "0.5px solid var(--hairline)", background: "var(--surface)", cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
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
        <button type="button" onClick={() => go("welcome")} style={{ ...ghostBtn, marginTop: 10 }}>Use another account</button>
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
            <CodeBoxes value={code} onChange={v => { setCode(v); if (v.length === 6) verifyTrust(v); }} disabled={busy === "code"} />
            <ResendLine onResend={resend} />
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

  if (step === "forgot") {
    return <ForgotPasswordForm initialEmail={identifier.includes("@") ? identifier : ""} onBack={() => go("email")} redirectTo={redirectTo ?? ""} />;
  }

  if (step === "create" || step === "verify") {
    return (
      <div>
        {back(step === "verify" ? "create" : "welcome")}
        {step === "verify" ? (
          <>
            <Title title="Check your email" sub={`Enter the 6-digit code we sent to ${email}.`} />
            <CodeBoxes value={code} onChange={v => { setCode(v); if (v.length === 6) verifySignUp(v); }} disabled={busy === "code"} />
            <ResendLine onResend={resend} spam />
          </>
        ) : (
          <form onSubmit={createAccount}>
            <Title title="Create your account" sub="Free, no ads, and your data stays yours." />
            <div style={{ display: "flex", gap: 8 }}>
              <ProviderButton provider="apple" small busy={busy === "apple"} onClick={() => oauth("apple", "signup")} label="Apple" />
              <ProviderButton provider="google" small busy={busy === "google"} onClick={() => oauth("google", "signup")} label="Google" />
            </div>
            <Divider label="or with email" />
            <div style={{ display: "flex", gap: 8 }}>
              <Input label="First name" value={firstName} onChange={setFirstName} autoComplete="given-name" optional />
              <Input label="Last name" value={lastName} onChange={setLastName} autoComplete="family-name" optional />
            </div>
            <Input label="Username" value={username} onChange={v => setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30))} autoComplete="username"
              hint={username.trim().length < 3 ? "3 or more letters, numbers or underscores" : !userCheck || userCheck.u !== username ? "Checking…" : userCheck.available ? "Available" : userCheck.reason ?? "Taken"}
              hintTone={userOk ? "good" : userCheck && userCheck.u === username && !userCheck.available ? "bad" : undefined} />
            <Input label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
            <Input label="Password" type="password" value={newPw} onChange={setNewPw} autoComplete="new-password" hint={newPw ? ["Too short (8+ characters)", "Fair", "Good", "Strong", "Very strong"][pwScore] : "8 or more characters"} />
            {newPw && (
              <div style={{ display: "flex", gap: 4, margin: "-6px 0 14px" }}>
                {[1, 2, 3, 4].map(i => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: pwScore >= i ? ["#E5484D", "#E5A03F", "var(--visited)", "var(--visited)"][pwScore - 1] : "var(--hairline)" }} />)}
              </div>
            )}
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13.5, lineHeight: "19px", color: "var(--ink-soft)", cursor: "pointer", margin: "4px 0 16px" }}>
              <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} style={{ marginTop: 2, accentColor: "var(--primary)", width: 16, height: 16, flexShrink: 0 }} />
              <span>I agree to the <Link href="/terms" style={linkStyle}>Terms</Link> and <Link href="/privacy" style={linkStyle}>Privacy Policy</Link>, and I&apos;m at least 13.</span>
            </label>
            {/* Clerk's bot check mounts here. */}
            <div id="clerk-captcha" />
            <button type="submit" disabled={!canCreate || busy === "create"} style={{ ...primaryBtn, opacity: canCreate ? 1 : 0.5 }}>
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

function Input({ label, value, onChange, type = "text", autoComplete, autoFocus, optional, hint, hintTone }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string; autoFocus?: boolean;
  optional?: boolean; hint?: string; hintTone?: "good" | "bad";
}) {
  const id = useId();
  return (
    <div style={{ flex: 1, minWidth: 0, marginBottom: 14 }}>
      <label htmlFor={id} style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: "var(--ink)", marginBottom: 6 }}>
        {label}{optional && <span style={{ fontWeight: 600, color: "var(--ink-mute)" }}> Optional</span>}
      </label>
      <input id={id} type={type} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus}
        style={{ width: "100%", boxSizing: "border-box", height: 46, borderRadius: 12, padding: "0 13px", fontSize: 15.5, fontFamily: "inherit", color: "var(--ink)", background: "var(--surface)", border: "0.5px solid var(--hairline)", outline: "none" }} />
      {hint && (
        <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12.5, marginTop: 5, fontWeight: hintTone ? 700 : 500, color: hintTone === "good" ? "var(--visited)" : hintTone === "bad" ? "#E5484D" : "var(--ink-mute)" }}>
          {hintTone === "good" && <Check size={13} strokeWidth={3} />}{hint}
        </div>
      )}
    </div>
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

/** Six boxes; typing, pasting and backspace move between them. */
function CodeBoxes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, ch: string) => {
    const digits = ch.replace(/\D/g, "");
    if (digits.length > 1) { const v = digits.slice(0, 6); onChange(v); refs.current[Math.min(v.length, 5)]?.focus(); return; }
    const arr = value.padEnd(6, " ").split("");
    arr[i] = digits || " ";
    const v = arr.join("").replace(/\s+$/, "").replace(/\s/g, "");
    onChange(v);
    if (digits && i < 5) refs.current[i + 1]?.focus();
  };
  return (
    <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={el => { refs.current[i] = el; }}
          value={value[i] ?? ""}
          onChange={e => set(i, e.target.value)}
          onKeyDown={e => { if (e.key === "Backspace" && !value[i] && i > 0) refs.current[i - 1]?.focus(); }}
          onPaste={e => { e.preventDefault(); set(i, e.clipboardData.getData("text")); }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={i === 0}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          maxLength={6}
          style={{ width: 0, flex: 1, height: 56, borderRadius: 12, textAlign: "center", fontSize: 24, fontWeight: 800, fontFamily: "inherit", color: "var(--ink)", background: "var(--surface)", border: "1px solid var(--hairline)", outline: "none" }}
        />
      ))}
    </div>
  );
}

function ResendLine({ onResend, spam }: { onResend: () => void; spam?: boolean }) {
  const [sent, setSent] = useState(false);
  return (
    <p style={{ fontSize: 14, color: "var(--ink-soft)", margin: "14px 0 0" }}>
      Didn&apos;t get it?{" "}
      <button type="button" disabled={sent} onClick={() => { onResend(); setSent(true); setTimeout(() => setSent(false), 30000); }} style={inlineLink}>
        {sent ? "Sent again" : "Resend code"}
      </button>
      {spam && " · check your spam folder"}
    </p>
  );
}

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
