import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import {
  STAMP_SURFACES, TRACKED_DESIGNATIONS, stampFileParkCode, stampImagePath, stampInk, stampSvgInk,
} from '@parkquest/types';
import { Text } from '@/components/Text';
import { STATIC as C } from '@/lib/palette';
import { refreshStampVersions, stampImageUri } from '@/lib/stampVersions';
import { BAD, Panel, Row, WARN, fmt, st } from '@/components/admin/AdminKit';
import {
  Btn, BtnRow, CODE_INPUT, EditorSheet, Field, Input, Note, ParkSearch, RemovableChips, Select, Tick, confirm, useAdminAction,
} from '@/components/admin/AdminForm';
import {
  NP_DESIGNATIONS, addPark, applyNps, badgeLosses, checkRevert, deleteStamp, getParkCandidates, getParkChanges, getParkForm,
  getStampRows, isNationalPark, lookUpPark, parkConfirmed, previewPark, putStamp, revertParkChange, savePark,
  type NpsChange, type NpsDrift, type ParkAcks, type ParkChange, type ParkChoice, type ParkField, type ParkForm, type ParkGuards, type StampRow,
} from '@/lib/adminEdit';

// Admin › Parks' sheets, like the web's (apps/web/src/app/admin/parks): add a
// park, edit one with its stamp and history, NPS's waiting updates, the change
// log, and stamps in bulk. The server checks every confirmation again.

const LABELS: Record<ParkField, string> = {
  name: 'Name', states: 'States', designation: 'Designation', is_national_park: 'National Park',
  latitude: 'Latitude', longitude: 'Longitude', description: 'Description', image_url: 'Image URL',
};
const EMPTY: ParkForm = { park_code: '', name: '', states: '', designation: '', is_national_park: false, latitude: '', longitude: '', description: '', image_url: '' };
const REACH = 'It reaches the map, passport, and app within a day as saved copies refresh. Undo it from the change log.';

/**
 * Picking a designation decides National Park status too, and renames the park
 * when its name ends with the old one ("Chiricahua National Monument" to
 * "Chiricahua National Park"). The plural spellings aren't how parks are
 * named, so they leave the name alone.
 */
function withDesignation(form: ParkForm, designation: string): Partial<ParkForm> {
  const suffix = ` ${form.designation}`;
  const rename = !!form.designation && form.name.endsWith(suffix) && !/Parks$/.test(designation);
  return {
    designation, is_national_park: isNationalPark(designation),
    ...(rename && { name: `${form.name.slice(0, -suffix.length)} ${designation}` }),
  };
}

// ── Checks before saving ─────────────────────────────────────────────────────

