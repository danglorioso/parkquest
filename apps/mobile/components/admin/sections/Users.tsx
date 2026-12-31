import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { MenuView } from '@react-native-menu/menu';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/Avatar';
import { STATIC as C, colorStr, useColors } from '@/lib/palette';
import { setUserBanned } from '@/lib/api';
import { getAdminPage, useAdminRange, type AdminUser, type UserStatus } from '@/lib/adminPages';
import {
  AdminScreen, Chips, Comparison, Panel, Pie, Pill, RangeHeader, Row, SearchField, ShowMore, Tile, TileGrid,
  ago, dayLabel, etDay, fmt, st, todayET, useAdminData, type PillTone, rangeSince, rangeDuring,
} from '@/components/admin/AdminKit';
import { SIGNUP_PLATFORMS, SIGNUP_PLATFORM_LABEL, type SignupPlatform } from '@parkquest/types';
import { SignupAlertsPanel } from '@/components/admin/SignupAlerts';

const SIGN_IN_WORD = { apple: 'Apple', google: 'Google', email: 'email' } as const;

// The app's admin people list (v2.1 redesign, item 58), on the web admin's
// data (/api/admin/pages/users): the list first, then the stats, which the range
// control is for. Status, sort and search are all on the phone.

const STATUS: Record<UserStatus, { label: string; tone: PillTone }> = {
  new: { label: 'New', tone: 'info' },
  active: { label: 'Active', tone: 'good' },
  dormant: { label: 'Dormant', tone: 'plain' },
  suspended: { label: 'Suspended', tone: 'bad' },
  deleted: { label: 'Deleted', tone: 'plain' },
};

const FILTERS = ['all', 'new', 'active', 'dormant', 'private', 'suspended', 'deleted'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  all: 'All', new: 'New', active: 'Active', dormant: 'Dormant', private: 'Private', suspended: 'Suspended', deleted: 'Deleted',
};

const SORTS = [
  { key: 'joined', label: 'Newest' },
  { key: 'active', label: 'Last active' },
  { key: 'parks', label: 'Most parks' },
  { key: 'posts', label: 'Most posts' },
] as const;
type Sort = (typeof SORTS)[number]['key'];

const SORT_FN: Record<Sort, (a: AdminUser, b: AdminUser) => number> = {
  joined: (a, b) => b.created_at.localeCompare(a.created_at),
  parks: (a, b) => b.national_parks + b.park_areas - (a.national_parks + a.park_areas) || b.created_at.localeCompare(a.created_at),
  posts: (a, b) => b.posts - a.posts || b.created_at.localeCompare(a.created_at),
  active: (a, b) => (b.last_active ?? '').localeCompare(a.last_active ?? ''),
};

const matches = (u: AdminUser, f: Filter) => (f === 'all' ? true : f === 'private' ? u.private : u.status === f);

const PAGE = 40;

