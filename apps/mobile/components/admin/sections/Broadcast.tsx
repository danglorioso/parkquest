import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@clerk/clerk-expo';
import { Text } from '@/components/Text';
import { Avatar } from '@/components/Avatar';
import { AdminScreen, Panel, Row, dayLabel, etTime, fmt, st, useAdminData } from '@/components/admin/AdminKit';
import {
  Btn, BtnRow, Field, Input, Note, ParkSearch, RemovableChips, Segments, Stepper, Tick, Toggle, confirm, useAdminAction,
} from '@/components/admin/AdminForm';
import {
  findRecipients, getBroadcasts, sendBroadcast, type BroadcastBody, type BroadcastPerson, type ParkChoice,
} from '@/lib/adminEdit';
import { getAdminPage } from '@/lib/adminPages';

// Admin › Broadcast, like the web's: a push and an in-app notification to
// everyone or a group. It counts who would get it first, can go to just you,
// and asks before it goes to anyone else.

type Audience = BroadcastBody['audience'];
const AUDIENCES: { key: Audience; label: string }[] = [
  { key: 'all', label: 'Everyone' }, { key: 'segment', label: 'By visits' }, { key: 'users', label: 'Specific people' },
];
const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const people = (n: number) => `${fmt(n)} ${n === 1 ? 'person' : 'people'}`;