/** What saving this exact form would do. `pending` until the answer for these values is in, so Save waits for it. */
function usePreview(mode: 'add' | 'edit', form: ParkForm, on: boolean) {
  const { getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const active = on && /^[a-z0-9]{3,10}$/.test(form.park_code);
  const key = JSON.stringify([mode, form]);
  const [result, setResult] = useState<{ key: string; guards: ParkGuards | null; invalid: string | null } | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const t = setTimeout(async () => {
      const [m, f] = JSON.parse(key) as ['add' | 'edit', ParkForm];
      try {
        const tok = await getTokenRef.current();
        if (!tok) throw new Error('You’re signed out');
        const r = await previewPark(tok, m, f);
        if (live) setResult({ key, guards: r.guards ?? null, invalid: r.invalid ?? null });
      } catch (e) {
        if (live) setResult({ key, guards: null, invalid: e instanceof Error ? e.message : 'the check failed' });
      }
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [key, active]);
  if (!active) return { guards: null, invalid: null, pending: false };
  return result?.key === key ? { ...result, pending: false } : { guards: null, invalid: null, pending: true };
}

const NO_ACKS: ParkAcks = { confirm_code: '', acknowledge_badge_loss: false, acknowledge_far_coordinates: false };

/** Confirmations start over whenever what they confirm changes, so a tick for one warning never carries to another. */
function useAcks(guards: ParkGuards | null) {
  const key = guards ? JSON.stringify([guards.structural, guards.coordinateWarning, guards.impact.atRiskBadges.map(b => [b.badge_id, b.holders.length])]) : '';
  const [state, setState] = useState({ key: '', acks: NO_ACKS });
  const acks = state.key === key ? state.acks : NO_ACKS;
  return { acks, update: (patch: Partial<ParkAcks>) => setState({ key, acks: { ...acks, ...patch } }) };
}

function Checklist({ code, guards, acks, update }: { code: string; guards: ParkGuards; acks: ParkAcks; update: (p: Partial<ParkAcks>) => void }) {
  const { nationalParks: np, typeChanges, atRiskBadges, isNew } = guards.impact;
  const losing = badgeLosses(guards);
  return (
    <Panel title="When you save">
      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={st.rowText}>National Parks: {np.before === np.after ? `${np.after}, unchanged` : <Text style={st.person}>{np.before} to {np.after}, everywhere the count shows</Text>}</Text>
          {typeChanges.filter(t => t.key !== 'national_park').map(t => <Text key={t.key} style={st.rowText}>{t.label}: {t.before} to {t.after}</Text>)}
          {isNew && typeChanges.length === 0 && <Note tone="bad">It matches no park type, so it won’t show on the map or the parks list.</Note>}
          {atRiskBadges.map(b => (
            <Note key={b.badge_id} tone="bad">
              {b.name}: {b.holders.length} {b.holders.length === 1 ? 'person hasn’t' : 'people haven’t'} been here and will lose the badge and its feed post the next time their badges load ({b.holders.map(h => (h.username ? `@${h.username}` : h.clerk_user_id)).join(', ')}).
            </Note>
          ))}
        </View>
        {guards.coordinateWarning && (
          <Tick on={acks.acknowledge_far_coordinates} onChange={on => update({ acknowledge_far_coordinates: on })}>
            <Text style={st.rowText}><Text style={{ color: BAD }}>Coordinates look off: {guards.coordinateWarning}</Text> They’re correct anyway.</Text>
          </Tick>
        )}
        {losing > 0 && (
          <Tick on={acks.acknowledge_badge_loss} onChange={on => update({ acknowledge_badge_loss: on })}>
            <Text style={st.rowText}>I understand {fmt(losing)} badge {losing === 1 ? 'holder' : 'holders'} will lose a badge and its feed post. Reverting doesn’t bring them back.</Text>
          </Tick>
        )}
        {guards.structural && (
          <Field label={`${isNew ? 'Adding a park' : 'This changes the designation or National Park status'}: type ${code} to confirm`}>
            <Input {...CODE_INPUT} label="Park code" value={acks.confirm_code} onChangeText={s => update({ confirm_code: s })} placeholder={code} />
          </Field>
        )}
      </View>
    </Panel>
  );
}

function Fields({ form, set, isNew }: { form: ParkForm; set: (p: Partial<ParkForm>) => void; isNew: boolean }) {
  const known = [...NP_DESIGNATIONS, ...TRACKED_DESIGNATIONS];
  const text = (k: 'name' | 'states' | 'latitude' | 'longitude' | 'description' | 'image_url', props: React.ComponentProps<typeof Input> = {}) =>
    <Input label={LABELS[k]} value={form[k]} onChangeText={s => set({ [k]: s })} {...props} />;
  return (
    <>
      <Field label="Park code" hint={isNew ? 'NPS’s code, lowercase.' : 'Fixed, because visits, posts, and badges use it.'}>
        <Input {...CODE_INPUT} label="Park code" editable={isNew} value={form.park_code} onChangeText={s => set({ park_code: s.trim().toLowerCase() })} />
      </Field>
      <Field label="Name">{text('name')}</Field>
      <Field label="Designation" hint={form.is_national_park ? 'In the passport grid, the National Parks filter and badges, and every count of them.' : 'Shown under its own park type, not as a National Park.'}>
        <Select label="Designation" placeholder={form.is_national_park ? 'National Park (NPS lists none)' : 'Pick a designation'} value={form.designation || null} onChange={d => set(withDesignation(form, d))}
          options={[
            ...(form.designation && !known.includes(form.designation) ? [{ key: form.designation, label: form.designation, group: 'Now' }] : []),
            ...NP_DESIGNATIONS.map(d => ({ key: d, label: d, group: 'National Parks' })),
            ...TRACKED_DESIGNATIONS.filter(d => !NP_DESIGNATIONS.includes(d)).map(d => ({ key: d, label: d, group: 'Other park areas' })),
          ]} />
      </Field>
      <Field label="States" hint="Separated by commas, such as AZ or CA,NV.">{text('states', { autoCapitalize: 'characters', autoCorrect: false })}</Field>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><Field label="Latitude">{text('latitude', { keyboardType: 'numbers-and-punctuation' })}</Field></View>
        <View style={{ flex: 1 }}><Field label="Longitude">{text('longitude', { keyboardType: 'numbers-and-punctuation' })}</Field></View>
      </View>
      <Field label="Image URL">{text('image_url', { ...CODE_INPUT, keyboardType: 'url' })}</Field>
      <Field label="Description">{text('description', { multiline: true })}</Field>
    </>
  );
}

// ── Add ──────────────────────────────────────────────────────────────────────

export function AddPark({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const { run, busy, error } = useAdminAction();
  const [code, setCode] = useState('');
  const [form, setForm] = useState<ParkForm | null>(null);
  const [found, setFound] = useState<ParkForm[] | null>(null);
  const preview = usePreview('add', form ?? EMPTY, !!form);
  const { acks, update } = useAcks(preview.guards);
  const ready = !!form && !preview.pending && !preview.invalid && !!preview.guards && parkConfirmed(form.park_code, preview.guards, acks);

  const lookUp = async () => { const r = await run('lookup', tok => lookUpPark(tok, code)); if (r) setForm(r.value); };
  const candidates = async () => { const r = await run('list', getParkCandidates); if (r) setFound(r.value); };
  const save = async () => { if (await run('save', tok => addPark(tok, form!, acks))) { onChanged(); onClose(); } };

  return (
    <EditorSheet title="Add park" onClose={onClose} dirty={!!form} save={{ label: 'Add', onPress: save, busy: busy === 'save', disabled: !ready || !!busy }}>
      {error && <Note tone="bad">{error.message}</Note>}
      {!form ? (
        <>
          <Note>For a newly established NPS unit. Look it up by its park code, or fill it in by hand if NPS doesn’t list it yet.</Note>
          <Field label="Park code"><Input {...CODE_INPUT} label="Park code" value={code} onChangeText={s => setCode(s.trim().toLowerCase())} placeholder="chir" onSubmitEditing={() => { if (code) lookUp(); }} /></Field>
          <BtnRow>
            <Btn tone="primary" icon="search" label={busy === 'lookup' ? 'Looking up…' : 'Look up on NPS'} disabled={!code || !!busy} onPress={lookUp} />
            <Btn label="Fill in by hand" disabled={!!busy} onPress={() => setForm({ ...EMPTY, park_code: code })} />
            <Btn label={busy === 'list' ? 'Checking NPS…' : 'NPS units not in ParkQuest'} disabled={!!busy} onPress={candidates} />
          </BtnRow>
          {found && (
            <Panel flush>
              {found.length === 0 && <Text style={st.empty}>Every NPS unit with a tracked designation is already in ParkQuest.</Text>}
              {found.map((p, i) => (
                <Row key={p.park_code} first={i === 0} onPress={() => setForm(p)}>
                  <View style={{ flex: 1 }}><Text style={st.rowTitle}>{p.name}</Text><Text style={st.rowMeta}>{p.park_code} · {p.designation} · {p.states}</Text></View>
                </Row>
              ))}
            </Panel>
          )}
        </>
      ) : (
        <>
          <Fields form={form} set={p => setForm(f => f && { ...f, ...p })} isNew />
          {preview.pending && <Note>Checking…</Note>}
          {preview.invalid && <Note tone="bad">Can’t add yet: {preview.invalid}</Note>}
          {preview.guards && <Checklist code={form.park_code} guards={preview.guards} acks={acks} update={update} />}
          <Note>{REACH}</Note>
        </>
      )}
    </EditorSheet>
  );
}

// ── Edit ─────────────────────────────────────────────────────────────────────

export function EditPark({ code, name, onClose, onChanged, onView }: { code: string; name: string; onClose: () => void; onChanged: () => void; onView: () => void }) {
  const { run, busy, error, setError } = useAdminAction();
  const [saved, setSaved] = useState<ParkForm | null>(null);
  const [form, setForm] = useState<ParkForm | null>(null);
  const [done, setDone] = useState(false);
  const [history, setHistory] = useState(0);
  const dirty = !!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved);
  const preview = usePreview('edit', form ?? EMPTY, dirty);
  const { acks, update } = useAcks(preview.guards);
  const ready = dirty && !preview.pending && !preview.invalid && !!preview.guards && parkConfirmed(code, preview.guards, acks);

  const load = async () => {
    const r = await run('load', tok => getParkForm(tok, code));
    if (r) { setSaved(r.value); setForm(r.value); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [code]);

  // Only what NPS actually has: never blank out something we already have.
  const fromNps = async () => {
    const r = await run('nps', tok => lookUpPark(tok, code));
    if (!r) return;
    const u = r.value;
    const keys = (['name', 'states', 'designation', 'latitude', 'longitude', 'description', 'image_url'] as const).filter(k => u[k]);
    setForm(f => f && { ...f, ...Object.fromEntries(keys.map(k => [k, u[k]])), ...(u.designation ? { is_national_park: u.is_national_park } : {}) });
  };
  const save = async () => {
    setDone(false);
    const r = await run('save', tok => savePark(tok, form!, saved!, acks));
    if (!r) return;
    setSaved(r.value);
    setForm(r.value);
    setDone(true);
    setHistory(n => n + 1);
    onChanged();
  };
  const changed = form && saved ? (Object.keys(LABELS) as ParkField[]).filter(k => form[k] !== saved[k]).map(k => LABELS[k]) : [];

  return (
    <EditorSheet title={name} onClose={onClose} dirty={dirty} save={dirty ? { label: 'Save', onPress: save, busy: busy === 'save', disabled: !ready || !!busy } : undefined}>
      {error && <Note tone="bad">{error.message}</Note>}
      {error && (!form || error.code === 'conflict') && <BtnRow><Btn icon="refresh" label={form ? 'Reload the park (drops your edits)' : 'Try again'} onPress={() => { setError(null); load(); }} /></BtnRow>}
      {done && !dirty && <Note tone="good">Saved. {REACH}</Note>}
      {!form && busy === 'load' && <ActivityIndicator color={C.inkMute} />}
      {form && (
        <>
          <BtnRow>
            <Btn icon="open-outline" label="View park" disabled={dirty} onPress={onView} />
            <Btn icon="download-outline" label={busy === 'nps' ? 'Asking NPS…' : 'Fill from NPS'} disabled={!!busy} onPress={fromNps} />
          </BtnRow>
          <Fields form={form} set={p => setForm(f => f && { ...f, ...p })} isNew={false} />
          {changed.length > 0 && <Note>Not saved yet: {changed.join(', ')}.</Note>}
          {dirty && preview.pending && <Note>Checking…</Note>}
          {dirty && preview.invalid && <Note tone="bad">Can’t save yet: {preview.invalid}</Note>}
          {dirty && preview.guards && <Checklist code={code} guards={preview.guards} acks={acks} update={update} />}
          <StampPanel code={code} name={name} onChanged={onChanged} />
          <ChangeList key={history} code={code} onReverted={() => { if (!dirty) load(); onChanged(); }} />
        </>
      )}
    </EditorSheet>
  );
}

// ── Stamps ───────────────────────────────────────────────────────────────────

const SVG_TYPES = { type: ['image/svg+xml'], copyToCacheDirectory: true };

/** The stamp on the darkest light page and the lightest dark one. */
function Swatches({ row, size = 96 }: { row: StampRow; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden' }}>
      {(['light', 'dark'] as const).map(theme => (
        <View key={theme} style={{ backgroundColor: STAMP_SURFACES[theme], padding: 6 }}>
          <Image source={{ uri: stampImageUri(stampImagePath(row.park_code, row.version, { theme, format: 'png', width: size * 3 })) }} style={{ width: size, height: size }} contentFit="contain" />
        </View>
      ))}
    </View>
  );
}

function StampPanel({ code, name, onChanged }: { code: string; name: string; onChanged: () => void }) {
  const { run, busy, error } = useAdminAction();
  const [row, setRow] = useState<StampRow | null | undefined>(undefined);
  const [warnings, setWarnings] = useState<string[]>([]);
  const load = async () => {
    const r = await run('load', getStampRows);
    if (r) setRow(r.value.stamps.find(s => s.park_code === code) ?? null);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [code]);
  const after = async () => { refreshStampVersions(); await load(); onChanged(); };

  const upload = async () => {
    const picked = await DocumentPicker.getDocumentAsync(SVG_TYPES);
    const file = picked.assets?.[0];
    if (!file) return;
    confirm(row ? `Replace the stamp for ${name}?` : `Add this stamp for ${name}?`, `${file.name} goes live for everyone right away.`, row ? 'Replace' : 'Upload', async () => {
      setWarnings([]);
      const r = await run('save', async tok => putStamp(tok, code, await new File(file.uri).text()));
      if (!r) return;
      setWarnings(r.value.warnings ?? []);
      await after();
    }, !!row);
  };
  const remove = () => confirm(`Remove the stamp for ${name}?`, 'It goes back to the drawn stamp for everyone.', 'Remove', async () => {
    setWarnings([]);
    if (await run('remove', tok => deleteStamp(tok, code))) await after();
  });

  return (
    <Panel title="Stamp" sub="The whole stamp as an SVG, shown instead of the standard drawn one.">
      <View style={{ gap: 12, alignItems: 'flex-start' }}>
        {row === undefined ? <Note>{error ? 'Couldn’t load it.' : 'Loading…'}</Note> : row ? <Swatches row={row} /> : <Note>No full stamp yet.</Note>}
        {row && <Note>Ink {row.ink} · light {stampInk(row.ink, 'light')} · dark {stampInk(row.ink, 'dark')}</Note>}
        <BtnRow>
          <Btn icon="cloud-upload-outline" label={busy === 'save' ? 'Saving…' : row ? 'Replace' : 'Upload'} disabled={!!busy || row === undefined} onPress={upload} />
          {row && <Btn tone="danger" icon="trash-outline" label="Remove" disabled={!!busy} onPress={remove} />}
        </BtnRow>
        {error && <Note tone="bad">{error.message}</Note>}
        {warnings.length > 0 && <Text style={[st.rowMeta, { color: WARN }]}>{warnings.join('. ')}</Text>}
      </View>
    </Panel>
  );
}

interface StampFile { id: number; name: string; svg: string; ink: string | null; code: string; status: 'ready' | 'saving' | 'saved' | 'error'; message?: string }
let nextId = 1;

export function UploadStamps({ parks, onClose, onChanged }: { parks: (ParkChoice & { is_national_park: boolean })[]; onClose: () => void; onChanged: () => void }) {
  const { run, busy, error } = useAdminAction();
  const [rows, setRows] = useState<StampRow[] | null>(null);
  const [items, setItems] = useState<StampFile[]>([]);
  const load = async () => { const r = await run('load', getStampRows); if (r) setRows(r.value.stamps); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  const have = new Set(rows?.map(r => r.park_code));
  const nps = parks.filter(p => p.is_national_park);
  const without = nps.filter(p => !have.has(p.park_code));
  const nameOf = (code: string) => parks.find(p => p.park_code === code)?.name ?? code;
  const patch = (id: number, p: Partial<StampFile>) => setItems(prev => prev.map(x => (x.id === id ? { ...x, ...p } : x)));
  const problem = (i: StampFile) => !i.code ? 'Pick the park' : items.filter(x => x.code === i.code).length > 1 ? 'Two files for this park' : !i.ink ? 'No color on the <svg>' : null;
  const ready = items.filter(i => i.status !== 'saved' && !problem(i));

  const add = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ ...SVG_TYPES, multiple: true });
    const known = new Set(parks.map(p => p.park_code));
    const read = await Promise.all((picked.assets ?? []).map(async (a): Promise<StampFile> => {
      const svg = await new File(a.uri).text();
      const inside = /<svg\b[^>]*\sdata-park-code\s*=\s*["']([^"']+)["']/.exec(svg)?.[1] ?? null;
      return { id: nextId++, name: a.name, svg, ink: stampSvgInk(svg), code: stampFileParkCode(a.name, inside, known) ?? '', status: 'ready' };
    }));
    setItems(prev => [...prev, ...read]);
  };
  const upload = () => confirm(`Upload ${ready.length} ${ready.length === 1 ? 'stamp' : 'stamps'}?`, 'They go live for everyone right away, in place of any the parks have now.', 'Upload', async () => {
    await run('upload', async tok => {
      for (const i of ready) {
        patch(i.id, { status: 'saving', message: undefined });
        try {
          const r = await putStamp(tok, i.code, i.svg);
          patch(i.id, { status: 'saved', message: r.warnings?.join('. ') });
        } catch (e) {
          patch(i.id, { status: 'error', message: e instanceof Error ? e.message : 'Upload failed' });
        }
      }
    });
    refreshStampVersions();
    await load();
    onChanged();
  });

  return (
    <EditorSheet title="Upload stamps" onClose={onClose} dirty={items.some(i => i.status !== 'saved')}>
      <Note>Whole-stamp SVGs, one ink in currentColor with the park’s ink as the root color. Each file finds its park by its name (acad.svg) or its data-park-code.</Note>
      {rows && <Note>{fmt(nps.length - without.length)} of {fmt(nps.length)} National Parks have a full stamp.{without.length ? ` Still drawn: ${without.map(p => p.name.replace(/ National Parks?.*$/, '')).join(', ')}.` : ''}</Note>}
      <BtnRow>
        <Btn icon="document-outline" label="Choose files" disabled={!!busy} onPress={add} />
        {items.length > 0 && <Btn tone="primary" icon="cloud-upload-outline" label={busy === 'upload' ? 'Uploading…' : `Upload ${ready.length}`} disabled={!!busy || !ready.length} onPress={upload} />}
      </BtnRow>
      {error && <Note tone="bad">{error.message}</Note>}
      {items.map(i => {
        const saved = i.status === 'saved' ? rows?.find(r => r.park_code === i.code) : undefined;
        return (
          <Panel key={i.id}>
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: i.ink ?? 'transparent', borderWidth: 0.5, borderColor: C.hairline }} />
                <Text style={[st.rowTitle, { flex: 1 }]} numberOfLines={1}>{i.name}</Text>
              </View>
              {i.code
                ? i.status === 'saved' ? <Text style={st.rowText}>{nameOf(i.code)}</Text> : <RemovableChips items={[{ key: i.code, label: nameOf(i.code) }]} onRemove={() => patch(i.id, { code: '', status: 'ready' })} />
                : <ParkSearch parks={parks} onPick={code => patch(i.id, { code })} placeholder="Which park is it?" />}
              {saved && <Swatches row={saved} size={64} />}
              {i.status === 'saved' ? <Note tone="good">Uploaded.{i.message ? ` ${i.message}` : ''}</Note>
                : i.status === 'error' ? <Note tone="bad">{i.message}</Note>
                : i.status === 'saving' ? <Note>Uploading…</Note>
                : <Note>{problem(i) ?? (have.has(i.code) ? 'Replaces the current stamp.' : 'New stamp.')}</Note>}
            </View>
          </Panel>
        );
      })}
    </EditorSheet>
  );
}

