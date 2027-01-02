'use client';

import { useEffect, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { BROADCAST_PAGES, broadcastLinkLabel, broadcastParkCode, broadcastParkUrl } from '@parkquest/types';
import { CalendarClock, Search, X, Send } from 'lucide-react';
import { AdminPageHeader, Panel, fmt, dayLabel, etTime } from '@/components/admin/kit';
import { releaseDate, releaseText } from '@/components/admin/ReleaseChoice';
import type { ScheduledBroadcast } from '@/lib/scheduledBroadcasts';

// v2.1 redesign admin Broadcast (session 43): the composer beside a live
// iPhone lock-screen preview, an audience estimate that follows the audience
// ("88 in-app · 54 push"), Send to myself first, and history with how many
// people read each one. Every send is a push plus an in-app notification.
// It can also go out later (lib/scheduledBroadcasts.ts; Dan, Dec 31, 2026).

interface ParkOption { park_code: string; name: string }
interface Broadcast { message: string; title: string | null; audience_label: string | null; sent_at: string; recipient_count: number; read_count?: number }
interface RecipientPreview { clerk_user_id: string; username: string | null; display_name: string | null; avatar_url: string | null }
type Audience = 'all' | 'segment' | 'users';

const field: React.CSSProperties = {
  width: '100%', borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', padding: '9px 12px',
  fontSize: 14, color: 'var(--ink)', outline: 'none',
};
const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 650, color: 'var(--ink-soft)', marginBottom: 6 };
const btn = (kind: 'primary' | 'plain' | 'danger' = 'plain'): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10, fontSize: 14, fontWeight: 650, cursor: 'pointer',
  border: kind === 'plain' ? '0.5px solid var(--hairline)' : 'none',
  background: kind === 'primary' ? 'var(--primary)' : kind === 'danger' ? 'var(--destructive)' : 'var(--surface)',
  color: kind === 'plain' ? 'var(--ink-soft)' : '#fff',
});

const AUDIENCES: { key: Audience; label: string }[] = [
  { key: 'all', label: 'Everyone' },
  { key: 'segment', label: 'By visits' },
  { key: 'users', label: 'Specific people' },
];

