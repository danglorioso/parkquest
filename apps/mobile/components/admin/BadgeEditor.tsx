import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {
  BADGE_FAMILIES, BADGE_ICONS, badgeLevel,
  type BadgeColorFamily, type BadgeCondition, type BadgeConditionType, type BadgeLevel, type BadgeParkScope,
} from '@parkquest/types';
import { Text } from '@/components/Text';
import { BadgePatch } from '@/components/BadgePatch';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { fmt, st } from '@/components/admin/AdminKit';
import {
  Btn, BtnRow, EditorSheet, Field, Input, Note, ParkSearch, ReleaseChoice, RemovableChips, Select, Stepper, Toggle,
  confirm, releaseFields, releaseFrom, releaseMissing, sentenceList, useAdminAction,
} from '@/components/admin/AdminForm';
import { deleteBadge, saveBadge } from '@/lib/adminEdit';
import type { AdminBadge } from '@/lib/adminPages';

// The badge editor, like the web's (apps/web/src/app/admin/badges): what it's
// called, how it's earned, how it looks, and when it goes live. The tier and
// emoji are kept for older app versions: the tier follows the level, and a new
// badge's emoji is a plain medal.

type Option = { key: string; label: string };
type Choices = { parks: { park_code: string; name: string }[]; collections: { slug: string; name: string }[] };

export const FAMILY_LABEL: Record<BadgeColorFamily, string> = {
  forest: 'Forest', canyon: 'Canyon', glacier: 'Glacier', gold: 'Gold', ember: 'Ember', legend: 'Legend',
};
const FAMILIES = Object.keys(BADGE_FAMILIES) as BadgeColorFamily[];
const LEVELS: { level: BadgeLevel; label: string; note: string }[] = [
  { level: 1, label: 'Simple', note: 'Easy to earn' },
  { level: 2, label: 'Stitched', note: 'Takes some work' },
  { level: 3, label: 'Foil rim', note: 'The hardest ones' },
];

/** The tier older app versions show: unchanged if it already implies this level. */
const tierFor = (level: BadgeLevel, current: string) =>
  badgeLevel(current, null) === level ? current : level === 3 ? 'legendary' : level === 2 ? 'gold' : 'bronze';

// ── Rules ────────────────────────────────────────────────────────────────────

const RULES: { key: BadgeConditionType; label: string; group: string }[] = [
  { group: 'Parks', key: 'parks_visited', label: 'Visit a number of parks' },
  { group: 'Parks', key: 'all_parks_visited', label: 'Visit every park of a type' },
  { group: 'Parks', key: 'specific_parks', label: 'Visit parks I choose' },
  { group: 'Parks', key: 'completed_collection', label: 'Finish a collection' },
  { group: 'Parks', key: 'states_visited', label: 'Visit a number of states' },
  { group: 'Dates', key: 'visit_on_date', label: 'Visit on a date' },
  { group: 'Dates', key: 'parks_in_one_day', label: 'Visit parks in one day' },
  { group: 'Dates', key: 'parks_in_year', label: 'Visit parks in one year' },
  { group: 'Dates', key: 'seasons_visited', label: 'Visit in different seasons' },
  { group: 'Trips', key: 'total_visits', label: 'Log a number of trips' },
  { group: 'Trips', key: 'visits_in_year', label: 'Log trips in one year' },
  { group: 'Trips', key: 'visits_to_single_park', label: 'Go back to the same park' },
  { group: 'Planning', key: 'bucket_list_count', label: 'Fill the bucket list' },
];

