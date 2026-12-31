import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { LINE_ICONS, type CollectionKind } from '@parkquest/types';
import { Text } from '@/components/Text';
import { LineIcon, isLineIconName } from '@/components/LineIcon';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { npsImage } from '@/lib/npsImage';
import { AdminScreen, Meter, Panel, Pill, Row, Tile, TileGrid, fmt, st, useAdminData } from '@/components/admin/AdminKit';
import {
  Btn, BtnRow, CODE_INPUT, EditorSheet, Field, Input, Note, ParkSearch, ReleaseChoice, Segments, Select, Stepper, Toggle,
  confirm, isScheduled, outDay, releaseFields, releaseFrom, releaseMissing, useAdminAction,
} from '@/components/admin/AdminForm';
import { deleteCollection, getAdminCollections, saveCollection, type CollectionRow, type ParkChoice } from '@/lib/adminEdit';

// Admin › Collections, like the web's: Explore's park sets in the order they
// show, how many members have started and finished each, and their editor.

// The app's interface glyphs aren't collection icons.
const UI_ONLY = new Set(['search', 'plus', 'check', 'x', 'chevLeft', 'share', 'feed', 'user', 'person']);
const ICONS = Object.keys(LINE_ICONS).filter(n => !UI_ONLY.has(n));
// The first collections' gradients, to start from.
const PRESETS: [string, string][] = [
  ['#B07D2B', '#3B2A10'], ['#3A2E5C', '#15122A'], ['#C56B3D', '#5A2A16'], ['#5B7F3A', '#1F3016'], ['#7A5A2E', '#2B1E0F'],
  ['#2D5F80', '#10202B'], ['#8C4325', '#2A140B'], ['#2F7A4A', '#12261B'], ['#4A3C7A', '#18122E'],
];
const HEX = /^#[0-9a-fA-F]{6}$/;
const CREAM = '#FFFBF1';

// ── Seasons (apps/web/src/lib/season.ts) ─────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, '0');
type Season = { season_start: string | null; season_end: string | null };

function inSeason({ season_start: from, season_end: to }: Season) {
  if (!from || !to) return true;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).slice(5);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}
/** "09-09" to "Sep 9" */
const monthDay = (v: string) => { const [m, d] = v.split('-').map(Number); return `${MONTHS[m - 1].slice(0, 3)} ${d}`; };

function MonthDay({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  const [m, d] = value.split('-').map(Number);
  return (
    <Field label={name}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Select label={`${name} month`} value={m} options={MONTHS.map((label, i) => ({ key: i + 1, label }))} onChange={n => onChange(`${pad(n)}-${pad(Math.min(d, DAYS[n - 1]))}`)} />
        <Select label={`${name} day`} value={d} options={Array.from({ length: DAYS[m - 1] }, (_, i) => ({ key: i + 1, label: String(i + 1) }))} onChange={n => onChange(`${pad(m)}-${pad(n)}`)} />
      </View>
    </Field>
  );
}

// ── List ─────────────────────────────────────────────────────────────────────

function Swatch({ c, size = 52 }: { c: { icon: string; color_start: string; color_end: string }; size?: number }) {
  return (
    <LinearGradient colors={[c.color_start, c.color_end]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }}
      style={{ width: size, height: size, borderRadius: size * 0.26, alignItems: 'center', justifyContent: 'center' }}>
      {isLineIconName(c.icon) && <LineIcon name={c.icon} size={size * 0.44} color={CREAM} />}
    </LinearGradient>
  );
}

