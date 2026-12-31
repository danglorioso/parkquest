import { View } from 'react-native';
import { Text } from '@/components/Text';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { STATIC as C, colorStr } from '@/lib/palette';
import type { ActivityEvent, ActivityType, LatestEvent } from '@/lib/adminPages';
import { useAdminLink } from '@/components/admin/AdminNav';
import { BAD, Row, dayHeading, etTime, fmt, listOf, st, todayET } from '@/components/admin/AdminKit';

// The admin activity log's rows (v2.1 redesign, item 58), after the web's
// components/admin/ActivityRows.tsx. A person's burst of the same kind of
// thing folds into one row ("@zack logged Zion and Arches · posted"), and the
// notifications those events sent are a "notified" note, not rows of their own.

type Family = 'trip' | 'like' | 'comment' | 'friend_request' | 'friends' | 'joined' | 'report' | 'broadcast';

const FAMILY: Record<ActivityType, Family> = {
  visit: 'trip', bucket: 'trip', post: 'trip', badge: 'trip',
  like: 'like', comment: 'comment', friend_request: 'friend_request', friends: 'friends',
  joined: 'joined', report: 'report', broadcast: 'broadcast',
};

const ICON: Record<ActivityType, React.ComponentProps<typeof Ionicons>['name']> = {
  joined: 'person-add-outline', visit: 'location-outline', bucket: 'bookmark-outline', post: 'image-outline',
  like: 'heart-outline', comment: 'chatbubble-outline', badge: 'ribbon-outline', friend_request: 'person-add-outline',
  friends: 'people-outline', report: 'flag-outline', broadcast: 'megaphone-outline',
};

const FOLDABLE = new Set<Family>(['trip', 'like', 'comment', 'friend_request', 'friends']);

/** Consecutive events by one person, of one family, each within 10 minutes of the next. */
export function fold(events: ActivityEvent[]): ActivityEvent[][] {
  const groups: ActivityEvent[][] = [];
  for (const e of events) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (g && last && FOLDABLE.has(FAMILY[e.type]) && FAMILY[e.type] === FAMILY[g[0].type] && e.actor && e.actor === last.actor
      && e.day === last.day && Math.abs(Date.parse(last.at) - Date.parse(e.at)) < 10 * 60_000) {
      g.push(e);
    } else {
      groups.push([e]);
    }
  }
  return groups;
}

const ET_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The dashboard's latest events, in the activity log's shape. */
export function fromLatest(events: LatestEvent[]): ActivityEvent[] {
  return events.map(e => ({
    ...e,
    day: e.day ?? ET_DAY.format(new Date(e.at)),
    post_id: e.post_id ?? null,
    notified: e.notified ?? false,
    // An older server's report detail is just the kind ("post").
    detail: e.type === 'report' && e.detail && !e.detail.includes(' · ') ? `${e.detail} · ` : e.detail,
  }));
}

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];

function Sentence({ g }: { g: ActivityEvent[] }) {
  const router = useRouter();
  const person = (u: string | null, key?: string) => u
    ? <Text key={key} style={st.person} onPress={() => router.push(`/u/${encodeURIComponent(u)}` as never)}>@{u}</Text>
    : <Text key={key} style={st.person}>Someone</Text>;
  const people = (users: string[], self: string | null) => users.flatMap((u, i) => [
    i > 0 ? (i === users.length - 1 ? ' and ' : ', ') : '',
    u === self ? 'themself' : person(u, u),
  ]);

  const e = g[0];
  const who = person(e.actor);
  const targets = uniq(g.map(x => x.target));
  const n = g.length;
  const mute = (s: string) => <Text style={st.mute}>{s}</Text>;

  switch (FAMILY[e.type]) {
    case 'joined':
      return <>{who} joined ParkQuest</>;
    case 'like':
      if (targets.length === 1 && targets[0] === e.actor) return <>{who} liked {n > 1 ? `${n} of their own posts` : 'their own post'}</>;
      return n === 1
        ? <>{who} liked {person(e.target)}’s post</>
        : <>{who} liked {n} posts by {people(targets, e.actor)}</>;
    case 'comment':
      return n === 1
        ? <>{who} commented on {e.target === e.actor ? 'their own' : <>{person(e.target)}’s</>} post{e.detail ? mute(`: “${e.detail}”`) : null}</>
        : <>{who} left {n} comments on posts by {people(targets, e.actor)}</>;
    case 'friend_request':
      return <>{who} sent {targets.length > 1 ? 'friend requests' : 'a friend request'} to {people(targets, e.actor)}</>;
    case 'friends':
      return targets.length > 1
        ? <>{who} accepted friend requests from {people(targets, e.actor)}</>
        : <>{who} accepted {person(e.target)}’s friend request</>;
    case 'report': {
      const [kind, reason] = (e.detail ?? 'post · other').split(' · ');
      return <>{who} reported a {kind || 'post'}{reason ? mute(` · ${reason}`) : null}</>;
    }
    case 'broadcast': {
      const [count, title, message] = (e.detail ?? '0||').split('|');
      const c = Number(count);
      return (
        <>
          {e.actor ? person(e.actor) : 'An admin'} broadcast {title ? <Text style={st.person}>“{title}”</Text> : 'a notification'} to {fmt(c)} {c === 1 ? 'person' : 'people'}
          {message ? mute(` · ${message}`) : null}
        </>
      );
    }
    case 'trip': {
      const visits = uniq(g.filter(x => x.type === 'visit').map(x => x.park));
      const posts = g.filter(x => x.type === 'post');
      const bucket = uniq(g.filter(x => x.type === 'bucket').map(x => x.park));
      const badges = uniq(g.filter(x => x.type === 'badge').map(x => x.badge));
      const parts: string[] = [];
      if (visits.length) parts.push(`logged ${visits.length > 3 ? `${visits.length} parks` : listOf(visits)}`);
      if (posts.length) {
        const postParks = uniq(posts.map(p => p.park));
        const sameAsVisits = visits.length > 0 && postParks.every(p => visits.includes(p));
        if (posts.length > 1) parts.push(`shared ${posts.length} posts`);
        else if (posts[0].badge) parts.push(`shared the ${posts[0].badge} badge`);
        else parts.push(sameAsVisits || !postParks[0] ? 'posted' : `posted from ${postParks[0]}`);
      }
      if (bucket.length) parts.push(`added ${bucket.length > 3 ? `${bucket.length} parks` : listOf(bucket)} to their bucket list`);
      if (badges.length) parts.push(`earned ${badges.length > 3 ? `${badges.slice(0, 2).join(', ')} and ${badges.length - 2} more` : listOf(badges)}`);
      const single = posts.length === 1 && g.length === 1 ? posts[0].detail : null;
      return <>{who} {listOf(parts)}{single ? mute(`: “${single}”`) : null}</>;
    }
  }
}