const SCOPES: { key: BadgeParkScope; label: string }[] = [
  { key: 'national_park', label: 'National Parks' },
  { key: 'monument', label: 'National Monuments' },
  { key: 'historic_site', label: 'National Historic Sites' },
  { key: 'historic_park', label: 'National Historical Parks' },
  { key: 'seashore', label: 'National Seashores' },
  { key: 'recreation_area', label: 'National Recreation Areas' },
  { key: 'preserve', label: 'National Preserves' },
  { key: 'all', label: 'Parks of any type' },
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function ruleMissing(c: BadgeCondition): string | null {
  if (c.type === 'specific_parks' && !c.parkCodes?.length) return 'at least one park in its rule';
  if (c.type === 'completed_collection' && !c.collectionSlug) return 'a collection in its rule';
  return null;
}

function newRule(type: BadgeConditionType, current: BadgeCondition, collections: Choices['collections']): BadgeCondition {
  switch (type) {
    case 'specific_parks':       return { type, parkCodes: [], mode: 'all' };
    case 'all_parks_visited':    return { type };
    case 'completed_collection': return { type, collectionSlug: collections[0]?.slug };
    case 'parks_in_one_day':     return { type, count: 2 };
    case 'seasons_visited':      return { type, count: 4 };
    case 'visit_on_date':        return { type, month: 1, day: 1, count: 1 };
    default:                     return { type, count: Math.max(current.count ?? 1, 1) };
  }
}

const Words = ({ children }: { children: React.ReactNode }) => <Text style={st.rowText}>{children}</Text>;

function RuleFields({ rule: c, choices, onChange }: { rule: BadgeCondition; choices: Choices; onChange: (c: BadgeCondition) => void }) {
  const n = c.count ?? 1;
  const codes = c.parkCodes ?? [];
  const count = (label: string, min = 1, max?: number) =>
    <Stepper label={label} min={min} max={max} value={c.count ?? min} onChange={v => onChange({ ...c, count: v })} />;
  const scope = <Select label="Type of park" value={c.scope ?? 'national_park'} options={SCOPES} onChange={v => onChange({ ...c, scope: v })} />;

  switch (c.type) {
    case 'parks_visited': return <>{count('Parks')}{scope}</>;
    case 'all_parks_visited': return scope;
    case 'states_visited': return <>{count('States')}<Words>{n === 1 ? 'state' : 'different states'}</Words></>;
    case 'bucket_list_count': return <>{count('Parks')}<Words>{n === 1 ? 'park' : 'parks'} on the bucket list</Words></>;
    case 'total_visits': return <>{count('Trips')}<Words>{n === 1 ? 'trip' : 'trips'}, to any parks</Words></>;
    case 'visits_to_single_park': return <>{count('Trips')}<Words>{n === 1 ? 'trip' : 'trips'} to one park</Words></>;
    case 'visits_in_year': return <>{count('Trips')}<Words>{n === 1 ? 'trip' : 'trips'} in a calendar year</Words></>;
    case 'parks_in_one_day': return <>{count('Parks', 2)}<Words>different parks on the same day</Words></>;
    case 'parks_in_year': return (
      <>
        {count('Parks')}<Words>different {n === 1 ? 'park' : 'parks'} in a calendar year</Words>
        <View style={{ width: '100%' }}><Toggle on={c.sameState === true} label="All in one state" onChange={on => onChange({ ...c, sameState: on || undefined })} /></View>
      </>
    );
    case 'seasons_visited': return (
      <>
        {count('Seasons', 1, 4)}<Words>of the 4 seasons</Words>
        <View style={{ width: '100%' }}><Toggle on={c.samePark === true} label="All at the same park" onChange={on => onChange({ ...c, samePark: on || undefined })} /></View>
      </>
    );
    case 'visit_on_date': return (
      <>
        <Select label="Month" value={c.month ?? 1} options={MONTHS.map((label, i) => ({ key: i + 1, label }))}
          onChange={month => onChange({ ...c, month, day: c.day ? Math.min(c.day, DAYS_IN_MONTH[month - 1]) : undefined })} />
        <Select label="Day" value={c.day ?? 0} onChange={d => onChange({ ...c, day: d || undefined })}
          options={[{ key: 0, label: 'any day' }, ...Array.from({ length: DAYS_IN_MONTH[(c.month ?? 1) - 1] }, (_, i) => ({ key: i + 1, label: String(i + 1) }))]} />
        <Words>in</Words>{count('Years')}<Words>{n === 1 ? 'year' : 'different years'}</Words>
      </>
    );
    case 'completed_collection': return (
      <Select label="Collection" placeholder="Pick a collection" value={c.collectionSlug ?? null} onChange={v => onChange({ ...c, collectionSlug: v })}
        options={choices.collections.map(x => ({ key: x.slug, label: x.name }))} />
    );
    case 'specific_parks': return (
      <View style={{ width: '100%', gap: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <Select label="How many of the parks" value={c.mode ?? 'all'} options={[{ key: 'all', label: 'All of these parks' }, { key: 'any', label: 'Some of these parks' }]}
            onChange={mode => onChange({ ...c, mode, count: mode === 'any' ? Math.max(1, Math.min(n, codes.length)) : undefined })} />
          {c.mode === 'any' && <>{count('Parks', 1, Math.max(codes.length, 1))}<Words>of {codes.length}</Words></>}
        </View>
        <ParkSearch parks={choices.parks} chosen={codes} placeholder="Add a park by name or code" onPick={code => onChange({ ...c, parkCodes: [...codes, code] })} />
        <RemovableChips
          items={codes.map((code): Option => ({ key: code, label: choices.parks.find(p => p.park_code === code)?.name ?? `${code} (not a park anymore)` }))}
          onRemove={code => {
            const left = codes.filter(x => x !== code);
            onChange({ ...c, parkCodes: left, ...(c.mode === 'any' ? { count: Math.max(1, Math.min(n, left.length)) } : {}) });
          }} />
      </View>
    );
  }
}

// ── Editor ───────────────────────────────────────────────────────────────────

function Glyph({ name }: { name: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={C.inkSoft} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {BADGE_ICONS[name]?.map((p, i) => (typeof p === 'string' ? <Path key={i} d={p} /> : <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} />))}
    </Svg>
  );
}

export function BadgeEditor({ badge, choices, onClose, onSaved }: { badge: AdminBadge | null; choices: Choices; onClose: () => void; onSaved: () => void }) {
  const T = useColors();
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState(badge?.name ?? '');
  const [description, setDescription] = useState(badge?.description ?? '');
  const [icon, setIcon] = useState<string | null>(badge?.icon ?? null);
  const [level, setLevel] = useState<BadgeLevel>(badgeLevel(badge?.tier ?? 'bronze', badge));
  const [family, setFamily] = useState<BadgeColorFamily>(badge?.color_family ?? 'forest');
  const [rules, setRules] = useState<BadgeCondition[]>(badge?.conditions ?? [{ type: 'parks_visited', count: 5 }]);
  const [release, setRelease] = useState(() => releaseFrom(badge, 'now'));
  const form = JSON.stringify([name, description, icon, level, family, rules, release]);
  const [opened] = useState(form);

  const tier = tierFor(level, badge?.tier ?? 'bronze');
  const emoji = badge?.emoji ?? '🏅';
  const missing = [
    !name.trim() && 'a name', !description.trim() && 'a description', ...rules.map(ruleMissing), !badge && !icon && 'an icon', releaseMissing(release),
  ].filter((m): m is string => !!m);

  const save = async () => {
    const r = await run('save', tok => saveBadge(tok, badge?.id ?? null, {
      name, description, icon, level, color_family: family, conditions: rules, ...releaseFields(release, badge?.release_at ?? null),
      tier, colors: badge?.colors ?? null, ...(badge ? { emoji } : {}),
    }));
    if (r) onSaved();
  };
  const remove = () => confirm(
    `Delete ${badge!.name}?`,
    `This removes it and its share posts from ${fmt(badge!.earned)} ${badge!.earned === 1 ? 'person' : 'people'}. It can’t be undone.`,
    'Delete badge',
    async () => { if (await run('delete', tok => deleteBadge(tok, badge!.id))) onSaved(); },
  );
  const ring = (on: boolean) => ({ backgroundColor: C.surface, borderWidth: on ? 2 : 0.5, borderColor: on ? T.primary : C.hairline });

  return (
    <EditorSheet
      title={badge?.name ?? 'New badge'} onClose={onClose} dirty={form !== opened}
      save={{ label: badge ? 'Save' : release.live === 'date' ? 'Schedule' : 'Create', onPress: save, busy: busy === 'save', disabled: missing.length > 0 || !!busy }}
    >
      {error ? <Note tone="bad">{error.message}</Note> : missing.length ? <Note>Still needs {sentenceList(missing)}.</Note> : null}
      <View style={{ alignItems: 'center', gap: 6 }}>
        <BadgePatch emoji={emoji} tier={tier} design={{ level, color_family: family, icon }} earned size={130} />
        <Note>{badge?.earned ? `${fmt(badge.earned)} ${badge.earned === 1 ? 'person has' : 'people have'} it.` : 'People get it automatically once they’ve done what it asks.'}</Note>
      </View>
      <Field label="Name"><Input label="Name" value={name} maxLength={100} onChangeText={setName} placeholder="Desert Rat" /></Field>
      <Field label="Description" hint="One short line. People see it under the name.">
        <Input label="Description" value={description} onChangeText={setDescription} placeholder="Visited 5 desert parks" />
      </Field>

      <Text style={st.sectionTitle}>How to earn it</Text>
      {rules.map((c, i) => (
        <View key={i} style={{ gap: 10 }}>
          {i > 0 && <Text style={st.person}>and also</Text>}
          <View style={{ gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.surfaceAlt }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Select label="Rule" value={c.type} options={RULES} onChange={type => setRules(rs => rs.map((x, j) => (j === i ? newRule(type, c, choices.collections) : x)))} />
              </View>
              {rules.length > 1 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Remove this rule" hitSlop={8} onPress={() => setRules(rs => rs.filter((_, j) => j !== i))}>
                  <Ionicons name="close" size={20} color={colorStr(C.inkMute)} />
                </Pressable>
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <RuleFields rule={c} choices={choices} onChange={next => setRules(rs => rs.map((x, j) => (j === i ? next : x)))} />
            </View>
          </View>
        </View>
      ))}
      <BtnRow><Btn icon="add" label="Add another rule" onPress={() => setRules(rs => [...rs, { type: 'parks_visited', count: 1 }])} /></BtnRow>

      <Text style={st.sectionTitle}>Look</Text>
      <Field label="Icon" hint={icon ? `Picked: ${icon.replace(/_/g, ' ')}` : badge ? `Nothing picked, so the patch shows its emoji (${badge.emoji}).` : 'Pick one.'}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Object.keys(BADGE_ICONS).map(n => (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={n.replace(/_/g, ' ')} accessibilityState={{ checked: icon === n }} onPress={() => setIcon(n)}
              style={[{ width: 46, height: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, ring(icon === n)]}>
              <Glyph name={n} />
            </Pressable>
          ))}
        </View>
      </Field>
      <Field label="Color">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FAMILIES.map(x => (
            <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: family === x }} onPress={() => setFamily(x)}
              style={[{ flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: 12 }, ring(family === x)]}>
              <LinearGradient colors={BADGE_FAMILIES[x]} style={{ width: 28, height: 28, borderRadius: 14 }} />
              <Text style={st.chipText}>{FAMILY_LABEL[x]}</Text>
            </Pressable>
          ))}
        </View>
      </Field>
      <Field label="Finish">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {LEVELS.map(l => (
            <Pressable key={l.level} accessibilityRole="radio" accessibilityState={{ checked: level === l.level }} onPress={() => setLevel(l.level)}
              style={[{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 12 }, ring(level === l.level)]}>
              <BadgePatch emoji={emoji} tier={tierFor(l.level, 'bronze')} design={{ level: l.level, color_family: family, icon }} earned size={62} />
              <Text style={st.chipText}>{l.label}</Text>
              <Text style={[st.compareMute, { textAlign: 'center' }]}>{l.note}</Text>
            </Pressable>
          ))}
        </View>
      </Field>

      <Text style={st.sectionTitle}>When it goes live</Text>
      <ReleaseChoice value={release} onChange={setRelease} text={{
        now: { title: 'Live', note: 'Everyone can see it and earn it now.' },
        date: { title: 'On a date', note: 'Hidden until then, then it goes live by itself.' },
        off: { title: 'Off', note: badge?.earned ? 'Nobody new can earn it. People who have it keep it.' : 'Saved here only. Nobody can earn it.' },
      }} />
      {release.live !== 'off' && <Note>People who already qualify get it the next time they open the app{release.live === 'date' ? ' after that' : ''}.</Note>}
      {badge && <BtnRow><Btn tone="danger" icon="trash-outline" label="Delete badge" busy={busy === 'delete'} disabled={!!busy} onPress={remove} /></BtnRow>}
    </EditorSheet>
  );
}
