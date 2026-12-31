'use client';

import { useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import type { BadgeCondition, BadgeConditionType, BadgeParkScope } from '@parkquest/types';

// The pieces of the badge editor's "How to earn it" step: one rule, written
// as a sentence with its numbers and choices as fields.

export interface ParkOption { park_code: string; name: string }
export interface CollectionOption { slug: string; name: string }

export const fieldStyle: React.CSSProperties = {
  borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', padding: '9px 12px',
  fontSize: 14, color: 'var(--ink)',
};
const words: React.CSSProperties = { fontSize: 14, color: 'var(--ink-soft)' };

const RULE_GROUPS: { label: string; rules: [BadgeConditionType, string][] }[] = [
  { label: 'Parks', rules: [
    ['parks_visited', 'Visit a number of parks'],
    ['all_parks_visited', 'Visit every park of a type'],
    ['specific_parks', 'Visit parks I choose'],
    ['completed_collection', 'Finish a collection'],
    ['states_visited', 'Visit a number of states'],
  ] },
  { label: 'Dates', rules: [
    ['visit_on_date', 'Visit on a date'],
    ['parks_in_one_day', 'Visit parks in one day'],
    ['parks_in_year', 'Visit parks in one year'],
    ['seasons_visited', 'Visit in different seasons'],
  ] },
  { label: 'Trips', rules: [
    ['total_visits', 'Log a number of trips'],
    ['visits_in_year', 'Log trips in one year'],
    ['visits_to_single_park', 'Go back to the same park'],
  ] },
  { label: 'Planning', rules: [
    ['bucket_list_count', 'Fill the bucket list'],
  ] },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// 'national_park' is the curated list, not "any area the NPS operates". That's
// 'all', worded so it can't be mistaken for "all National Parks".
const SCOPE_LABELS: Record<BadgeParkScope, string> = {
  national_park: 'National Parks',
  monument: 'National Monuments',
  historic_site: 'National Historic Sites',
  historic_park: 'National Historical Parks',
  seashore: 'National Seashores',
  recreation_area: 'National Recreation Areas',
  preserve: 'National Preserves',
  all: 'parks of any type',
};

/** What a rule still needs before the badge can be saved, or null. */
export function ruleMissing(c: BadgeCondition): string | null {
  if (c.type === 'specific_parks' && !c.parkCodes?.length) return 'at least one park in its rule';
  if (c.type === 'completed_collection' && !c.collectionSlug) return 'a collection in its rule';
  return null;
}

function newRule(type: BadgeConditionType, current: BadgeCondition, collections: CollectionOption[]): BadgeCondition {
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

/** A number with − and + buttons. Typing can pass through empty; leaving the
    field puts back a number that's allowed. */
function Stepper({ value, min = 1, max = 9999, label, onChange }: { value: number; min?: number; max?: number; label: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const btn = (off: boolean): React.CSSProperties => ({
    display: 'grid', placeItems: 'center', width: 34, border: 'none', background: 'transparent', color: 'var(--ink-soft)',
    cursor: off ? 'default' : 'pointer', opacity: off ? 0.35 : 1,
  });
  return (
    <span style={{ ...fieldStyle, display: 'inline-flex', alignItems: 'stretch', padding: 0, height: 38 }}>
      <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => { setDraft(null); onChange(clamp(value - 1)); }} style={btn(value <= min)}><Minus style={{ width: 14, height: 14 }} /></button>
      <input
        inputMode="numeric" aria-label={label} value={draft ?? String(value)}
        onChange={e => {
          const t = e.target.value.replace(/\D/g, '');
          setDraft(t);
          const n = Number(t);
          if (t && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => { if (draft) onChange(clamp(Number(draft))); setDraft(null); }}
        style={{ width: 40, border: 'none', background: 'transparent', textAlign: 'center', fontSize: 15, fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}
      />
      <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => { setDraft(null); onChange(clamp(value + 1)); }} style={btn(value >= max)}><Plus style={{ width: 14, height: 14 }} /></button>
    </span>
  );
}

function Select({ value, label, onChange, children }: { value: string | number; label: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} style={{ ...fieldStyle, height: 38, padding: '0 10px', maxWidth: '100%', cursor: 'pointer' }}>
      {children}
    </select>
  );
}

function Check({ on, text, onChange }: { on: boolean; text: string; onChange: (on: boolean) => void }) {
  return (
    <label style={{ ...words, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
      <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /> {text}
    </label>
  );
}

function ParkPicker({ codes, parks, onChange }: { codes: string[]; parks: ParkOption[]; onChange: (codes: string[]) => void }) {
  const [query, setQuery] = useState('');
  const byCode = useMemo(() => new Map(parks.map(p => [p.park_code, p.name])), [parks]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return parks.filter(p => !codes.includes(p.park_code) && (p.name.toLowerCase().includes(q) || p.park_code === q)).slice(0, 6);
  }, [query, parks, codes]);
  const add = (code: string) => { onChange([...codes, code]); setQuery(''); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ position: 'relative' }}>
        <Search style={{ position: 'absolute', left: 11, top: 12, width: 14, height: 14, color: 'var(--ink-mute)' }} />
        <input style={{ ...fieldStyle, width: '100%', paddingLeft: 32 }} value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); add(matches[0].park_code); } }}
          placeholder="Add a park by name or code" aria-label="Add a park" />
      </div>
      {query.trim() && (
        <div style={{ borderRadius: 12, border: '0.5px solid var(--hairline)', background: 'var(--surface)', padding: 4 }}>
          {matches.length === 0 && <p style={{ margin: 0, padding: '7px 9px', fontSize: 13.5, color: 'var(--ink-mute)' }}>No parks match.</p>}
          {matches.map(p => (
            <button key={p.park_code} type="button" onClick={() => add(p.park_code)} className="pq-admin-row"
              style={{ display: 'block', width: '100%', padding: '8px 9px', borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontSize: 14, color: 'var(--ink)' }}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      {codes.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {codes.map(code => (
            <span key={code} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 6px 5px 11px', borderRadius: 99, background: 'var(--surface)', border: '0.5px solid var(--hairline)', fontSize: 13, color: 'var(--ink)' }}>
              {byCode.get(code) ?? `${code} (not a park anymore)`}
              <button type="button" onClick={() => onChange(codes.filter(c => c !== code))} aria-label={`Remove ${byCode.get(code) ?? code}`}
                style={{ display: 'grid', placeItems: 'center', width: 20, height: 20, borderRadius: 99, border: 'none', background: 'transparent', color: 'var(--ink-mute)', cursor: 'pointer' }}>
                <X style={{ width: 13, height: 13 }} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function RuleEditor({ rule: c, parks, collections, onChange, onRemove }: {
  rule: BadgeCondition;
  parks: ParkOption[];
  collections: CollectionOption[];
  onChange: (c: BadgeCondition) => void;
  /** Left out when it's the only rule. */
  onRemove?: () => void;
}) {
  const codes = c.parkCodes ?? [];
  const count = (label: string, min = 1, max?: number) => (
    <Stepper label={label} min={min} max={max} value={c.count ?? min} onChange={n => onChange({ ...c, count: n })} />
  );
  const scope = (
    <Select label="Type of park" value={c.scope ?? 'national_park'} onChange={v => onChange({ ...c, scope: v as BadgeParkScope })}>
      {(Object.keys(SCOPE_LABELS) as BadgeParkScope[]).map(s => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
    </Select>
  );
  const n = c.count ?? 1;

  const fields: Record<BadgeConditionType, React.ReactNode> = {
    parks_visited: <>{count('Parks')}{scope}</>,
    all_parks_visited: scope,
    states_visited: <>{count('States')}<span style={words}>{n === 1 ? 'state' : 'different states'}</span></>,
    bucket_list_count: <>{count('Parks')}<span style={words}>{n === 1 ? 'park' : 'parks'} on the bucket list</span></>,
    total_visits: <>{count('Trips')}<span style={words}>{n === 1 ? 'trip' : 'trips'}, to any parks</span></>,
    visits_to_single_park: <>{count('Trips')}<span style={words}>{n === 1 ? 'trip' : 'trips'} to one park</span></>,
    visits_in_year: <>{count('Trips')}<span style={words}>{n === 1 ? 'trip' : 'trips'} in a calendar year</span></>,
    parks_in_year: <>
      {count('Parks')}<span style={words}>different {n === 1 ? 'park' : 'parks'} in a calendar year</span>
      <Check on={c.sameState === true} text="All in one state" onChange={on => onChange({ ...c, sameState: on || undefined })} />
    </>,
    parks_in_one_day: <>{count('Parks', 2)}<span style={words}>different parks on the same day</span></>,
    seasons_visited: <>
      {count('Seasons', 1, 4)}<span style={words}>of the 4 seasons</span>
      <Check on={c.samePark === true} text="All at the same park" onChange={on => onChange({ ...c, samePark: on || undefined })} />
    </>,
    visit_on_date: <>
      <Select label="Month" value={c.month ?? 1} onChange={v => {
        const month = Number(v);
        onChange({ ...c, month, day: c.day ? Math.min(c.day, DAYS_IN_MONTH[month - 1]) : undefined });
      }}>
        {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </Select>
      <Select label="Day" value={c.day ?? ''} onChange={v => onChange({ ...c, day: v ? Number(v) : undefined })}>
        <option value="">any day</option>
        {Array.from({ length: DAYS_IN_MONTH[(c.month ?? 1) - 1] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </Select>
      <span style={words}>in</span>{count('Years')}<span style={words}>{n === 1 ? 'year' : 'different years'}</span>
    </>,
    specific_parks: <>
      <Select label="How many of the parks" value={c.mode ?? 'all'} onChange={v => onChange({ ...c, mode: v as 'all' | 'any', count: v === 'any' ? Math.max(1, Math.min(c.count ?? 1, codes.length)) : undefined })}>
        <option value="all">All of these parks</option>
        <option value="any">Some of these parks</option>
      </Select>
      {c.mode === 'any' && <>{count('Parks', 1, Math.max(codes.length, 1))}<span style={words}>of {codes.length}</span></>}
    </>,
    completed_collection: (
      <Select label="Collection" value={c.collectionSlug ?? ''} onChange={v => onChange({ ...c, collectionSlug: v })}>
        {!c.collectionSlug && <option value="">Pick a collection</option>}
        {collections.map(x => <option key={x.slug} value={x.slug}>{x.name}</option>)}
      </Select>
    ),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 14, background: 'var(--surface-alt)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <select aria-label="Rule" value={c.type} onChange={e => onChange(newRule(e.target.value as BadgeConditionType, c, collections))}
          style={{ ...fieldStyle, flex: 1, minWidth: 0, height: 40, padding: '0 10px', fontWeight: 650, cursor: 'pointer' }}>
          {RULE_GROUPS.map(g => (
            <optgroup key={g.label} label={g.label}>
              {g.rules.map(([t, text]) => <option key={t} value={t}>{text}</option>)}
            </optgroup>
          ))}
        </select>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label="Remove this rule" title="Remove this rule"
            style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: 9, border: 'none', background: 'transparent', color: 'var(--ink-mute)', cursor: 'pointer' }}>
            <X style={{ width: 16, height: 16 }} />
          </button>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 10px' }}>{fields[c.type]}</div>
      {c.type === 'specific_parks' && (
        <ParkPicker codes={codes} parks={parks}
          onChange={parkCodes => onChange({ ...c, parkCodes, ...(c.mode === 'any' ? { count: Math.max(1, Math.min(c.count ?? 1, parkCodes.length)) } : {}) })} />
      )}
    </div>
  );
}
