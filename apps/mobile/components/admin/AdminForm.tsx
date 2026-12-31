import { useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, TextInput, TouchableOpacity, View, type TextInputProps,
} from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { MenuView } from '@react-native-menu/menu';
import { Text } from '@/components/Text';
import { Modal } from '@/components/Modal';
import { STATIC as C, colorStr, useColors, useResolvedScheme } from '@/lib/palette';
import { BAD, GOOD, st } from '@/components/admin/AdminKit';
import type { ParkChoice } from '@/lib/adminEdit';

// The fields and sheets the app's admin edits with: one look for badges,
// collections, parks, usernames and broadcasts.

type Icon = React.ComponentProps<typeof Ionicons>['name'];

// ── Saving ───────────────────────────────────────────────────────────────────

/** Runs one admin write at a time: `busy` is its key, and a failure lands in `error`. Resolves to null when it failed. */
export function useAdminAction() {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const running = useRef(false);

  const run = async <T,>(key: string, work: (token: string) => Promise<T>): Promise<{ value: T } | null> => {
    if (running.current) return null;
    running.current = true;
    setBusy(key);
    setError(null);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error('You’re signed out');
      return { value: await work(token) };
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : 'That didn’t work', code: (e as { code?: string }).code });
      return null;
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { run, busy, error, setError };
}

export function confirm(title: string, message: string | undefined, action: string, onYes: () => void, destructive = true) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}

// ── Sheet ────────────────────────────────────────────────────────────────────

/** A full sheet with Cancel (or Done), a title, and one save button. `dirty` asks before closing. */
export function EditorSheet({ title, onClose, save, dirty, closeLabel = save ? 'Cancel' : 'Done', children }: {
  title: string; onClose: () => void; dirty?: boolean; closeLabel?: string; children: React.ReactNode;
  save?: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean };
}) {
  const T = useColors();
  const close = () => {
    if (dirty) confirm('Leave without saving?', 'Your changes will be lost.', 'Discard changes', onClose);
    else onClose();
  };
  const off = !!save && (save.disabled || save.busy);
  return (
    <Modal visible keepOpen animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={f.head}>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={10} style={f.headSide}>
            <Text style={{ fontSize: 16, color: T.primary }}>{closeLabel}</Text>
          </Pressable>
          <Text style={f.headTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} accessibilityRole="header">{title}</Text>
          <View style={[f.headSide, { alignItems: 'flex-end' }]}>
            {save && (save.busy ? <ActivityIndicator color={C.inkMute} /> : (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={save.onPress} hitSlop={10}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: T.primary, opacity: off ? 0.35 : 1 }}>{save.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
        >
          <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16 }}>{children}</View>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Fields ───────────────────────────────────────────────────────────────────

export function Field({ label, hint, children }: { label?: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={f.label}>{label}</Text>}
      {children}
      {hint && <Text style={f.hint}>{hint}</Text>}
    </View>
  );
}

export function Input({ style, multiline, label, ...props }: TextInputProps & { label?: string }) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={C.inkMute}
      multiline={multiline}
      {...props}
      style={[f.input, multiline && { minHeight: 84, textAlignVertical: 'top' }, props.editable === false && { opacity: 0.55 }, style]}
    />
  );
}

export const CODE_INPUT = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false } as const;

export function Btn({ label, onPress, tone = 'plain', icon, busy, disabled }: {
  label: string; onPress: () => void; tone?: 'plain' | 'primary' | 'danger'; icon?: Icon; busy?: boolean; disabled?: boolean;
}) {
  const T = useColors();
  const fg = tone === 'primary' ? C.onPrimary : tone === 'danger' ? BAD : C.inkSoft;
  return (
    <TouchableOpacity
      activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }} disabled={disabled || busy} onPress={onPress}
      style={[f.btn, tone === 'primary' && { backgroundColor: T.primary, borderColor: T.primary }, (disabled || busy) && { opacity: 0.5 }]}
    >
      {icon && <Ionicons name={icon} size={16} color={colorStr(fg)} />}
      <Text style={{ fontSize: 14.5, fontWeight: '600', color: fg, flexShrink: 1 }}>{label}</Text>
    </TouchableOpacity>
  );
}

export const BtnRow = ({ children }: { children: React.ReactNode }) =>
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;

