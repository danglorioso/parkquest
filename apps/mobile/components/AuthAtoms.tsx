import {
  ActivityIndicator, Linking, Pressable, StyleSheet, TextInput, TouchableOpacity, View,
  type TextInputProps,
} from 'react-native';
import { Text } from '@/components/Text';
import { useEffect, useRef, useState } from 'react';
import { GlassButton } from '@/components/GlassButton';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C, useColors } from '@/lib/palette';
import {
  isReservedUsername, sanitizeUsername, USERNAME_MIN, type UsernameCheck,
} from '@parkquest/types';

const WEB = process.env.EXPO_PUBLIC_API_URL ?? 'https://www.parkquest.me';
const GOOD = C.visited;
const BAD = '#C04040';

// Shared form atoms for the auth flow (sign-in landing, login, sign-up).
// One source of truth so fields, buttons, and error boxes look identical
// on every auth screen.

// Clerk errors carry an array of { message, longMessage } — surface the most
// descriptive one, with a generic fallback.
/** Clerk's code for an error, such as form_code_incorrect. */
export const clerkCode = (e: unknown) => (e as { errors?: { code?: string }[] })?.errors?.[0]?.code;

export function clerkMsg(e: unknown): string {
  const ce = e as { errors?: { message?: string; longMessage?: string }[] };
  return ce?.errors?.[0]?.longMessage ?? ce?.errors?.[0]?.message ?? 'Something went wrong.';
}

export function ErrorBox({ msg }: { msg: string }) {
  return (
    <View style={st.errorBox}>
      <Text style={st.errorBoxText}>{msg}</Text>
    </View>
  );
}