// ── Change log ───────────────────────────────────────────────────────────────

const ACTIONS: Record<ParkChange['action'], string> = { create: 'Added', update: 'Edited', sync: 'NPS sync', revert: 'Reverted' };
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
function shown(v: unknown) {
  if (v == null || v === '') return '(none)';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  const s = String(v);
  return s.length > 90 ? `${s.slice(0, 90)}…` : s;
}

function ChangeRow({ c, first, showPark, onReverted }: { c: ParkChange; first: boolean; showPark: boolean; onReverted: () => void }) {
  const { run, busy, error } = useAdminAction();
  const [plan, setPlan] = useState<ParkGuards | null>(null);
  const { acks, update } = useAcks(plan);
  const check = async () => { const r = await run('check', tok => checkRevert(tok, c.id)); if (r) setPlan(r.value.guards); };
  const revert = async () => { if (await run('revert', tok => revertParkChange(tok, c.id, acks))) { setPlan(null); onReverted(); } };
  return (
    <View style={[{ paddingVertical: 12, gap: 6 }, !first && st.rowRule]}>
      <Text style={st.rowTitle}>{ACTIONS[c.action]}{c.action === 'revert' && c.reverts_change_id ? ` #${c.reverts_change_id}` : ''}{showPark ? ` · ${c.park_name ?? c.park_code}` : ''}</Text>
      <Text style={[st.rowMeta, { marginTop: 0 }]}>{when(c.created_at)} · {c.admin_username ? `@${c.admin_username}` : c.admin_clerk_user_id} · #{c.id}</Text>
      {c.changed_fields.map(k => <Text key={k} style={[st.rowText, { fontSize: 13.5 }]}>{LABELS[k] ?? k}: {c.before ? `${shown(c.before[k])} → ` : ''}{shown(c.after[k])}</Text>)}
      {c.reverted_by != null && <Note>Reverted by #{c.reverted_by}</Note>}
      {error && <Note tone="bad">{error.message}</Note>}
      {plan ? (
        <>
          <Checklist code={c.park_code} guards={plan} acks={acks} update={update} />
          <BtnRow>
            <Btn tone="danger" label={busy === 'revert' ? 'Reverting…' : 'Confirm revert'} disabled={!!busy || !parkConfirmed(c.park_code, plan, acks)} onPress={revert} />
            <Btn label="Cancel" disabled={!!busy} onPress={() => setPlan(null)} />
          </BtnRow>
        </>
      ) : c.action !== 'create' && c.reverted_by == null && <BtnRow><Btn icon="arrow-undo-outline" label={busy ? 'Checking…' : 'Revert'} disabled={!!busy} onPress={check} /></BtnRow>}
    </View>
  );
}

function ChangeList({ code, onReverted }: { code?: string; onReverted: () => void }) {
  const { run, error } = useAdminAction();
  const [changes, setChanges] = useState<ParkChange[] | null>(null);
  const load = async () => { const r = await run('load', tok => getParkChanges(tok, code)); if (r) setChanges(r.value.changes); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [code]);
  return (
    <Panel flush title={code ? 'History' : undefined} sub={code ? undefined : 'Every add, edit, NPS sync, and revert, newest first. Reverting puts back the fields a change touched, unless they’ve changed again since. Adding a park can’t be reverted.'}>
      {error && <Note tone="bad">{error.message}</Note>}
      {!changes ? !error && <Text style={st.empty}>Loading…</Text> : changes.length === 0 && <Text style={st.empty}>No changes logged yet.</Text>}
      {changes?.map((c, i) => <ChangeRow key={c.id} c={c} first={i === 0} showPark={!code} onReverted={() => { load(); onReverted(); }} />)}
    </Panel>
  );
}

export function ParkChangeLog({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  return <EditorSheet title="Change log" onClose={onClose}><ChangeList onReverted={onChanged} /></EditorSheet>;
}

// ── NPS updates ──────────────────────────────────────────────────────────────

export function NpsUpdates({ changes, drift, onClose, onChanged, onView }: {
  changes: NpsChange[]; drift: NpsDrift[]; onClose: () => void; onChanged: () => void; onView: (code: string) => void;
}) {
  // Opens over this sheet: iOS can't swap one sheet for another in one step.
  const [editing, setEditing] = useState<NpsDrift | null>(null);
  const { run, busy, error } = useAdminAction();
  const key = (c: NpsChange) => `${c.park_code}:${c.field}`;
  const [on, setOn] = useState(() => new Set(changes.map(key)));
  const [result, setResult] = useState<{ applied: number; skipped: string[] } | null>(null);
  const flip = (k: string) => setOn(prev => { const next = new Set(prev); if (!next.delete(k)) next.add(k); return next; });
  const apply = async () => {
    const r = await run('apply', tok => applyNps(tok, changes.filter(c => on.has(key(c)))));
    if (r) { setResult(r.value); onChanged(); }
  };
  return (
    <EditorSheet title="Updates from NPS" onClose={onClose}>
      {error && <Note tone="bad">{error.message}</Note>}
      {result && <Note tone="good">Applied {fmt(result.applied)} {result.applied === 1 ? 'change' : 'changes'}.</Note>}
      {result?.skipped.map(s => <Note key={s}>{s}</Note>)}
      {drift.length > 0 && (
        <Panel title="Designations that don’t match" sub="Usually a redesignation one side hasn’t caught up with. Name updates are paused for these until they match. If ParkQuest is behind, tap the park to change it.">
          {drift.map((d, i) => (
            <Row key={d.park_code} first={i === 0} onPress={() => setEditing(d)}>
              <View style={{ flex: 1 }}>
                <Text style={st.rowTitle}>{d.park_name}</Text>
                <Text style={st.rowMeta}>ParkQuest: {d.db_designation || '(blank)'} · NPS: {d.nps_designation}{d.nps_name && d.nps_name !== d.park_name ? ` (“${d.nps_name}”)` : ''}</Text>
              </View>
            </Row>
          ))}
        </Panel>
      )}
      {!result && changes.length > 0 && (
        <>
          <Panel>
            {changes.map((c, i) => (
              <View key={key(c)} style={[{ paddingVertical: 12 }, i > 0 && st.rowRule]}>
                <Tick on={on.has(key(c))} onChange={() => flip(key(c))}>
                  <Text style={st.rowTitle}>{c.park_name} · {LABELS[c.field]}</Text>
                  <Text style={[st.rowText, { fontSize: 13.5, color: BAD }]}>− {c.old_value ?? '(none)'}</Text>
                  <Text style={[st.rowText, { fontSize: 13.5, color: C.visited }]}>+ {c.new_value}</Text>
                </Tick>
              </View>
            ))}
          </Panel>
          <BtnRow><Btn tone="primary" label={busy ? 'Applying…' : `Apply ${fmt(on.size)} selected`} disabled={!on.size || !!busy} onPress={apply} /></BtnRow>
        </>
      )}
      {editing && <EditPark code={editing.park_code} name={editing.park_name} onClose={() => setEditing(null)} onChanged={onChanged} onView={() => onView(editing.park_code)} />}
    </EditorSheet>
  );
}