export default function Broadcast() {
  const { userId, getToken } = useAuth();
  // clerk-expo returns a new getToken every render: keep it out of dep arrays.
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const history = useAdminData(getBroadcasts, []);
  const { run, busy, error } = useAdminAction();
  const [title, setTitle] = useState('ParkQuest');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [visitsOn, setVisitsOn] = useState(false);
  const [visits, setVisits] = useState(3);
  const [parks, setParks] = useState<ParkChoice[] | null>(null);
  const [park, setPark] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<BroadcastPerson[]>([]);
  const [picked, setPicked] = useState<BroadcastPerson[]>([]);
  const [estimate, setEstimate] = useState<{ key: string; count: number; push: number } | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const parkName = parks?.find(p => p.park_code === park)?.name ?? park;
  const filters: NonNullable<BroadcastBody['filters']> = audience !== 'segment' ? [] : [
    ...(visitsOn ? [{ type: 'min_visits' as const, value: visits }] : []),
    ...(park ? [{ type: 'visited_park' as const, park_code: park }] : []),
  ];
  const ids = audience === 'users' ? picked.map(p => p.clerk_user_id) : [];
  const label = audience === 'all' ? 'All users'
    : audience === 'users' ? `${picked.length} hand-picked user${picked.length === 1 ? '' : 's'}`
    : [visitsOn && `≥${visits} visits`, park && `Visited ${parkName}`].filter(Boolean).join(' & ') || 'Segment';
  const ready = audience === 'all' || (audience === 'users' ? ids.length > 0 : filters.length > 0);
  // Keyed on the audience, so an old count never sits beside a different one.
  const key = JSON.stringify([audience, filters, ids]);
  const count = estimate?.key === key ? estimate : null;

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setCountError(null);
    const t = setTimeout(async () => {
      try {
        const tok = await getTokenRef.current();
        if (!tok) return;
        const r = await sendBroadcast(tok, { audience, audience_label: label, filters, user_ids: ids, dry_run: true });
        if (live) setEstimate({ key, count: r.recipient_count, push: r.push_count ?? 0 });
      } catch (e) {
        if (live) setCountError(e instanceof Error ? e.message : 'Couldn’t count them');
      }
    }, 300);
    return () => { live = false; clearTimeout(t); };
    // `key` stands for the audience, filters and ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  useEffect(() => {
    if (audience !== 'users') return;
    let live = true;
    const t = setTimeout(async () => {
      const tok = await getTokenRef.current();
      const r = tok ? await findRecipients(tok, q).catch(() => null) : null;
      if (live && r) setFound(r.users);
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [audience, q]);

  // The parks to pick from, the first time "By visits" is opened.
  useEffect(() => {
    if (audience !== 'segment' || parks) return;
    let live = true;
    (async () => {
      const tok = await getTokenRef.current();
      const d = tok ? await getAdminPage(tok, 'parks', '7d').catch(() => null) : null;
      if (live && d) setParks([...d.parks].sort((a, b) => a.name.localeCompare(b.name)));
    })();
    return () => { live = false; };
  }, [audience, parks]);

  const send = async (toMe: boolean) => {
    setSent(null);
    const text = { title: title.trim() || undefined, message: message.trim(), dry_run: false };
    const r = await run(toMe ? 'me' : 'all', tok => sendBroadcast(tok, toMe
      ? { ...text, audience: 'users', audience_label: 'Test to myself', user_ids: [userId!] }
      : { ...text, audience, audience_label: label, filters, user_ids: ids }));
    if (!r) return;
    if (toMe) setSent(r.value.recipient_count ? 'Sent to you.' : 'Your account has no profile here, so nothing was sent.');
    else {
      setSent(`Sent to ${people(r.value.recipient_count)}.`);
      setMessage('');
      setPicked([]);
    }
    history.reload();
  };
  const sendAll = () => {
    if (!count) return;
    confirm(`Send to ${people(count.count)}?`, `“${message.trim()}”\n\nThis can’t be taken back.`, 'Send', () => send(false));
  };
  const toggle = (p: BroadcastPerson) => setPicked(prev => prev.some(x => x.clerk_user_id === p.clerk_user_id)
    ? prev.filter(x => x.clerk_user_id !== p.clerk_user_id) : [...prev, p]);
  const nameOf = (p: BroadcastPerson) => (p.username ? `@${p.username}` : p.display_name ?? 'Someone');

  return (
    <AdminScreen refreshing={history.refreshing} onRefresh={history.refresh} loading={history.loading} error={history.error}>
      <Panel title="New broadcast" sub="A push and an in-app notification.">
        <View style={{ gap: 16 }}>
          <Field label="Title"><Input label="Title" value={title} maxLength={80} onChangeText={setTitle} placeholder="ParkQuest" /></Field>
          <Field label="Message" hint={`${message.length}/300`}>
            <Input label="Message" multiline value={message} maxLength={300} onChangeText={setMessage} placeholder="What do you want to tell people?" />
          </Field>
          <Field label="Who gets it"><Segments value={audience} options={AUDIENCES} onChange={setAudience} /></Field>

          {audience === 'segment' && (
            <View style={{ gap: 14 }}>
              <Toggle on={visitsOn} label="Logged a number of visits" onChange={setVisitsOn} />
              {visitsOn && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={st.rowText}>At least</Text>
                  <Stepper label="Visits" value={visits} onChange={setVisits} />
                  <Text style={st.rowText}>{visits === 1 ? 'visit' : 'visits'}</Text>
                </View>
              )}
              <Field label="Visited a park">
                {park
                  ? <RemovableChips items={[{ key: park, label: parkName ?? park }]} onRemove={() => setPark(null)} />
                  : parks ? <ParkSearch parks={parks} onPick={setPark} placeholder="Search parks" /> : <Text style={st.empty}>Loading parks…</Text>}
              </Field>
            </View>
          )}

          {audience === 'users' && (
            <View style={{ gap: 10 }}>
              <RemovableChips items={picked.map(p => ({ key: p.clerk_user_id, label: nameOf(p) }))} onRemove={id => setPicked(prev => prev.filter(p => p.clerk_user_id !== id))} />
              <Input label="Search people" value={q} onChangeText={setQ} placeholder="Search by name or @handle" autoCapitalize="none" autoCorrect={false} />
              {found.slice(0, 8).map(p => (
                <Tick key={p.clerk_user_id} on={picked.some(x => x.clerk_user_id === p.clerk_user_id)} onChange={() => toggle(p)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar url={p.avatar_url} name={p.display_name ?? p.username ?? '?'} size={24} />
                    <Text style={[st.rowText, { flexShrink: 1 }]} numberOfLines={1}>{p.display_name ?? p.username} {p.username ? <Text style={st.mute}>@{p.username}</Text> : null}</Text>
                  </View>
                </Tick>
              ))}
            </View>
          )}

          {!ready ? <Note>{audience === 'users' ? 'Pick at least one person.' : 'Pick at least one filter.'}</Note>
            : countError ? <Note tone="bad">Couldn’t count them: {countError}</Note>
            : count ? <Text style={st.rowText}><Text style={st.person}>{fmt(count.count)} in the app</Text> · {fmt(count.push)} by push <Text style={st.mute}>({label})</Text></Text>
            : <Note>Counting…</Note>}
          {error && <Note tone="bad">{error.message}</Note>}
          {sent && <Note tone="good">{sent}</Note>}
          <BtnRow>
            <Btn label={busy === 'me' ? 'Sending…' : 'Send to myself first'} disabled={!message.trim() || !!busy || !userId} onPress={() => send(true)} />
            <Btn tone="primary" icon="paper-plane" label={busy === 'all' ? 'Sending…' : count ? `Send to ${people(count.count)}` : 'Send'}
              disabled={!message.trim() || !ready || !count?.count || !!busy} onPress={sendAll} />
          </BtnRow>
        </View>
      </Panel>

      <Panel title="Sent" sub="Read counts people who have opened their notifications in the app since. Taps on the push aren’t tracked.">
        {history.data?.broadcasts.length === 0 && <Text style={st.empty}>Nothing sent yet.</Text>}
        {history.data?.broadcasts.map((h, i) => {
          const at = new Date(h.sent_at);
          const read = h.read_count ?? 0;
          return (
            <Row key={`${h.sent_at}-${i}`} first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowTitle}>{h.title || 'ParkQuest'}</Text>
                <Text style={st.rowText}>{h.message}</Text>
                <Text style={st.rowMeta}>
                  {[
                    `${fmt(h.recipient_count)} sent`,
                    `${fmt(read)} read (${h.recipient_count ? Math.round((read / h.recipient_count) * 100) : 0}%)`,
                    h.audience_label,
                    `${dayLabel(ET.format(at), true)}, ${etTime(at.toISOString())}`,
                  ].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </Row>
          );
        })}
      </Panel>
    </AdminScreen>
  );
}