export default function Users() {
  const router = useRouter();
  const T = useColors();
  const range = useAdminRange();
  const res = useAdminData(tok => getAdminPage(tok, 'users', range), [range]);
  const d = res.data;
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('joined');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);

  const all = d?.users ?? [];
  const count = (f: Filter) => all.filter(u => matches(u, f)).length;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@/, '');
    return all
      .filter(u => !needle || u.username.toLowerCase().includes(needle) || (u.display_name ?? '').toLowerCase().includes(needle) || (u.email ?? '').toLowerCase().includes(needle))
      .filter(u => matches(u, filter))
      .sort(SORT_FN[sort]);
  }, [all, q, filter, sort]);

  const signIns = { apple: 0, google: 0, email: 0 };
  for (const u of all) if (u.sign_in) signIns[u.sign_in]++;
  const noRecord = all.filter(u => !u.sign_in).length;
  // Where accounts were made, recorded from Dec 19, 2026 on.
  const platforms = Object.fromEntries(SIGNUP_PLATFORMS.map(p => [p, 0])) as Record<SignupPlatform, number>;
  for (const u of all) if (u.signup_platform && u.signup_platform in platforms) platforms[u.signup_platform]++;
  const notRecorded = all.filter(u => !u.signup_platform).length;

  const open = (u: AdminUser) => router.push(`/admin/person?username=${encodeURIComponent(u.username)}` as never);

  const toggleBan = (u: AdminUser) => {
    const go = async () => {
      setBusy(u.clerk_user_id);
      try {
        const tok = await res.token();
        if (!tok) return;
        await setUserBanned(tok, u.clerk_user_id, !u.banned);
        res.setData(prev => prev && {
          ...prev,
          users: prev.users.map(x => x.clerk_user_id === u.clerk_user_id
            ? { ...x, banned: !u.banned, status: !u.banned ? 'suspended' : x.status === 'suspended' ? 'active' : x.status }
            : x),
        });
      } catch (e) {
        Alert.alert('Couldn’t change that', e instanceof Error ? e.message : undefined);
      } finally {
        setBusy(null);
      }
    };
    if (u.banned) { go(); return; }
    Alert.alert(`Ban @${u.username}?`, 'They’re signed out and can’t sign back in until you unban them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ban user', style: 'destructive', onPress: go },
    ]);
  };

  const b = d?.bounds;
  return (
    <AdminScreen refreshing={res.refreshing} onRefresh={res.refresh} loading={res.loading} error={res.error}>
      {d && b && (
        <>
          <SearchField value={q} onChange={s => { setQ(s); setShown(PAGE); }} placeholder="Name, @handle or email" />
          <Chips
            items={FILTERS.map(f => ({ key: f, label: FILTER_LABEL[f], count: count(f) }))}
            value={filter}
            onChange={f => { setFilter(f); setShown(PAGE); }}
          />
          <Chips items={SORTS.map(s => ({ key: s.key, label: s.label }))} value={sort} onChange={setSort} />

          <Panel flush title={`${fmt(list.length)} ${list.length === 1 ? 'person' : 'people'}`}>
            {list.length === 0 && <Text style={st.empty}>Nobody matches.</Text>}
            {list.slice(0, shown).map((u, i) => (
              <Row key={u.clerk_user_id} first={i === 0} onPress={() => open(u)} style={u.deleted && { opacity: 0.5 }}>
                <Avatar url={u.avatar_url} name={u.display_name ?? u.username} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[st.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>{u.display_name || `@${u.username}`}</Text>
                    <Pill tone={STATUS[u.status].tone}>{STATUS[u.status].label}</Pill>
                    {u.is_admin && <Pill tone="warn">Admin</Pill>}
                  </View>
                  <Text style={st.rowMeta} numberOfLines={1}>
                    @{u.username}{u.private ? ' · private' : ''}{u.email ? ` · ${u.email}` : ''}
                  </Text>
                  <Text style={st.rowMeta} numberOfLines={2}>
                    {u.national_parks} National Park{u.national_parks === 1 ? '' : 's'} · {u.park_areas} other · {u.posts} post{u.posts === 1 ? '' : 's'}
                    {` · joined ${dayLabel(etDay(u.created_at), etDay(u.created_at).slice(0, 4) !== todayET().slice(0, 4))}`}
                    {u.signup_platform ? ` on ${SIGNUP_PLATFORM_LABEL[u.signup_platform]}` : ''}
                    {u.sign_in ? ` with ${SIGN_IN_WORD[u.sign_in]}` : ''}
                    {u.last_active ? ` · active ${ago(u.last_active)}` : ''}
                  </Text>
                </View>
                {!u.deleted && (
                  <MenuView
                    onPressAction={({ nativeEvent }) => {
                      if (nativeEvent.event === 'details') open(u);
                      if (nativeEvent.event === 'profile') router.push(`/user/${u.clerk_user_id}` as never);
                      if (nativeEvent.event === 'ban') toggleBan(u);
                    }}
                    actions={[
                      { id: 'details', title: 'Details', image: 'info.circle', imageColor: T.primary },
                      { id: 'profile', title: 'View profile', image: 'person.crop.circle', imageColor: T.primary },
                      u.banned
                        ? { id: 'ban', title: 'Unban user', image: 'checkmark.shield', imageColor: T.primary }
                        : { id: 'ban', title: 'Ban user', image: 'nosign', attributes: { destructive: true } },
                    ]}
                  >
                    <View style={{ padding: 6, opacity: busy === u.clerk_user_id ? 0.4 : 1 }}>
                      <Ionicons name="ellipsis-horizontal" size={18} color={colorStr(C.inkMute)} />
                    </View>
                  </MenuView>
                )}
              </Row>
            ))}
            <View style={{ paddingVertical: list.length > shown ? 10 : 0 }}>
              <ShowMore hasMore={list.length > shown} loading={false} onPress={() => setShown(n => n + PAGE)} />
            </View>
          </Panel>

          <RangeHeader value={range} start={b?.start} end={b?.end} priorLabel={b?.priorLabel} />
          <TileGrid>
            <Tile label="Members" value={fmt(all.length)}
              compare={<Text style={st.compareMute}>{fmt(d.joined.cur)} joined {rangeDuring(b)}</Text>} />
            <Tile label={`Active ${rangeDuring(b)}`} value={fmt(d.active.cur)}
              compare={<Comparison cur={d.active.cur} prev={d.active.prev} priorLabel={b.priorLabel} fallback={rangeSince(b)} />} />
            <Tile label="New" value={fmt(count('new'))} compare={<Text style={st.compareMute}>Joined in the last 14 days</Text>} />
            <Tile label="Dormant" value={fmt(count('dormant'))} compare={<Text style={st.compareMute}>Nothing in 30 days</Text>} />
            <Tile label="Private" value={fmt(count('private'))} />
            <Tile label="Suspended" value={fmt(count('suspended'))} />
          </TileGrid>

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Panel title="How people sign in">
                  <Pie label="How people sign in" parts={[
                    { label: 'Apple', value: signIns.apple },
                    { label: 'Google', value: signIns.google },
                    { label: 'Email', value: signIns.email },
                    ...(noRecord && d.clerk === 'ok' ? [{ label: 'No record', value: noRecord, muted: true }] : []),
                  ]} />
                </Panel>
              </View>
              <View style={{ flex: 1 }}>
                <Panel title="Where they signed up">
                  <Pie label="Where people signed up" parts={[
                    ...SIGNUP_PLATFORMS.filter(p => platforms[p] > 0 || p === 'iphone' || p === 'ipad' || p === 'web')
                      .map(p => ({ label: SIGNUP_PLATFORM_LABEL[p], value: platforms[p] })),
                    ...(notRecorded ? [{ label: 'Not recorded', value: notRecorded, muted: true }] : []),
                  ]} />
                </Panel>
              </View>
            </View>
            <Text style={st.rowMeta}>
              {d.clerk === 'down' ? 'Clerk didn’t answer, so sign-in methods, emails, and suspensions are missing. '
                : d.clerk === 'mismatch' ? 'Clerk doesn’t know most of these people, so this is probably the development Clerk instance. Sign-in methods, emails, and suspensions are missing. '
                : ''}
              Where they signed up is recorded from Dec 19, 2026, on each new account’s first visit.{platforms.ios > 0 ? ' iOS app means a build older than 2.1, which doesn’t say iPhone or iPad.' : ''}
            </Text>
          </View>

          <SignupAlertsPanel />
        </>
      )}
    </AdminScreen>
  );
}
