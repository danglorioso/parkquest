import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from '@/components/Text';
import { Avatar } from '@/components/Avatar';
import { STATIC as C } from '@/lib/palette';
import { setUserBanned } from '@/lib/api';
import {
  AdminScreen, BAD, BarChart, Panel, Pill, Row, ShowMore, Tile, TileGrid, ago, bucketLabel, dayLabel, etDay, fmt, st, useAdminData, type PillTone,
} from '@/components/admin/AdminKit';
import { ActivityDays } from '@/components/admin/ActivityRows';
import { Btn, BtnRow, CODE_INPUT, EditorSheet, Field, Input, Note, confirm, useAdminAction } from '@/components/admin/AdminForm';
import { deleteUser, getPerson, type PersonDetail } from '@/lib/adminEdit';
import type { UserStatus } from '@/lib/adminPages';

// Everything about one member, like the web's /admin/users/[username]:
// /admin/person?username=. Opened from Users, Usernames, and the admin search.

const STATUS: Record<UserStatus, { label: string; tone: PillTone }> = {
  new: { label: 'New', tone: 'info' }, active: { label: 'Active', tone: 'good' }, dormant: { label: 'Dormant', tone: 'plain' },
  suspended: { label: 'Suspended', tone: 'bad' }, deleted: { label: 'Deleted', tone: 'plain' },
};
const SIGN_IN = { apple: 'Apple', google: 'Google', email: 'Email' } as const;
const VISIBILITY: Record<string, string> = { public: 'Public', friends: 'Friends', private: 'Private' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function visitDate(v: PersonDetail['visits'][number]) {
  if (!v.visited) return 'No date';
  const [y, m] = v.visited.split('-').map(Number);
  if (v.precision === 'year') return String(y);
  return v.exact ? dayLabel(v.visited, true) : `${MONTHS[m - 1]} ${y}`;
}

function Facts({ rows }: { rows: [string, string][] }) {
  return rows.map(([label, value], i) => (
    <Row key={label} first={i === 0} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Text style={[st.rowText, st.mute]}>{label}</Text>
      <Text selectable style={[st.rowText, st.person, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
    </Row>
  ));
}

export default function AdminPerson() {
  const router = useRouter();
  const { username = '' } = useLocalSearchParams<{ username: string }>();
  const res = useAdminData(tok => getPerson(tok, username), [username]);
  const { run, busy } = useAdminAction();
  const [deleting, setDeleting] = useState(false);
  const [events, setEvents] = useState(40);
  const p = res.data;
  const u = p?.user;
  const c = p?.counts;

  const toggleBan = () => {
    const go = async () => {
      const r = await run('ban', async tok => { await setUserBanned(tok, u!.clerk_user_id, !u!.banned); });
      if (r) res.reload();
      else Alert.alert('Couldn’t change that', 'Try again in a moment.');
    };
    if (u!.banned) go();
    else confirm(`Ban @${u!.username}?`, 'They’re signed out and can’t sign back in until you unban them.', 'Ban user', go);
  };

  // The last 60 days they did anything on, oldest first.
  const days = p?.activeDays.slice(-60) ?? [];
  const active = p?.activeDays.filter(d => d.count > 0).length ?? 0;

  return (
    <>
      <Stack.Screen options={{ title: `@${username}` }} />
      <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
        {p && u && c && (
          <>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Avatar url={u.avatar_url} name={u.display_name ?? u.username} size={64} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink }}>{u.display_name ?? u.username}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Pill tone={STATUS[u.status].tone}>{STATUS[u.status].label}</Pill>
                  {u.private && <Pill tone="plain">Private</Pill>}
                  {u.is_admin && <Pill tone="warn">Admin</Pill>}
                </View>
                <Text style={st.rowMeta}>Joined {dayLabel(etDay(u.created_at), true)}{u.last_active ? ` · active ${ago(u.last_active)}` : ''}</Text>
              </View>
            </View>
            {p.bio ? <Text style={st.rowText}>{p.bio}</Text> : null}
            {!u.deleted && (
              <BtnRow>
                <Btn icon="person-circle-outline" label="Profile" onPress={() => router.push(`/user/${u.clerk_user_id}` as never)} />
                {p.clerkOk && <Btn tone={u.banned ? 'plain' : 'danger'} icon={u.banned ? 'checkmark-circle-outline' : 'ban-outline'} label={u.banned ? 'Unban' : 'Ban'} busy={busy === 'ban'} onPress={toggleBan} />}
                {p.clerkOk && <Btn tone="danger" icon="trash-outline" label="Delete" disabled={!!busy} onPress={() => setDeleting(true)} />}
              </BtnRow>
            )}

            <TileGrid>
              <Tile label="National Parks" value={fmt(u.national_parks)} />
              <Tile label="Park areas" value={fmt(u.park_areas)} />
              <Tile label="Posts" value={fmt(u.posts)} />
              <Tile label="Friends" value={fmt(c.friends)} compare={c.pending ? <Text style={st.compareMute}>{fmt(c.pending)} pending</Text> : undefined} />
              <Tile label="Badges" value={fmt(c.badges)} />
              <Tile label="Reported" value={fmt(c.reports_against)}
                compare={<Text style={c.open_reports_against ? [st.compare, { color: BAD }] : st.compareMute}>{c.open_reports_against ? `${fmt(c.open_reports_against)} open` : 'None open'}</Text>} />
            </TileGrid>

            <Panel title="Active days" sub="Days they did anything or opened the app, Eastern time.">
              <BarChart data={days.map(d => ({ bucket: d.day.slice(0, 10), value: d.count }))} idle={`${fmt(active)} active ${active === 1 ? 'day' : 'days'}`}
                label={(b, v) => `${bucketLabel(b, 'day')} · ${fmt(v ?? 0)} ${v === 1 ? 'thing' : 'things'}`} />
            </Panel>

            <Panel title="Activity" sub="What they did and what others did to them, newest first. Times are Eastern.">
              {p.events.length ? <ActivityDays events={p.events.slice(0, events)} /> : <Text style={st.empty}>Nothing yet.</Text>}
              <ShowMore hasMore={p.events.length > events} loading={false} onPress={() => setEvents(n => n + 40)} />
            </Panel>

            <Panel title="Account">
              <Facts rows={[
                ['Email', u.email ?? (p.clerkOk ? '—' : 'No Clerk data')],
                ['Signs in with', u.sign_in ? SIGN_IN[u.sign_in] : '—'],
                ['Last signed in', u.last_signed_in_at ? ago(u.last_signed_in_at) : '—'],
                ['Suspended', u.banned ? 'Yes' : 'No'],
                ['Profile', u.private ? 'Private' : 'Public'],
                ['Account ID', u.clerk_user_id],
              ]} />
            </Panel>
            <Panel title="Social">
              <Facts rows={[
                ['Likes given', fmt(c.likes_given)], ['Likes received', fmt(c.likes_received)], ['Comments', fmt(c.comments)],
                ['Bucket list', fmt(c.bucket)], ['Reports they made', fmt(c.reports_made)],
                ['Blocked by', c.blocked_by ? `${fmt(c.blocked_by)} ${c.blocked_by === 1 ? 'person' : 'people'}` : 'No one'],
              ]} />
            </Panel>

            <Panel title={`Friends · ${fmt(c.friends)}`}>
              {p.friends.length === 0 && <Text style={st.empty}>No friends yet.</Text>}
              {p.friends.map((x, i) => (
                <Row key={x.username} first={i === 0} onPress={() => router.push(`/admin/person?username=${encodeURIComponent(x.username)}` as never)}>
                  <Avatar url={x.avatar_url} name={x.display_name ?? x.username} size={30} />
                  <Text style={[st.rowText, { flex: 1 }]} numberOfLines={1}>{x.display_name ?? x.username} <Text style={st.mute}>@{x.username}</Text></Text>
                </Row>
              ))}
            </Panel>
            <Panel title={`Badges · ${fmt(c.badges)}`}>
              {p.badges.length === 0 && <Text style={st.empty}>None yet.</Text>}
              {p.badges.map((x, i) => (
                <Row key={x.name} first={i === 0}>
                  <Text style={[st.rowText, { flex: 1 }]}>{x.name}</Text>
                  <Text style={[st.rowMeta, { marginTop: 0 }]}>{dayLabel(etDay(x.earned_at), true)}</Text>
                </Row>
              ))}
            </Panel>

            <Panel title={`Posts · ${fmt(u.posts)}`} sub={u.posts > p.posts.length ? `The latest ${p.posts.length}.` : undefined}>
              {p.posts.length === 0 && <Text style={st.empty}>No posts.</Text>}
              {p.posts.map((x, i) => (
                <Row key={x.id} first={i === 0} onPress={() => router.push(`/p/${x.id}` as never)}>
                  {x.photo && <Image source={{ uri: x.photo }} style={{ width: 48, height: 48, borderRadius: 9, backgroundColor: C.surfaceAlt }} contentFit="cover" />}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.rowTitle} numberOfLines={1}>{x.park ?? 'No park'}</Text>
                    {x.caption ? <Text style={st.rowText} numberOfLines={2}>{x.caption}</Text> : null}
                    <Text style={st.rowMeta}>{dayLabel(etDay(x.created_at))} · {x.likes} {x.likes === 1 ? 'like' : 'likes'} · {x.comments} {x.comments === 1 ? 'comment' : 'comments'}</Text>
                  </View>
                </Row>
              ))}
            </Panel>
            <Panel title="Visits" sub={p.visits.length === 30 ? 'The latest 30.' : undefined}>
              {p.visits.length === 0 && <Text style={st.empty}>No visits logged.</Text>}
              {p.visits.map((x, i) => (
                <Row key={x.id} first={i === 0} onPress={() => router.push(`/park/${x.park_code}` as never)}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.rowTitle} numberOfLines={1}>{x.park}</Text>
                    <Text style={st.rowMeta}>{[visitDate(x), VISIBILITY[x.visibility ?? 'private'] ?? x.visibility, x.rating != null && `${x.rating}★`].filter(Boolean).join(' · ')}</Text>
                  </View>
                </Row>
              ))}
            </Panel>
            {deleting && <DeleteUser id={u.clerk_user_id} username={u.username} onClose={() => setDeleting(false)} onDeleted={() => { setDeleting(false); router.back(); }} />}
          </>
        )}
      </AdminScreen>
    </>
  );
}

function DeleteUser({ id, username, onClose, onDeleted }: { id: string; username: string; onClose: () => void; onDeleted: () => void }) {
  const { run, busy, error } = useAdminAction();
  const [typed, setTyped] = useState('');
  const go = async () => { if (await run('delete', tok => deleteUser(tok, id, typed))) onDeleted(); };
  return (
    <EditorSheet title={`Delete @${username}?`} closeLabel="Cancel" onClose={onClose}>
      <Text style={st.rowText}>
        This permanently deletes their account and all their data: profile, posts, visits, badges, comments, likes, friendships, notifications, and push tokens. It can’t be undone.
      </Text>
      <Field label={`Type ${username} to confirm`}>
        <Input {...CODE_INPUT} label="Username" value={typed} onChangeText={setTyped} placeholder={username} />
      </Field>
      {error && <Note tone="bad">{error.message}</Note>}
      <BtnRow><Btn tone="danger" icon="trash-outline" label={busy ? 'Deleting…' : 'Delete permanently'} disabled={typed !== username || !!busy} onPress={go} /></BtnRow>
    </EditorSheet>
  );
}