const pad = (n: number) => String(n).padStart(2, '0');
/** A date as this browser's day and time fields. */
const fieldsFor = (d: Date) => ({ day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` });

function LockScreen({ title, message }: { title: string; message: string }) {
  // Set after mount, so the server and browser never render different minutes.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const time = now ? now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).replace(/\s?[AP]M$/, '') : ' ';
  const date = now ? now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/New_York' }) : ' ';
  return (
    <div aria-label="Lock screen preview" style={{ width: 280, maxWidth: '100%', margin: '0 auto', aspectRatio: '9 / 19.5', borderRadius: 44, padding: 10, background: '#111', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
      <div style={{ position: 'relative', height: '100%', borderRadius: 35, overflow: 'hidden', background: 'linear-gradient(170deg, #2F5A45 0%, #1F3D2E 48%, #13261C 100%)', color: '#fff' }}>
        <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', width: 92, height: 26, borderRadius: 99, background: '#000' }} />
        <div style={{ textAlign: 'center', marginTop: 58 }}>
          <div style={{ fontSize: 14, fontWeight: 600, opacity: 0.85 }}>{date}</div>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.05, letterSpacing: '-0.02em' }}>{time}</div>
        </div>
        <div style={{ position: 'absolute', left: 10, right: 10, bottom: 92, borderRadius: 20, padding: '10px 12px', background: 'rgba(245,245,245,0.78)', backdropFilter: 'blur(20px)', color: '#111', display: 'flex', gap: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/email/app-icon.png" alt="" style={{ width: 34, height: 34, borderRadius: 8, flexShrink: 0 }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title.trim() || 'ParkQuest'}</span>
              <span style={{ fontSize: 11.5, color: 'rgba(0,0,0,0.5)' }}>now</span>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflowWrap: 'anywhere' }}>
              {message.trim() || <span style={{ color: 'rgba(0,0,0,0.4)' }}>Your message shows here</span>}
            </div>
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', width: 110, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.85)' }} />
      </div>
    </div>
  );
}

export default function BroadcastPage() {
  const { user } = useUser();
  const [title, setTitle] = useState('ParkQuest');
  const [message, setMessage] = useState('');
  // What tapping it opens: '' for only the app, 'park' until a park is picked.
  const [url, setUrl] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [minVisitsOn, setMinVisitsOn] = useState(false);
  const [minVisits, setMinVisits] = useState(3);
  const [parkOn, setParkOn] = useState(false);
  const [parkCode, setParkCode] = useState('');
  const [parks, setParks] = useState<ParkOption[]>([]);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState<RecipientPreview[]>([]);
  const [selected, setSelected] = useState<Map<string, RecipientPreview>>(new Map());
  const [estimate, setEstimate] = useState<{ key: string; count: number; push: number } | null>(null);
  const [armed, setArmed] = useState(false);
  const [sending, setSending] = useState<'me' | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [history, setHistory] = useState<Broadcast[] | null>(null);
  const [historyTick, setHistoryTick] = useState(0);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState({ day: '', time: '09:00' });
  const [scheduled, setScheduled] = useState<ScheduledBroadcast[] | null>(null);
  const [scheduledError, setScheduledError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/admin/parks?sort=name&dir=asc').then(r => r.json()).then(d => setParks(d.parks ?? [])).catch(() => {});
  }, []);
  useEffect(() => {
    fetch('/api/admin/notifications').then(r => r.json()).then(d => setHistory(d.broadcasts ?? [])).catch(() => setHistory([]));
    fetch('/api/admin/notifications/scheduled')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(d => { setScheduled(d.scheduled); setScheduledError(null); })
      .catch(() => setScheduledError('Couldn’t load the scheduled ones. Reload to try again.'));
  }, [historyTick]);

  useEffect(() => {
    if (audience !== 'users') return;
    const t = setTimeout(() => {
      fetch(`/api/admin/notifications/recipients?q=${encodeURIComponent(pickerQuery)}`)
        .then(r => r.json()).then(d => setPickerResults(d.users ?? [])).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [audience, pickerQuery]);

  const filters = [
    ...(audience === 'segment' && minVisitsOn ? [{ type: 'min_visits', value: minVisits }] : []),
    ...(audience === 'segment' && parkOn && parkCode ? [{ type: 'visited_park', park_code: parkCode }] : []),
  ];
  const audienceLabel = audience === 'all' ? 'All users'
    : audience === 'users' ? `${selected.size} hand-picked user${selected.size === 1 ? '' : 's'}`
    : filters.length === 0 ? 'Segment'
    : filters.map(f => f.type === 'min_visits' ? `≥${f.value} visits` : `Visited ${parks.find(p => p.park_code === f.park_code)?.name ?? f.park_code}`).join(' & ');
  const userIds = audience === 'users' ? [...selected.keys()] : [];
  const ready = audience === 'all' || (audience === 'users' ? selected.size > 0 : filters.length > 0);
  // The estimate is keyed on the audience, so a stale count never sits beside a different audience.
  const audienceKey = JSON.stringify([audience, filters, userIds]);
  const current = estimate?.key === audienceKey ? estimate : null;

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const t = setTimeout(() => {
      fetch('/api/admin/notifications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audience, audience_label: audienceLabel, filters, user_ids: userIds, dry_run: true }),
      })
        .then(r => r.json())
        .then(d => { if (alive && typeof d.recipient_count === 'number') setEstimate({ key: audienceKey, count: d.recipient_count, push: d.push_count ?? 0 }); })
        .catch(() => {});
    }, 300);
    return () => { alive = false; clearTimeout(t); };
    // audienceKey stands for audience, filters and userIds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, ready]);

  const onPark = url === 'park' || broadcastParkCode(url) !== null;
  const parkNameOf = (u: string) => parks.find(p => p.park_code === broadcastParkCode(u))?.name;
  const sendAt = releaseDate(when);
  const whenText = releaseText({ live: 'date', ...when });

  const send = async (toMe: boolean) => {
    if (!message.trim() || sending) return;
    if (url === 'park') { setError('Pick the park it opens first.'); return; }
    if (!toMe && later && !sendAt) { setError('Pick a date first.'); return; }
    if (!toMe && !armed) { setArmed(true); setTimeout(() => setArmed(false), 5000); return; }
    if (toMe && !user?.id) return;
    setArmed(false);
    setSending(toMe ? 'me' : 'all');
    setError(null);
    setSent(null);
    try {
      const res = await fetch(!toMe && later ? '/api/admin/notifications/scheduled' : '/api/admin/notifications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toMe
          ? { title: title.trim() || undefined, message: message.trim(), url: url || undefined, audience: 'users', audience_label: 'Test to myself', user_ids: [user!.id], dry_run: false }
          : { title: title.trim() || undefined, message: message.trim(), url: url || undefined, audience, audience_label: audienceLabel, filters, user_ids: userIds, ...(later ? { send_at: sendAt!.toISOString() } : { dry_run: false }) }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Couldn’t send'); return; }
      if (toMe) setSent(data.recipient_count ? 'Sent to you. Check your phone.' : 'Your account has no profile here, so nothing was sent.');
      else {
        setSent(later ? `Scheduled for ${whenText}, your time.` : `Sent to ${fmt(data.recipient_count)} ${data.recipient_count === 1 ? 'person' : 'people'}.`);
        setLater(false);
        setMessage('');
        setUrl('');
        setSelected(new Map());
      }
      setHistoryTick(t => t + 1);
    } catch {
      setError('Couldn’t reach the server. Check Scheduled and Sent below before trying again.');
      setHistoryTick(t => t + 1);
    } finally {
      setSending(null);
    }
  };

  // Editing takes it off the schedule and puts it back in the form.
  const remove = async (b: ScheduledBroadcast, edit: boolean) => {
    if (removing != null) return;
    if (!edit && !window.confirm(`Cancel “${b.title}”? It won’t be sent.`)) return;
    if (edit && message.trim() && !window.confirm('Replace what you’ve written with this one?')) return;
    setRemoving(b.id);
    setError(null);
    setSent(null);
    try {
      const res = await fetch(`/api/admin/notifications/scheduled?id=${b.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        setScheduledError(d?.error ?? 'Couldn’t cancel it.');
        return;
      }
      setScheduled(list => list?.filter(x => x.id !== b.id) ?? null);
      setScheduledError(null);
      if (!edit) return;
      const visits = b.filters.find(f => f.type === 'min_visits');
      const park = b.filters.find(f => f.type === 'visited_park');
      setTitle(b.title);
      setMessage(b.message);
      setUrl(b.url ?? '');
      setAudience(b.audience);
      setMinVisitsOn(!!visits);
      if (visits) setMinVisits(visits.value);
      setParkOn(!!park);
      setParkCode(park?.park_code ?? '');
      setSelected(new Map(b.people.map(p => [p.clerk_user_id, p])));
      setLater(true);
      setWhen(fieldsFor(new Date(b.send_at)));
      setArmed(false);
      setSent('Taken off the schedule. It won’t go out until you schedule it again.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setScheduledError('Couldn’t reach the server.');
    } finally {
      setRemoving(null);
    }
  };

  const toggleUser = (u: RecipientPreview) => setSelected(prev => {
    const next = new Map(prev);
    if (next.has(u.clerk_user_id)) next.delete(u.clerk_user_id); else next.set(u.clerk_user_id, u);
    return next;
  });

  return (
    <>
      <AdminPageHeader title="Broadcast" subtitle="A push and an in-app notification, to everyone or a group" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          <Panel>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={label} htmlFor="bc-title">Title</label>
                <input id="bc-title" style={field} value={title} maxLength={80} onChange={e => setTitle(e.target.value)} placeholder="ParkQuest" />
              </div>
              <div>
                <label style={label} htmlFor="bc-message">Message</label>
                <textarea id="bc-message" style={{ ...field, resize: 'vertical' }} rows={3} maxLength={300} value={message} onChange={e => setMessage(e.target.value)} placeholder="What do you want to tell people?" />
                <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--ink-mute)' }}>{message.length}/300</div>
              </div>

              <div>
                <label style={label} htmlFor="bc-opens">Tapping it opens</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <select id="bc-opens" style={{ ...field, width: 'auto' }} value={onPark ? 'park' : url} onChange={e => { setUrl(e.target.value); setArmed(false); setError(null); }}>
                    <option value="">Just the app</option>
                    <option value="park">A park’s page</option>
                    {BROADCAST_PAGES.map(p => <option key={p.path} value={p.path}>{p.label}</option>)}
                  </select>
                  {onPark && (
                    <select aria-label="Park it opens" style={{ ...field, width: 'auto', maxWidth: 300 }} value={broadcastParkCode(url) ?? ''} onChange={e => { setUrl(e.target.value ? broadcastParkUrl(e.target.value) : 'park'); setArmed(false); setError(null); }}>
                      <option value="">Pick a park…</option>
                      {parks.map(p => <option key={p.park_code} value={p.park_code}>{p.name}</option>)}
                    </select>
                  )}
                </div>
                {url && <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ink-mute)' }}>iPhone apps before 2.2 only open the app.</p>}
              </div>

              <div>
                <span style={label}>Who gets it</span>
                <div role="radiogroup" aria-label="Audience" style={{ display: 'inline-flex', padding: 3, borderRadius: 11, background: 'var(--surface-alt)', border: '0.5px solid var(--hairline)' }}>
                  {AUDIENCES.map(a => (
                    <button key={a.key} type="button" role="radio" aria-checked={audience === a.key} onClick={() => { setAudience(a.key); setArmed(false); }}
                      style={{ padding: '5px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: audience === a.key ? 700 : 500,
                        background: audience === a.key ? 'var(--surface)' : 'transparent', color: audience === a.key ? 'var(--ink)' : 'var(--ink-mute)', boxShadow: audience === a.key ? '0 1px 3px rgba(0,0,0,0.10)' : 'none' }}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {audience === 'segment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 12, background: 'var(--surface-alt)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--ink)' }}>
                    <input type="checkbox" checked={minVisitsOn} onChange={e => { setMinVisitsOn(e.target.checked); setArmed(false); }} />
                    Logged at least
                    <input type="number" min={1} value={minVisits} onChange={e => { setMinVisits(Math.max(1, Number(e.target.value) || 1)); setArmed(false); }} style={{ ...field, width: 70, padding: '5px 8px' }} />
                    visits
                  </label>
                  <label style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--ink)' }}>
                    <input type="checkbox" checked={parkOn} onChange={e => { setParkOn(e.target.checked); setArmed(false); }} />
                    Visited
                    <select value={parkCode} onChange={e => { setParkCode(e.target.value); setParkOn(true); setArmed(false); }} style={{ ...field, width: 'auto', maxWidth: 300, padding: '5px 8px' }}>
                      <option value="">Pick a park…</option>
                      {parks.map(p => <option key={p.park_code} value={p.park_code}>{p.name}</option>)}
                    </select>
                  </label>
                </div>
              )}

              {audience === 'users' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 12, background: 'var(--surface-alt)' }}>
                  {selected.size > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {[...selected.values()].map(u => (
                        <button key={u.clerk_user_id} type="button" onClick={() => { toggleUser(u); setArmed(false); }} title="Remove"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 99, border: '0.5px solid var(--hairline)', background: 'var(--surface)', fontSize: 12.5, fontWeight: 600, color: 'var(--ink-soft)', cursor: 'pointer' }}>
                          {u.username ? `@${u.username}` : u.display_name} <X style={{ width: 11, height: 11 }} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div style={{ position: 'relative' }}>
                    <Search style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: 'var(--ink-mute)' }} />
                    <input style={{ ...field, paddingLeft: 30 }} value={pickerQuery} onChange={e => setPickerQuery(e.target.value)} placeholder="Search by name or @handle" />
                  </div>
                  <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                    {pickerResults.map(u => (
                      <label key={u.clerk_user_id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 2px', fontSize: 14, color: 'var(--ink-soft)', cursor: 'pointer' }}>
                        <input type="checkbox" checked={selected.has(u.clerk_user_id)} onChange={() => { toggleUser(u); setArmed(false); }} />
                        {u.display_name ?? u.username} {u.username && <span style={{ color: 'var(--ink-mute)' }}>@{u.username}</span>}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ fontSize: 14, color: 'var(--ink-soft)', minHeight: 20 }}>
                {!ready ? <span style={{ color: 'var(--ink-mute)' }}>{audience === 'users' ? 'Pick at least one person.' : 'Pick at least one filter.'}</span>
                  : current ? <><b style={{ color: 'var(--ink)' }}>{fmt(current.count)} in-app</b> · {fmt(current.push)} push <span style={{ color: 'var(--ink-mute)' }}>({audienceLabel})</span></>
                  : <span style={{ color: 'var(--ink-mute)' }}>Counting…</span>}
              </div>

              <div>
                <span style={label}>When</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                  <div role="radiogroup" aria-label="When" style={{ display: 'inline-flex', padding: 3, borderRadius: 11, background: 'var(--surface-alt)', border: '0.5px solid var(--hairline)' }}>
                    {[false, true].map(l => (
                      <button key={String(l)} type="button" role="radio" aria-checked={later === l}
                        onClick={() => {
                          setLater(l);
                          setArmed(false);
                          if (l && !when.day) setWhen({ ...fieldsFor(new Date(Date.now() + 86_400_000)), time: '09:00' });
                        }}
                        style={{ padding: '5px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: later === l ? 700 : 500,
                          background: later === l ? 'var(--surface)' : 'transparent', color: later === l ? 'var(--ink)' : 'var(--ink-mute)', boxShadow: later === l ? '0 1px 3px rgba(0,0,0,0.10)' : 'none' }}>
                        {l ? 'Later' : 'Now'}
                      </button>
                    ))}
                  </div>
                  {later && (
                    <>
                      <input type="date" aria-label="Date" style={{ ...field, width: 'auto' }} value={when.day} onChange={e => { setWhen(w => ({ ...w, day: e.target.value })); setArmed(false); }} />
                      <input type="time" aria-label="Time" style={{ ...field, width: 'auto' }} value={when.time} onChange={e => { setWhen(w => ({ ...w, time: e.target.value })); setArmed(false); }} />
                    </>
                  )}
                </div>
                {later && (
                  <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--ink-mute)' }}>
                    {whenText ? `Goes out ${whenText}, your time, to ${audience === 'all' ? 'everyone' : audience === 'users' ? 'the people you picked' : 'whoever matches then'}.` : 'No date picked yet'}
                  </p>
                )}
              </div>

              {error && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--destructive)' }}>{error}</p>}
              {sent && <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--status-good)' }}>{sent}</p>}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" disabled={!message.trim() || sending != null || !user} onClick={() => send(true)} style={{ ...btn(), opacity: !message.trim() || sending ? 0.55 : 1 }}>
                  {sending === 'me' ? 'Sending…' : 'Send to myself first'}
                </button>
                <button type="button" disabled={!message.trim() || !current?.count || sending != null} onClick={() => send(false)}
                  style={{ ...btn(armed ? 'danger' : 'primary'), opacity: !message.trim() || !current?.count || sending ? 0.55 : 1 }}>
                  {later ? <CalendarClock style={{ width: 15, height: 15 }} /> : <Send style={{ width: 15, height: 15 }} />}
                  {later ? (sending === 'all' ? 'Scheduling…' : armed ? 'Click again to schedule' : 'Schedule')
                    : sending === 'all' ? 'Sending…' : armed ? `Click again to send to ${fmt(current?.count ?? 0)}` : `Send to ${current ? fmt(current.count) : '…'} ${current?.count === 1 ? 'person' : 'people'}`}
                </button>
              </div>
            </div>
          </Panel>

          <div style={{ position: 'sticky', top: 70 }}>
            <LockScreen title={title} message={message} />
            <p style={{ margin: '10px 0 0', textAlign: 'center', fontSize: 12.5, color: 'var(--ink-mute)' }}>How the push looks on an iPhone</p>
          </div>
        </div>

        {(scheduledError || (scheduled?.length ?? 0) > 0) && (
          <Panel title="Scheduled" sub="Each one goes out within a minute or two of its time.">
            {scheduledError && <p style={{ margin: '0 0 8px', fontSize: 13.5, fontWeight: 600, color: 'var(--destructive)' }}>{scheduledError}</p>}
            {scheduled?.map((b, i) => (
              <div key={b.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', padding: '10px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', fontSize: 14 }}>
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                  <div style={{ color: 'var(--ink)', fontWeight: 650 }}>{b.title}</div>
                  <div style={{ color: 'var(--ink-soft)', overflowWrap: 'anywhere' }}>{b.message}</div>
                  <div style={{ marginTop: 2, fontSize: 13, color: b.state === 'waiting' ? 'var(--ink-mute)' : 'var(--destructive)' }}>
                    {releaseText({ live: 'date', ...fieldsFor(new Date(b.send_at)) })} · {b.audience_label}{b.url && ` · Opens ${broadcastLinkLabel(b.url, parkNameOf(b.url))}`}
                    {b.state === 'late' && ' · Late. It can still go out up to two hours after its time.'}
                    {b.state === 'missed' && ' · Missed its time, so it won’t be sent. Edit it to pick a new one.'}
                    {b.state === 'failed' && ' · Didn’t finish. Some people may have it: check Sent.'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {b.state !== 'failed' && <button type="button" disabled={removing != null} onClick={() => remove(b, true)} style={{ ...btn(), padding: '6px 12px', fontSize: 13 }}>Edit</button>}
                  <button type="button" disabled={removing != null} onClick={() => remove(b, false)} style={{ ...btn(), padding: '6px 12px', fontSize: 13, color: 'var(--destructive)' }}>{b.state === 'failed' ? 'Remove' : 'Cancel'}</button>
                </div>
              </div>
            ))}
          </Panel>
        )}

        <Panel title="Sent" sub="Read counts people who have opened their notifications in the app since. Taps on the push aren’t tracked.">
          {history === null ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Loading…</p>
            : history.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing sent yet.</p>
            : (
              <div>
                {history.map((h, i) => {
                  const iso = new Date(h.sent_at).toISOString();
                  const read = h.read_count ?? 0;
                  return (
                    <div key={i} className="grid grid-cols-[1fr_auto] gap-x-4 md:grid-cols-[minmax(0,1fr)_160px_90px_110px]" style={{ alignItems: 'baseline', padding: '10px 0', borderTop: i ? '0.5px solid var(--hairline-soft)' : 'none', fontSize: 14 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: 'var(--ink)', fontWeight: 650 }}>{h.title || 'ParkQuest'}</div>
                        <div style={{ color: 'var(--ink-soft)', overflowWrap: 'anywhere' }}>{h.message}</div>
                      </div>
                      <span className="hidden md:block" style={{ color: 'var(--ink-mute)', fontSize: 13 }}>{h.audience_label ?? ''}</span>
                      <span className="hidden md:block" style={{ color: 'var(--ink-soft)', fontSize: 13 }}>{fmt(h.recipient_count)} sent<br /><span style={{ color: 'var(--ink-mute)' }}>{fmt(read)} read · {h.recipient_count ? Math.round((read / h.recipient_count) * 100) : 0}%</span></span>
                      <span style={{ color: 'var(--ink-mute)', fontSize: 12.5, textAlign: 'right', whiteSpace: 'nowrap' }}>{dayLabel(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso)), true)}<br />{etTime(iso)}</span>
                    </div>
                  );
                })}
              </div>
            )}
        </Panel>
      </div>
    </>
  );
}