// Required acceptance gate shown right before an account is created — Apple
// Guideline 1.2 requires terms be presented and agreed to before registration,
// not just linked to in passing.
export function TermsCheckbox({ checked, onToggle, error }: {
  checked: boolean; onToggle: () => void;
  /** Tapped the button without checking the box. */
  error?: string | null;
}) {
  const T = useColors();
  return (
    <View style={{ gap: 6, marginBottom: 16 }}>
      <TouchableOpacity
        accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityHint={error ?? undefined}
        onPress={onToggle} style={st.termsRow} activeOpacity={0.7}
      >
        <View style={[st.checkbox, error ? { borderColor: BAD, borderWidth: 2 } : null, checked && { backgroundColor: T.primary, borderColor: T.primary }]}>
          {checked && <Ionicons name="checkmark" size={13} color={C.onPrimary} />}
        </View>
        <Text style={st.termsText}>
          I agree to the{' '}
          <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => Linking.openURL(`${WEB}/terms`)}>Terms</Text>
          {' '}and{' '}
          <Text style={{ color: T.primary, fontWeight: '700' }} onPress={() => Linking.openURL(`${WEB}/privacy`)}>Privacy Policy</Text>
          , and I&apos;m at least 13.
        </Text>
      </TouchableOpacity>
      {error ? <Text style={st.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function GoogleG({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <Path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </Svg>
  );
}

export function AppleIcon({ size = 16, color }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color ?? C.ink}>
      <Path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </Svg>
  );
}

// ── v2.1 redesign auth atoms ────────────────────────────────────────────────────

/** A field with its label above (sentence case), and an optional Show toggle. */
export function AuthField({
  label, value, onChange, secure = false, keyboard, autoFocus = false,
  autoCapitalize = 'none', textContentType, placeholder, prefix, trailing, onSubmit, onBlur, tone, error, inputRef: outerRef,
}: {
  label: string; value: string; onChange: (v: string) => void;
  secure?: boolean; keyboard?: TextInputProps['keyboardType']; autoFocus?: boolean;
  autoCapitalize?: TextInputProps['autoCapitalize']; textContentType?: TextInputProps['textContentType'];
  placeholder?: string; prefix?: string; trailing?: React.ReactNode; onSubmit?: () => void;
  /** Green or red border (the username check). */
  tone?: 'good' | 'bad';
  onBlur?: () => void;
  /** What's wrong with it: a red border, and the message underneath. */
  error?: string | null;
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const T = useColors();
  const ownRef = useRef<TextInput>(null);
  const inputRef = outerRef ?? ownRef;
  const [shown, setShown] = useState(false);
  const border = error ? 'bad' : tone;
  return (
    <View style={{ gap: 6 }}>
      {/* VoiceOver: the label goes on the field itself, and the box isn't an
          element of its own, so the field and Show are reached one by one. */}
      <Text style={st.authLabel} accessible={false}>{label}</Text>
      <Pressable
        style={[st.authBox, border && { borderWidth: 1, borderColor: border === 'good' ? GOOD : BAD }]}
        onPress={() => inputRef.current?.focus()}
        accessible={false}
      >
        {prefix ? <Text style={st.authPrefix} accessible={false}>{prefix}</Text> : null}
        <TextInput
          ref={inputRef}
          style={st.authInput}
          value={value}
          onChangeText={onChange}
          secureTextEntry={secure && !shown}
          keyboardType={keyboard ?? 'default'}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoFocus={autoFocus}
          textContentType={textContentType}
          placeholder={placeholder}
          placeholderTextColor={C.inkMute}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          onBlur={onBlur}
          returnKeyType={onSubmit ? 'go' : 'next'}
          onSubmitEditing={onSubmit}
        />
        {trailing}
        {secure && (
          <TouchableOpacity onPress={() => setShown(v => !v)} hitSlop={8} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
            <Text style={[st.authShow, { color: T.primary }]}>{shown ? 'Hide' : 'Show'}</Text>
          </TouchableOpacity>
        )}
      </Pressable>
      {error ? <Text style={st.fieldError}>{error}</Text> : null}
    </View>
  );
}

/** The full-width pill button. `notReady` is gray like `disabled`, but still
 *  takes the tap, so the form can point out what's missing. */
export function AuthButton({ label, onPress, loading = false, disabled = false, notReady = false, icon }: {
  label: string; onPress: () => void; loading?: boolean; disabled?: boolean; notReady?: boolean; icon?: React.ReactNode;
}) {
  const T = useColors();
  const gray = disabled || notReady;
  return (
    <TouchableOpacity
      onPress={onPress} disabled={loading || disabled}
      style={[st.pill, { backgroundColor: gray ? C.surfaceAlt : T.primary }]}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label.replace(/\s*[→›]\s*$/, '')}
      accessibilityState={{ disabled: loading || disabled, busy: loading }}
    >
      {loading ? <ActivityIndicator color={C.onPrimary} size="small" /> : (
        <>
          {icon}
          <Text style={[st.pillText, { color: gray ? C.inkMute : '#FFFBF1' }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

/** Continue with Apple (white) or Google. `compact` for the side-by-side pair. */
export function OAuthButton({ provider, onPress, busy = false, disabled = false, compact = false }: {
  provider: 'apple' | 'google'; onPress: () => void; busy?: boolean; disabled?: boolean; compact?: boolean;
}) {
  const apple = provider === 'apple';
  const name = apple ? 'Apple' : 'Google';
  return (
    <TouchableOpacity accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={[st.pill, apple ? st.appleBtn : st.googleBtn, compact && { flex: 1 }, disabled && !busy && { opacity: 0.6 }]}
      activeOpacity={0.85}
      accessibilityLabel={`Continue with ${name}`}
    >
      {busy ? <ActivityIndicator size="small" color="#12110E" /> : (
        <>
          {/* The Apple button is white in both modes, so its logo is always dark. */}
          {apple ? <AppleIcon size={18} color="#12110E" /> : <GoogleG size={17} />}
          <Text style={[st.pillText, { color: apple ? '#12110E' : C.ink }]}>{compact ? name : `Continue with ${name}`}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function OrDivider({ label = 'or' }: { label?: string }) {
  return (
    <View style={st.orRow}>
      <View style={st.orLine} />
      <Text style={st.orText}>{label}</Text>
      <View style={st.orLine} />
    </View>
  );
}

/** The glass back button on the form steps. */
export function GlassBack({ onPress }: { onPress: () => void }) {
  return (
    <GlassButton onPress={onPress} style={st.glassBack} hitSlop={6} accessibilityLabel="Back">
      <Ionicons name="chevron-back" size={22} color={C.ink} />
    </GlassButton>
  );
}

export function AuthHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.authTitle} accessibilityRole="header">{title}</Text>
      {sub ? <Text style={st.authSub}>{sub}</Text> : null}
    </View>
  );
}

/** Six code boxes over one hidden field (so iOS can fill the code from Mail). */
export function CodeBoxes({ value, onChange, length = 6, onComplete }: {
  value: string; onChange: (v: string) => void; length?: number; onComplete?: (v: string) => void;
}) {
  const T = useColors();
  const ref = useRef<TextInput>(null);
  const digits = value.replace(/\D/g, '').slice(0, length);
  return (
    <Pressable accessibilityRole="button"
      onPress={() => ref.current?.focus()}
      style={st.codeRow}
      accessibilityLabel="Verification code"
      accessibilityValue={{ text: digits ? digits.split('').join(' ') : 'Empty' }}
    >
      {Array.from({ length }, (_, i) => {
        const active = i === Math.min(digits.length, length - 1);
        return (
          <View key={i} style={[st.codeBox, active && { borderColor: T.primary, borderWidth: 1.5 }]}>
            <Text style={st.codeDigit}>{digits[i] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={digits}
        onChangeText={v => {
          const d = v.replace(/\D/g, '').slice(0, length);
          onChange(d);
          if (d.length === length) onComplete?.(d);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        style={st.codeHidden}
      />
    </Pressable>
  );
}

/** Password strength: four bars and a word. */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.max(1, score);
}
export function PasswordMeter({ password }: { password: string }) {
  if (!password) return null;
  const score = passwordScore(password);
  const label = ['', 'Weak', 'Fair', 'Good', 'Strong'][score];
  const color = ['', '#C04040', '#E0A23A', '#6FA56F', '#2F7A4A'][score];
  return (
    <View style={st.meterRow} accessible accessibilityLabel={`Password strength, ${label}`}>
      {[1, 2, 3, 4].map(i => (
        <View key={i} style={[st.meterBar, { backgroundColor: i <= score ? color : C.hairline }]} />
      ))}
      <Text style={[st.meterText, { color }]}>{label}</Text>
    </View>
  );
}

export type UsernameState = 'idle' | 'checking' | 'available' | 'taken' | 'reserved' | 'invalid' | 'error';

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

/**
 * The live username check (GET /api/username/check), 400ms after the last
 * keystroke. Under 3 characters nothing is sent, and only the latest answer
 * counts. `current` is the account's own username, which always counts as
 * available. `first`/`last` shape the suggestions. Pass `getToken` when signed
 * in (Settings): the server then never calls your own name taken.
 */
export function useUsernameCheck(username: string, opts: {
  first?: string; last?: string; current?: string | null; getToken?: () => Promise<string | null>;
} = {}): UsernameCheckState {
  const [result, setResult] = useState<{ state: UsernameState; name: string; suggestions: string[] }>(
    { state: 'idle', name: '', suggestions: [] },
  );
  const [attempt, setAttempt] = useState(0);
  // Read when the request goes out: names typed meanwhile shouldn't re-run
  // the check, and getToken must never be a dependency (CLAUDE.md).
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const latest = useRef(0);

  useEffect(() => {
    const u = sanitizeUsername(username);
    const id = ++latest.current;
    const done = (state: UsernameState, suggestions: string[] = []) => setResult({ state, name: u, suggestions });
    if (u.length < USERNAME_MIN) { done('idle'); return; }
    const current = optsRef.current.current?.toLowerCase();
    if (current && u === current) { done('available'); return; }
    if (isReservedUsername(u)) { done('reserved'); return; }
    done('checking');
    const t = setTimeout(async () => {
      try {
        const { first, last, getToken } = optsRef.current;
        const qs = new URLSearchParams({ u });
        if (first?.trim()) qs.set('first', first.trim());
        if (last?.trim()) qs.set('last', last.trim());
        const tok = getToken ? await getToken().catch(() => null) : null;
        const res = await fetch(`${WEB}/api/username/check?${qs}`, tok ? { headers: { Authorization: `Bearer ${tok}` } } : undefined);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as UsernameCheck;
        if (id !== latest.current) return;
        if (body.available) done('available');
        else done(body.reason === 'reserved' ? 'reserved' : body.reason === 'invalid' ? 'invalid' : 'taken', body.suggestions ?? []);
      } catch {
        if (id === latest.current) done('error');
      }
    }, 400);
    return () => clearTimeout(t);
  }, [username, attempt]);

  return {
    ...result,
    retry: () => setAttempt(n => n + 1),
    markTaken: (suggestions = []) => setResult(r => ({ state: 'taken', name: r.name, suggestions })),
  };
}

export function usernameTone(state: UsernameState): 'good' | 'bad' | undefined {
  if (state === 'available') return 'good';
  if (state === 'taken' || state === 'reserved') return 'bad';
  return undefined;
}

/** Spinner, green check or red ✕ at the end of the username field. */
export function UsernameTrailing({ state }: { state: UsernameState }) {
  if (state === 'checking') return <ActivityIndicator size="small" color={C.inkMute} />;
  if (state === 'available') return <Ionicons name="checkmark" size={19} color={GOOD} accessible accessibilityLabel="Available" />;
  if (state === 'taken' || state === 'reserved') return <Ionicons name="close" size={19} color={BAD} accessible accessibilityLabel="Not available" />;
  return null;
}

export const USERNAME_RULE = 'Lowercase letters, numbers and underscores. At least 3 characters.';

/** The line under the username field: the rule, or what the check found. */
export function UsernameMessage({ check, onPick }: { check: UsernameCheckState; onPick: (name: string) => void }) {
  const T = useColors();
  const { state, name, suggestions, retry } = check;
  if (state === 'available') return <Text style={[st.unameMsg, { color: GOOD }]}>@{name} is available</Text>;
  if (state === 'reserved') return <Text style={[st.unameMsg, { color: BAD }]}>That username isn’t allowed. Try a different one.</Text>;
  if (state === 'taken') {
    return (
      <View style={{ gap: 8 }}>
        <Text style={[st.unameMsg, { color: BAD }]}>@{name} is taken.</Text>
        {suggestions.length > 0 && (
          <View style={st.suggestRow}>
            {suggestions.map(s => (
              <TouchableOpacity accessibilityRole="button" key={s} onPress={() => onPick(s)} style={st.suggestion} activeOpacity={0.7} accessibilityLabel={`Use @${s}`}>
                <Text style={[st.suggestionText, { color: T.primary }]}>@{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  }
  if (state === 'error') {
    return (
      <View style={st.unameRow}>
        <Text style={st.unameMsg}>Couldn&apos;t check right now</Text>
        <TouchableOpacity accessibilityRole="button" onPress={retry} hitSlop={10} accessibilityLabel="Retry the username check">
          <Text style={[st.unameMsg, { color: T.primary, fontWeight: '700' }]}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return <Text style={[st.unameMsg, state === 'invalid' && { color: BAD }]}>{USERNAME_RULE}</Text>;
}

/** The username field for the auth flow: muted "@", the live check, suggestions. */
export function UsernameField({ value, onChange, check, autoFocus = false, onSubmit, missing = false, inputRef }: {
  value: string; onChange: (v: string) => void; check: UsernameCheckState; autoFocus?: boolean; onSubmit?: () => void;
  /** Tapped the button with no username yet: the rule turns red. */
  missing?: boolean;
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const flagged = missing && check.state === 'idle';
  return (
    <View style={{ gap: 8 }}>
      <AuthField
        label="Username" prefix="@" value={value}
        // A pasted "@Dan.Hikes" becomes "danhikes".
        onChange={v => onChange(sanitizeUsername(v))}
        tone={flagged ? 'bad' : usernameTone(check.state)} inputRef={inputRef}
        trailing={<UsernameTrailing state={check.state} />}
        textContentType="username" autoFocus={autoFocus} onSubmit={onSubmit}
      />
      {flagged
        ? <Text style={st.fieldError}>{USERNAME_RULE}</Text>
        : <UsernameMessage check={check} onPick={onChange} />}
    </View>
  );
}

const st = StyleSheet.create({
  unameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unameMsg: { fontSize: 13, lineHeight: 18, color: C.inkMute },
  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: {
    minHeight: 32, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center',
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
  },
  suggestionText: { fontSize: 14, fontWeight: '700' },
  authLabel: { fontSize: 13, fontWeight: '600', color: C.inkSoft },
  authBox: {
    height: 52, borderRadius: 14, paddingHorizontal: 14,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  authPrefix: { fontSize: 16, color: C.inkMute },
  authInput: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 0 },
  authShow: { fontSize: 14, fontWeight: '700' },
  pill: {
    minHeight: 52, paddingVertical: 6, borderRadius: 26, flexDirection: 'row', gap: 10,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  pillText: { fontSize: 16, fontWeight: '700' },
  appleBtn: { backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: 'rgba(27,26,22,0.14)' },
  googleBtn: { backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orLine: { flex: 1, height: 0.5, backgroundColor: C.hairline },
  orText: { fontSize: 13, color: C.inkMute },
  glassBack: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  authTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8, color: C.ink },
  authSub: { fontSize: 15, lineHeight: 21, color: C.inkSoft },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeBox: {
    flex: 1, minHeight: 56, paddingVertical: 6, borderRadius: 14,
    backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline,
    alignItems: 'center', justifyContent: 'center',
  },
  codeDigit: { fontSize: 24, fontWeight: '800', color: C.ink },
  codeHidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -2 },
  meterBar: { flex: 1, height: 4, borderRadius: 2 },
  meterText: { fontSize: 12, fontWeight: '700', marginLeft: 6, minWidth: 44, textAlign: 'right' },




  errorBox:     { backgroundColor: 'rgba(192,64,64,0.08)', borderRadius: 10, borderWidth: 0.5, borderColor: 'rgba(192,64,64,0.25)', padding: 12, marginBottom: 12 },
  errorBoxText: { fontSize: 13, color: '#C04040' },

  fieldError: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: BAD },
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkbox: {
    width: 24, height: 24, borderRadius: 7, marginTop: -2,
    borderWidth: 1.5, borderColor: C.inkSoft, backgroundColor: C.surface,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  termsText: { fontSize: 14, color: C.inkSoft, lineHeight: 20, flex: 1 },
});