export default function Collections() {
  const res = useAdminData(getAdminCollections, []);
  const [editing, setEditing] = useState<CollectionRow | 'new' | null>(null);
  const d = res.data;
  const all = d?.collections ?? [];
  const shown = all.filter(c => c.enabled && !isScheduled(c) && inSeason(c));
  const pct = (n: number) => (d?.members ? Math.round((n / d.members) * 100) : 0);
  const top = all.filter(c => c.kind === 'parks').sort((a, b) => b.started - a.started)[0];
  const quiet = (s: string) => <Text style={st.compareMute}>{s}</Text>;

  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      {d && (
        <>
          <TileGrid>
            <Tile label="On Explore" value={fmt(shown.length)} compare={quiet(`${fmt(all.length - shown.length)} hidden`)} />
            <Tile label="Parks in one" value={fmt(new Set(all.flatMap(c => c.park_codes)).size)} compare={quiet(`Of ${fmt(d.parks.length)} parks`)} />
            <Tile label="Most started" value={top ? `${pct(top.started)}%` : '—'} compare={top ? quiet(`${top.name}, ${fmt(top.started)} members`) : undefined} />
            <Tile label="Finished" value={fmt(all.reduce((n, c) => n + c.finished, 0))} compare={quiet('Every park stamped, all collections')} />
          </TileGrid>
          <BtnRow><Btn tone="primary" icon="add" label="New collection" onPress={() => setEditing('new')} /></BtnRow>
          <Panel flush sub="In the order Explore shows them. Tap one to edit it.">
            {all.length === 0 && <Text style={st.empty}>No collections yet.</Text>}
            {all.map((c, i) => {
              const live = c.enabled && !isScheduled(c) && inSeason(c);
              return (
                <Row key={c.id} first={i === 0} onPress={() => setEditing(c)} style={{ alignItems: 'flex-start' }}>
                  <View style={!live && { opacity: 0.5 }}><Swatch c={c} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[st.rowTitle, { flex: 1 }]} numberOfLines={1}>{c.name}</Text>
                      <Pill tone={live ? 'good' : 'plain'}>
                        {isScheduled(c) ? `Out ${outDay(c.release_at!)}` : c.enabled && !inSeason(c) ? `Back ${monthDay(c.season_start!)}` : c.enabled ? 'Shown' : 'Hidden'}
                      </Pill>
                    </View>
                    <Text style={st.rowMeta}>
                      #{c.sort_order} · {c.kind === 'near_you' ? 'Parks near the person, worked out on the phone' : `${c.park_codes.length} ${c.park_codes.length === 1 ? 'park' : 'parks'}`}
                    </Text>
                    {c.kind === 'parks' && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <Meter value={d.members ? c.started / d.members : 0} width={70} />
                        <Text style={[st.rowMeta, { marginTop: 0, flexShrink: 1 }]}>{pct(c.started)}% started · {fmt(c.finished)} finished</Text>
                      </View>
                    )}
                  </View>
                </Row>
              );
            })}
          </Panel>
          {editing && (
            <CollectionEditor
              collection={editing === 'new' ? null : editing} parks={d.parks} nextSort={all.reduce((m, c) => Math.max(m, c.sort_order + 1), 0)}
              onClose={() => setEditing(null)} onSaved={() => { setEditing(null); res.reload(); }}
            />
          )}
        </>
      )}
    </AdminScreen>
  );
}

// ── Editor ───────────────────────────────────────────────────────────────────

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <View style={{ flex: 1 }}>
      <Field label={label}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: value }} />
          <Input {...CODE_INPUT} label={label} value={draft ?? value} maxLength={7} style={{ flex: 1 }} onBlur={() => setDraft(null)}
            onChangeText={s => { const v = s.trim(); setDraft(v); if (HEX.test(v)) onChange(v.toUpperCase()); }} />
        </View>
      </Field>
    </View>
  );
}