function target(g: ActivityEvent[]): string | null {
  const e = g[0];
  const post = g.find(x => x.post_id != null);
  switch (FAMILY[e.type]) {
    case 'report': return '/admin/reports';
    case 'broadcast': return null;
    case 'joined': case 'friend_request': case 'friends':
      return e.actor ? `/u/${encodeURIComponent(e.actor)}` : null;
    default:
      return post ? `/p/${post.post_id}` : e.actor ? `/u/${encodeURIComponent(e.actor)}` : null;
  }
}

/** One folded row: the sentence, then the park and the time. */
export function ActivityRow({ g, first, when = 'time' }: { g: ActivityEvent[]; first: boolean; when?: 'time' | 'ago' }) {
  const link = useAdminLink();
  const e = g[0];
  const lead = g.find(x => x.type === 'visit') ?? e;
  const href = target(g);
  const spanMin = Math.round((Date.parse(g[0].at) - Date.parse(g[g.length - 1].at)) / 60_000);
  const notified = g.some(x => x.notified);
  const parks = [...new Set(g.filter(x => x.park).map(x => x.park!))];
  const time = when === 'ago' ? agoShort(e.at) : etTime(e.at);
  const meta = [
    parks.length > 1 ? `${parks.length} parks` : parks[0],
    spanMin >= 2 ? `over ${spanMin} min` : null,
    notified ? 'notified' : null,
    time,
  ].filter(Boolean).join(' · ');
  return (
    <Row first={first} onPress={href ? () => link(href) : undefined} style={{ alignItems: 'flex-start' }}>
      <Ionicons
        name={ICON[lead.type]} size={17} style={{ marginTop: 2 }}
        color={colorStr(lead.type === 'report' ? BAD : C.inkMute)}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.rowText}><Sentence g={g} /></Text>
        <Text style={st.rowMeta} numberOfLines={1}>{meta}</Text>
      </View>
    </Row>
  );
}

function agoShort(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Events (newest first) folded and grouped under day headings. */
export function ActivityDays({ events, dayCounts }: { events: ActivityEvent[]; dayCounts?: Map<string, number> }) {
  const today = todayET();
  const days: { day: string; groups: ActivityEvent[][] }[] = [];
  for (const g of fold(events)) {
    const d = days[days.length - 1];
    if (d && d.day === g[0].day) d.groups.push(g);
    else days.push({ day: g[0].day, groups: [g] });
  }
  return (
    <View style={{ gap: 14 }}>
      {days.map(d => {
        const n = dayCounts?.get(d.day) ?? d.groups.reduce((s, g) => s + g.length, 0);
        return (
          <View key={d.day}>
            <Text style={st.dayHead}>
              {dayHeading(d.day, today)}  <Text style={[st.mute, { fontWeight: '500', fontSize: 13 }]}>{fmt(n)} {n === 1 ? 'event' : 'events'}</Text>
            </Text>
            {d.groups.map((g, i) => <ActivityRow key={`${g[0].type}-${g[0].at}-${i}`} g={g} first={i === 0} />)}
          </View>
        );
      })}
    </View>
  );
}