/** One choice from a list, as a native menu. */
export function Select<K extends string | number>({ value, options, onChange, label, placeholder = 'Pick one' }: {
  value: K | null; label: string; placeholder?: string; onChange: (k: K) => void;
  options: { key: K; label: string; group?: string }[];
}) {
  const now = options.find(o => o.key === value);
  const item = (o: (typeof options)[number]) => ({ id: String(o.key), title: o.label, state: o.key === value ? 'on' as const : 'off' as const });
  const groups = [...new Set(options.map(o => o.group))];
  return (
    <MenuView
      onPressAction={({ nativeEvent }) => {
        const o = options.find(x => String(x.key) === nativeEvent.event);
        if (o) onChange(o.key);
      }}
      actions={groups.length > 1
        ? groups.map(g => ({ id: `group-${g}`, title: g ?? '', displayInline: true, subactions: options.filter(o => o.group === g).map(item) }))
        : options.map(item)}
    >
      <View style={f.select} accessible accessibilityRole="button" accessibilityLabel={`${label}: ${now?.label ?? placeholder}`}>
        <Text style={{ fontSize: 15.5, color: now ? C.ink : C.inkMute, flexShrink: 1 }}>{now?.label ?? placeholder}</Text>
        <Ionicons name="chevron-expand" size={15} color={colorStr(C.inkMute)} />
      </View>
    </MenuView>
  );
}

