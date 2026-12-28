"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import {
  isReservedUsername, sanitizeUsername, USERNAME_MIN, type UsernameCheck,
} from "@parkquest/types";

// The username field and its live check (v2.1.1 §2.1.1.4), the same as the app's
// (apps/mobile/components/AuthAtoms.tsx): One last thing and Edit profile.

export type UsernameState = "idle" | "checking" | "available" | "taken" | "reserved" | "invalid" | "error";

export interface UsernameCheckState {
  state: UsernameState;
  /** The (cleaned) name the state is about. */
  name: string;
  /** Free names to offer when this one is taken, already checked by the server. */
  suggestions: string[];
  retry: () => void;
  /** A save found the name gone after all: show Taken with these. */
  markTaken: (suggestions?: string[]) => void;
}

export const USERNAME_RULE = "Lowercase letters, numbers and underscores. At least 3 characters.";
const GOOD = "var(--visited)";
const BAD = "#E5484D";

/**
 * GET /api/username/check, 400ms after the last keystroke. Under 3 characters
 * nothing is sent, and only the latest answer counts. `current` (your own
 * username) always counts as available; `first`/`last` shape the suggestions.
 * Signed in, the server also never calls your own name taken.
 */
export function useUsernameCheck(username: string, opts: { first?: string; last?: string; current?: string | null } = {}): UsernameCheckState {
  const [result, setResult] = useState<{ state: UsernameState; name: string; suggestions: string[] }>({ state: "idle", name: "", suggestions: [] });
  const [attempt, setAttempt] = useState(0);
  // Read when the request goes out, so typing a name doesn't re-run the check.
  const optsRef = useRef(opts);
  useEffect(() => { optsRef.current = opts; });
  const latest = useRef(0);

  useEffect(() => {
    const u = sanitizeUsername(username);
    const id = ++latest.current;
    const done = (state: UsernameState, suggestions: string[] = []) => setResult({ state, name: u, suggestions });
    if (u.length < USERNAME_MIN) { done("idle"); return; }
    const current = optsRef.current.current?.toLowerCase();
    if (current && u === current) { done("available"); return; }
    if (isReservedUsername(u)) { done("reserved"); return; }
    done("checking");
    const t = setTimeout(async () => {
      try {
        const { first, last } = optsRef.current;
        const qs = new URLSearchParams({ u });
        if (first?.trim()) qs.set("first", first.trim());
        if (last?.trim()) qs.set("last", last.trim());
        const res = await fetch(`/api/username/check?${qs}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as UsernameCheck;
        if (id !== latest.current) return;
        if (body.available) done("available");
        else done(body.reason === "reserved" ? "reserved" : body.reason === "invalid" ? "invalid" : "taken", body.suggestions ?? []);
      } catch {
        if (id === latest.current) done("error");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [username, attempt]);

  return {
    ...result,
    retry: () => setAttempt(n => n + 1),
    markTaken: (suggestions = []) => setResult(r => ({ state: "taken", name: r.name, suggestions })),
  };
}

/** True when a Clerk error says the username is already in use. */
export function isUsernameTaken(e: unknown): boolean {
  const errs = (e as { errors?: { code?: string; meta?: { paramName?: string } }[] })?.errors ?? [];
  return errs.some(x => x.code === "form_identifier_exists" && (!x.meta?.paramName || x.meta.paramName === "username"));
}

/** The line under the field: the rule, or what the check found. */
export function UsernameMessage({ check, onPick, size = 13 }: { check: UsernameCheckState; onPick: (name: string) => void; size?: number }) {
  const { state, name, suggestions, retry } = check;
  const line: React.CSSProperties = { fontSize: size, lineHeight: 1.4, margin: 0, color: "var(--ink-mute)" };
  if (state === "available") return <p style={{ ...line, color: GOOD, fontWeight: 600 }}>@{name} is available</p>;
  if (state === "reserved") return <p style={{ ...line, color: BAD, fontWeight: 600 }}>That username isn’t allowed. Try a different one.</p>;
  if (state === "taken") {
    return (
      <div>
        <p style={{ ...line, color: BAD, fontWeight: 600 }}>@{name} is taken.</p>
        {suggestions.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {suggestions.map(s => (
              <button
                key={s} type="button" onClick={() => onPick(s)} aria-label={`Use @${s}`}
                style={{ height: 30, padding: "0 12px", borderRadius: 15, cursor: "pointer", fontFamily: "inherit", fontSize: size + 0.5, fontWeight: 700, color: "var(--primary)", background: "var(--surface)", border: "0.5px solid var(--hairline)" }}
              >
                @{s}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (state === "error") {
    return (
      <p style={line}>
        Couldn&apos;t check right now{" "}
        <button type="button" onClick={retry} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: "inherit", fontWeight: 700, color: "var(--primary)" }}>Retry</button>
      </p>
    );
  }
  return <p style={{ ...line, ...(state === "invalid" ? { color: BAD } : {}) }}>{USERNAME_RULE}</p>;
}

/**
 * The username field: a muted "@", the check's spinner / ✓ / ✕ and a green or
 * red border, and the message line. `compact` is Edit profile's smaller size.
 * `quiet` hides the check (Edit profile, while it's still your current name).
 */
export function UsernameField({ value, onChange, check, autoFocus, compact, quiet, missing, inputRef }: {
  value: string; onChange: (v: string) => void; check: UsernameCheckState;
  autoFocus?: boolean; compact?: boolean; quiet?: boolean;
  /** Pressed the button with no username yet: the rule turns red. */
  missing?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const state = quiet ? "idle" : check.state;
  const flagged = !!missing && state === "idle";
  const tone = state === "available" ? GOOD : state === "taken" || state === "reserved" || flagged ? BAD : null;
  const font = compact ? 13.5 : 15.5;
  return (
    <div style={{ marginBottom: compact ? 0 : 14 }}>
      <label htmlFor={id} style={compact
        ? { display: "block", fontWeight: 600, fontSize: 12, color: "var(--ink)", marginBottom: 5 }
        : { display: "block", fontSize: 13.5, fontWeight: 700, color: "var(--ink)", marginBottom: 6 }}>
        Username
      </label>
      <div style={{
        display: "flex", alignItems: "center", gap: 2, boxSizing: "border-box",
        height: compact ? 38 : 46, borderRadius: compact ? 8 : 12, padding: compact ? "0 12px" : "0 13px",
        background: "var(--surface)",
        border: tone ? `1px solid ${tone}` : focused ? "1px solid var(--primary)" : "0.5px solid var(--hairline)",
      }}>
        <span aria-hidden style={{ fontSize: font, fontWeight: 600, color: "var(--ink-mute)" }}>@</span>
        <input
          id={id}
          ref={inputRef}
          value={value}
          // A pasted "@Dan.Hikes" becomes "danhikes".
          onChange={e => onChange(sanitizeUsername(e.target.value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="username"
          aria-invalid={state === "taken" || state === "reserved" || flagged || undefined}
          style={{ flex: 1, minWidth: 0, height: "100%", border: 0, outline: "none", background: "transparent", padding: 0, fontSize: font, fontFamily: "inherit", color: "var(--ink)" }}
        />
        {state === "checking" && <Loader2 size={16} className="animate-spin" style={{ color: "var(--ink-mute)", flexShrink: 0 }} aria-label="Checking" />}
        {state === "available" && <Check size={17} strokeWidth={2.6} style={{ color: GOOD, flexShrink: 0 }} aria-label="Available" />}
        {(state === "taken" || state === "reserved") && <X size={17} strokeWidth={2.6} style={{ color: BAD, flexShrink: 0 }} aria-label="Not available" />}
      </div>
      {!quiet && (
        <div style={{ marginTop: 6 }} aria-live="polite">
          {flagged
            ? <p style={{ fontSize: 13, lineHeight: 1.4, margin: 0, color: BAD, fontWeight: 600 }}>{USERNAME_RULE}</p>
            : <UsernameMessage check={check} onPick={onChange} size={compact ? 11.5 : 13} />}
        </div>
      )}
    </div>
  );
}