function CollectionEditor({ collection, parks, nextSort, onClose, onSaved }: {
  collection: CollectionRow | null; parks: ParkChoice[]; nextSort: number; onClose: () => void; onSaved: () => void;
}) {
  const T = useColors();
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState(collection?.name ?? '');
  const [subtitle, setSubtitle] = useState(collection?.subtitle ?? '');
  const [description, setDescription] = useState(collection?.description ?? '');
  const [icon, setIcon] = useState<string>(collection?.icon ?? 'star');
  const [colors, setColors] = useState<[string, string]>([collection?.color_start ?? PRESETS[0][0], collection?.color_end ?? PRESETS[0][1]]);
  const [banner, setBanner] = useState(collection?.banner_image ?? '');
  const [kind, setKind] = useState<CollectionKind>(collection?.kind ?? 'parks');
  const [codes, setCodes] = useState<string[]>(collection?.park_codes ?? []);
  const [season, setSeason] = useState<Season>({ season_start: collection?.season_start ?? null, season_end: collection?.season_end ?? null });
  const [release, setRelease] = useState(() => releaseFrom(collection, 'off'));
  const [sort, setSort] = useState(collection?.sort_order ?? nextSort);
  const form = JSON.stringify([name, subtitle, description, icon, colors, banner, kind, codes, season, release, sort]);
  const [opened] = useState(form);

  const missing = !name.trim() ? 'a name' : !subtitle.trim() ? 'a subtitle' : !description.trim() ? 'a description'
    : kind === 'parks' && release.live !== 'off' && !codes.length ? 'at least one park before it shows'
    : releaseMissing(release);

  const save = async () => {
    const r = await run('save', tok => saveCollection(tok, collection?.id ?? null, {
      name, subtitle, description, icon, color_start: colors[0], color_end: colors[1], banner_image: banner.trim() || null,
      kind, park_codes: kind === 'parks' ? codes : [], sort_order: sort, ...releaseFields(release, collection?.release_at ?? null), ...season,
    }));
    if (r) onSaved();
  };
  const remove = () => confirm(`Delete ${collection!.name}?`, 'It leaves Explore for everyone, and links to it stop working. This can’t be undone.', 'Delete collection', async () => {
    if (await run('delete', tok => deleteCollection(tok, collection!.id))) onSaved();
  });
  const move = (i: number, by: 1 | -1) => setCodes(cs => {
    const next = [...cs];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  const arrow = (i: number, by: 1 | -1, name: string) => {
    const off = by < 0 ? i === 0 : i === codes.length - 1;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Move ${name} ${by < 0 ? 'up' : 'down'}`} disabled={off} onPress={() => move(i, by)} hitSlop={4} style={{ padding: 5, opacity: off ? 0.25 : 1 }}>
        <Ionicons name={by < 0 ? 'arrow-up' : 'arrow-down'} size={18} color={colorStr(C.inkMute)} />
      </Pressable>
    );
  };

  return (
    <EditorSheet
      title={collection ? collection.name : 'New collection'} onClose={onClose} dirty={form !== opened}
      save={{ label: collection ? 'Save' : 'Create', onPress: save, busy: busy === 'save', disabled: !!missing || !!busy }}
    >
      {error ? <Note tone="bad">{error.message}</Note> : missing ? <Note>Needs {missing}.</Note> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Swatch c={{ icon, color_start: colors[0], color_end: colors[1] }} size={76} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.panelTitle}>{name.trim() || 'Collection name'}</Text>
          <Text style={st.rowMeta}>{subtitle.trim() || 'Subtitle'}</Text>
          {collection && <Text style={st.rowMeta}>/collections/{collection.slug} · renaming it doesn’t change the link.</Text>}
        </View>
      </View>
      <Field label="Name"><Input label="Name" value={name} maxLength={100} onChangeText={setName} placeholder="Dark Sky Parks" /></Field>
      <Field label="Subtitle"><Input label="Subtitle" value={subtitle} maxLength={100} onChangeText={setSubtitle} placeholder="Certified dark skies" /></Field>
      <Field label="Description"><Input label="Description" multiline maxLength={500} value={description} onChangeText={setDescription} placeholder="Shown at the top of the collection’s page" /></Field>

      <Field label="Icon">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {ICONS.map(n => isLineIconName(n) && (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={n} accessibilityState={{ checked: icon === n }} onPress={() => setIcon(n)}
              style={{ width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: icon === n ? 2 : 0.5, borderColor: icon === n ? T.primary : C.hairline }}>
              <LineIcon name={n} size={21} color={C.inkSoft} />
            </Pressable>
          ))}
        </View>
      </Field>

      <Field label="Colors">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map(([a, b]) => {
            const on = a === colors[0].toUpperCase() && b === colors[1].toUpperCase();
            return (
              <Pressable key={a} accessibilityRole="radio" accessibilityLabel={`${a} to ${b}`} accessibilityState={{ checked: on }} onPress={() => setColors([a, b])}
                style={{ padding: 3, borderRadius: 24, borderWidth: 2, borderColor: on ? T.primary : 'transparent' }}>
                <LinearGradient colors={[a, b]} style={{ width: 34, height: 34, borderRadius: 17 }} />
              </Pressable>
            );
          })}
        </View>
      </Field>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <ColorField label="Top left" value={colors[0]} onChange={v => setColors(([, b]) => [v, b])} />
        <ColorField label="Bottom right" value={colors[1]} onChange={v => setColors(([a]) => [a, v])} />
      </View>

      <Field label="Banner image" hint="Optional. Without one, the page shows the icon on its colors.">
        <Input {...CODE_INPUT} label="Banner image" keyboardType="url" value={banner} onChangeText={setBanner} placeholder="https://…" />
      </Field>
      {banner.trim().startsWith('https://') && (
        <Image source={{ uri: npsImage(banner.trim()) }} style={{ height: 120, borderRadius: 14, backgroundColor: C.surfaceAlt }} contentFit="cover" />
      )}

      <Field label="Parks">
        <Segments value={kind} options={[{ key: 'parks', label: 'A list of parks' }, { key: 'near_you', label: 'Near you' }]} onChange={setKind} />
      </Field>
      {kind === 'near_you' ? <Note>The phone works out the parks from where the person is, so there’s no list to keep.</Note> : (
        <>
          <ParkSearch parks={parks} chosen={codes} onPick={code => setCodes(cs => [...cs, code])} />
          {codes.length > 0 && (
            <Panel flush>
              {codes.map((code, i) => {
                const p = parks.find(x => x.park_code === code);
                const label = p?.name ?? `${code} (not a park anymore)`;
                return (
                  <Row key={code} first={i === 0} style={{ gap: 6 }}>
                    <Text style={[st.rowMeta, { width: 24, marginTop: 0 }]}>{i + 1}</Text>
                    <Text style={[st.rowText, { flex: 1 }]} numberOfLines={2}>{label}</Text>
                    {arrow(i, -1, label)}
                    {arrow(i, 1, label)}
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} onPress={() => setCodes(cs => cs.filter(c => c !== code))} hitSlop={4} style={{ padding: 5 }}>
                      <Ionicons name="close" size={18} color={colorStr(C.inkMute)} />
                    </Pressable>
                  </Row>
                );
              })}
            </Panel>
          )}
        </>
      )}

      <Field label="Position" hint="Lower shows first."><Stepper label="Position" min={0} max={10000} value={sort} onChange={setSort} /></Field>
      <Field label="When it shows on Explore">
        <ReleaseChoice value={release} onChange={setRelease} text={{
          now: { title: 'Live', note: 'Everyone can see it now.' },
          date: { title: 'On a date', note: 'Hidden until then, then it shows by itself.' },
          off: { title: 'Hidden', note: 'Saved here only. Nobody can see it.' },
        }} />
      </Field>
      {release.live !== 'off' && (
        <>
          <Toggle on={!!season.season_start} label="Only show it for part of the year"
            onChange={on => setSeason(on ? { season_start: '03-01', season_end: '05-31' } : { season_start: null, season_end: null })} />
          {season.season_start && season.season_end && (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
                <MonthDay name="From" value={season.season_start} onChange={v => setSeason(s => ({ ...s, season_start: v }))} />
                <MonthDay name="Through" value={season.season_end} onChange={v => setSeason(s => ({ ...s, season_end: v }))} />
              </View>
              <Note>
                On Explore {monthDay(season.season_start)} through {monthDay(season.season_end)}, every year. {inSeason(season) ? 'Today is in its season.' : 'Today is out of its season.'} The rest of the year it leaves Explore, but shared links to it still open.
              </Note>
            </>
          )}
        </>
      )}
      {collection && <BtnRow><Btn tone="danger" icon="trash-outline" label="Delete collection" busy={busy === 'delete'} disabled={!!busy} onPress={remove} /></BtnRow>}
    </EditorSheet>
  );
}