export function Segments<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return (
    <View style={st.segTrack}>
      {options.map(o => (
        <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: o.key === value }} onPress={() => onChange(o.key)} style={[st.seg, o.key === value && st.segOn]}>
          <Text style={[st.segText, o.key === value && st.segTextOn, { textAlign: 'center' }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A labeled switch. */
export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  const T = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={[st.rowText, { flex: 1 }]}>{label}</Text>
      <Switch value={on} onValueChange={onChange} trackColor={{ true: T.primary }} accessibilityLabel={label} />
    </View>
  );
}

/** A tickable line, for confirming something or picking from a list. */
export function Tick({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  const T = useColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? T.primary : colorStr(C.inkMute)} />
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </Pressable>
  );
}

/** A number with − and +. Typing can pass through empty; leaving the field puts back a number that's allowed. */
export function Stepper({ value, min = 1, max = 9999, label, onChange }: { value: number; min?: number; max?: number; label: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const step = (by: number) => { setDraft(null); onChange(clamp(value + by)); };
  const button = (by: 1 | -1, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${by < 0 ? 'Fewer' : 'More'}: ${label}`} disabled={off} onPress={() => step(by)}
      style={{ width: 40, height: 42, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}>
      <Ionicons name={by < 0 ? 'remove' : 'add'} size={18} color={colorStr(C.inkSoft)} />
    </Pressable>
  );
  return (
    <View style={f.stepper}>
      {button(-1, value <= min)}
      <TextInput
        keyboardType="number-pad" accessibilityLabel={label} value={draft ?? String(value)} selectTextOnFocus
        onChangeText={s => {
          const t = s.replace(/\D/g, '');
          setDraft(t);
          const n = Number(t);
          if (t && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => { if (draft) onChange(clamp(Number(draft))); setDraft(null); }}
        style={{ minWidth: 40, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.ink, paddingVertical: 0 }}
      />
      {button(1, value >= max)}
    </View>
  );
}

/** A line of feedback: what went wrong, or what worked. */
export function Note({ tone = 'plain', children }: { tone?: 'plain' | 'good' | 'bad'; children: React.ReactNode }) {
  return <Text accessibilityLiveRegion="polite" style={[f.hint, tone !== 'plain' && { fontWeight: '600', color: tone === 'good' ? GOOD : BAD }]}>{children}</Text>;
}

// ── Parks ────────────────────────────────────────────────────────────────────

/** Search to add a park. The first few matches show under it. */
export function ParkSearch({ parks, chosen = [], onPick, placeholder = 'Add a park by name, code or state' }: {
  parks: ParkChoice[]; chosen?: string[]; onPick: (code: string) => void; placeholder?: string;
}) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const found = needle
    ? parks.filter(p => !chosen.includes(p.park_code) && (p.name.toLowerCase().includes(needle) || p.park_code === needle
      || (p.states ?? '').toLowerCase().split(',').some(s => s.trim() === needle))).slice(0, 6)
    : [];
  return (
    <View style={{ gap: 6 }}>
      <Input value={q} onChangeText={setQ} placeholder={placeholder} label={placeholder} autoCorrect={false} clearButtonMode="while-editing" />
      {!!needle && (
        <View style={f.results}>
          {found.length === 0 && <Text style={[st.empty, { padding: 10 }]}>No parks match.</Text>}
          {found.map((p, i) => (
            <Pressable key={p.park_code} accessibilityRole="button" onPress={() => { onPick(p.park_code); setQ(''); }}
              style={[{ paddingHorizontal: 12, paddingVertical: 10 }, i > 0 && st.rowRule]}>
              <Text style={st.rowTitle}>{p.name}</Text>
              {p.states ? <Text style={st.rowMeta}>{p.states}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Chosen things as chips that a tap removes. */
export function RemovableChips({ items, onRemove }: { items: { key: string; label: string }[]; onRemove: (key: string) => void }) {
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(x => (
        <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={`Remove ${x.label}`} onPress={() => onRemove(x.key)}
          style={[st.chip, { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' }]}>
          <Text style={[st.chipText, { flexShrink: 1 }]}>{x.label}</Text>
          <Ionicons name="close" size={14} color={colorStr(C.inkMute)} />
        </Pressable>
      ))}
    </View>
  );
}

// ── When it goes live ────────────────────────────────────────────────────────
// One choice in the form, two columns in the database (enabled + release_at),
// like the web's components/admin/ReleaseChoice.tsx.

export type Live = 'now' | 'date' | 'off';
export interface Release { live: Live; at: string | null }

export const releaseFrom = (row: { enabled: boolean; release_at: string | null } | null, whenNew: Live): Release => ({
  live: !row ? whenNew : !row.enabled ? 'off' : row.release_at && Date.parse(row.release_at) > Date.now() ? 'date' : 'now',
  at: row?.release_at ?? null,
});

export const releaseMissing = (r: Release) =>
  r.live !== 'date' ? null : !r.at ? 'a release date' : Date.parse(r.at) > Date.now() ? null : 'a release date that hasn’t passed';

/** The two fields to save. A date already in the past stays as the day it came out. */
export const releaseFields = (r: Release, saved: string | null): { enabled: boolean; release_at: string | null } =>
  r.live === 'now'
    ? { enabled: true, release_at: saved && Date.parse(saved) <= Date.now() ? saved : null }
    : { enabled: r.live === 'date', release_at: r.at };

export const releaseText = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** A row that hasn't come out yet. */
export const isScheduled = (x: { enabled: boolean; release_at: string | null }) =>
  x.enabled && !!x.release_at && Date.parse(x.release_at) > Date.now();

/** "Jan 14", Eastern. */
export const outDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });

export function tomorrowAtNine() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

/** The system's date and time button, for something still to come. */
export function FutureTime({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const T = useColors();
  const scheme = useResolvedScheme();
  return (
    <DateTimePicker
      value={new Date(value)} mode="datetime" display="compact" minimumDate={new Date()}
      accentColor={T.primary} themeVariant={scheme === 'dark' ? 'dark' : 'light'}
      onChange={(_, d) => { if (d) onChange(d.toISOString()); }}
    />
  );
}

export function ReleaseChoice({ value, onChange, text }: { value: Release; onChange: (r: Release) => void; text: Record<Live, { title: string; note: string }> }) {
  return (
    <View style={{ gap: 12 }}>
      <Segments value={value.live} options={(['now', 'date', 'off'] as Live[]).map(key => ({ key, label: text[key].title }))}
        onChange={live => onChange({ live, at: live === 'date' && !(value.at && Date.parse(value.at) > Date.now()) ? tomorrowAtNine() : value.at })} />
      <Text style={f.hint}>{text[value.live].note}</Text>
      {value.live === 'date' && value.at && (
        <View style={{ gap: 6, alignItems: 'flex-start' }}>
          <FutureTime value={value.at} onChange={at => onChange({ ...value, at })} />
          <Text style={f.hint}>Goes live {releaseText(value.at)}, your time.</Text>
        </View>
      )}
    </View>
  );
}

/** "a", "a and b", "a, b, and c" */
export function sentenceList(items: string[]): string {
  return items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export const f = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.hairline },
  headSide: { minWidth: 72 },
  headTitle: { flex: 1, textAlign: 'center', fontSize: 16.5, fontWeight: '700', color: C.ink },
  label: { fontSize: 14, fontWeight: '600', color: C.inkSoft },
  hint: { fontSize: 13, color: C.inkMute, lineHeight: 18 },
  input: { fontSize: 16, color: C.ink, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.hairline, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'space-between', backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.hairline, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, minHeight: 42 },
  stepper: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.hairline, borderRadius: 11 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 11, borderWidth: 1, borderColor: C.hairline, backgroundColor: C.surfaceAlt },
  results: { backgroundColor: C.surface, borderWidth: 0.5, borderColor: C.hairline, borderRadius: 12 },
});
