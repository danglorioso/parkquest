import Link from 'next/link';
import {
  UserPlus, MapPin, Bookmark, Image as ImageIcon, Heart, MessageCircle, Award, UserRoundPlus, Users, Flag, Megaphone,
} from 'lucide-react';
import type { ActivityEvent, ActivityType } from '@/lib/adminActivity';
import { dayHeading, etTime, fmt, listOf } from '@/components/admin/kit';

// The admin activity log's rows (v2.1 redesign, session 42), used by Activity,
// a person's page, and the dashboard's Latest activity. A person's burst of the
// same kind of thing folds into one row ("@zack sent friend requests to @a and
// @b · notified"), and the notifications those events sent are a "notified"
// note on the row, not rows of their own.

type Family = 'trip' | 'like' | 'comment' | 'friend_request' | 'friends' | 'joined' | 'report' | 'broadcast';

const FAMILY: Record<ActivityType, Family> = {
  visit: 'trip', bucket: 'trip', post: 'trip', badge: 'trip',
  like: 'like', comment: 'comment', friend_request: 'friend_request', friends: 'friends',
  joined: 'joined', report: 'report', broadcast: 'broadcast',
};

const ICON: Record<ActivityType, typeof UserPlus> = {
  joined: UserPlus, visit: MapPin, bucket: Bookmark, post: ImageIcon, like: Heart, comment: MessageCircle,
  badge: Award, friend_request: UserRoundPlus, friends: Users, report: Flag, broadcast: Megaphone,
};

const FOLDABLE = new Set<Family>(['trip', 'like', 'comment', 'friend_request', 'friends']);

/** Consecutive events by one person, of one family, each within 10 minutes of the next. */
function fold(events: ActivityEvent[]): ActivityEvent[][] {
  const groups: ActivityEvent[][] = [];
  for (const e of events) {
    const g = groups.at(-1);
    const last = g?.at(-1);
    if (g && last && FOLDABLE.has(FAMILY[e.type]) && FAMILY[e.type] === FAMILY[g[0].type] && e.actor && e.actor === last.actor
      && e.day === last.day && Math.abs(Date.parse(last.at) - Date.parse(e.at)) < 10 * 60_000) {
      g.push(e);
    } else {
      groups.push([e]);
    }
  }
  return groups;
}

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];

function Person({ u }: { u: string | null }) {
  if (!u) return <b style={{ fontWeight: 650, color: 'var(--ink)' }}>Someone</b>;
  return (
    <Link href={`/admin/users/${encodeURIComponent(u)}`} className="pq-admin-person" style={{ fontWeight: 650, color: 'var(--ink)', textDecoration: 'none' }}>
      @{u}
    </Link>
  );
}

function People({ users, self }: { users: string[]; self: string | null }) {
  return (
    <>
      {users.map((u, i) => (
        <span key={u}>
          {i > 0 && (i === users.length - 1 ? ' and ' : ', ')}
          {u === self ? 'themself' : <Person u={u} />}
        </span>
      ))}
    </>
  );
}

function sentence(g: ActivityEvent[]): React.ReactNode {
  const e = g[0];
  const who = <Person u={e.actor} />;
  const targets = uniq(g.map(x => x.target));
  const n = g.length;
  switch (FAMILY[e.type]) {
    case 'joined':
      return <>{who} joined ParkQuest</>;
    case 'like':
      if (targets.length === 1 && targets[0] === e.actor) return <>{who} liked {n > 1 ? `${n} of their own posts` : 'their own post'}</>;
      return n === 1
        ? <>{who} liked <Person u={e.target} />’s post</>
        : <>{who} liked {n} posts by <People users={targets} self={e.actor} /></>;
    case 'comment':
      return n === 1
        ? <>{who} commented on {e.target === e.actor ? 'their own' : <><Person u={e.target} />’s</>} post{e.detail && <span style={{ color: 'var(--ink-mute)' }}>: “{e.detail}”</span>}</>
        : <>{who} left {n} comments on posts by <People users={targets} self={e.actor} /></>;
    case 'friend_request':
      return <>{who} sent {targets.length > 1 ? 'friend requests' : 'a friend request'} to <People users={targets} self={e.actor} /></>;
    case 'friends':
      return <>{who} accepted {targets.length > 1 ? 'friend requests from' : ''} <People users={targets} self={e.actor} />{targets.length > 1 ? '' : '’s friend request'}</>;
    case 'report': {
      const [kind, reason] = (e.detail ?? 'post · other').split(' · ');
      return <>{who} reported a {kind} <span style={{ color: 'var(--ink-mute)' }}>· {reason}</span></>;
    }
    case 'broadcast': {
      const [count, title, message] = (e.detail ?? '0||').split('|');
      return (
        <>
          {e.actor ? <Person u={e.actor} /> : 'An admin'} broadcast {title ? <b style={{ fontWeight: 650, color: 'var(--ink)' }}>“{title}”</b> : 'a notification'} to {fmt(Number(count))} {Number(count) === 1 ? 'person' : 'people'}
          {message && <span style={{ color: 'var(--ink-mute)' }}> · {message}</span>}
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
      return <>{who} {listOf(parts)}{single && <span style={{ color: 'var(--ink-mute)' }}>: “{single}”</span>}</>;
    }
  }
}

function rowLink(g: ActivityEvent[]): { href: string; label: string } | null {
  const e = g[0];
  const post = g.find(x => x.post_id != null);
  switch (FAMILY[e.type]) {
    case 'report': return { href: '/admin/reports', label: 'Reports' };
    case 'broadcast': return { href: '/admin/notifications', label: 'Broadcast' };
    case 'joined': case 'friend_request': case 'friends':
      return e.actor ? { href: `/admin/users/${encodeURIComponent(e.actor)}`, label: 'Person' } : null;
    default:
      return post ? { href: `/p/${post.post_id}`, label: 'Post' } : e.actor ? { href: `/admin/users/${encodeURIComponent(e.actor)}`, label: 'Person' } : null;
  }
}

function ParkCell({ g }: { g: ActivityEvent[] }) {
  const parks = [...new Map(g.filter(x => x.park && x.park_code).map(x => [x.park_code!, x.park!])).entries()];
  if (!parks.length) return null;
  if (parks.length > 1) return <span>{parks.length} parks</span>;
  const [code, name] = parks[0];
  return (
    <Link href={`/admin/parks?edit=${code}`} className="pq-admin-person" style={{ color: 'var(--ink-soft)', textDecoration: 'none' }}>{name}</Link>
  );
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** `compact` is for the dashboard's narrower panel: the park and link go under the sentence, and the time is how long ago. */
export function Row({ g, first, compact = false }: { g: ActivityEvent[]; first: boolean; compact?: boolean }) {
  const e = g[0];
  const lead = g.find(x => x.type === 'visit') ?? e;
  const Icon = ICON[lead.type];
  const link = rowLink(g);
  const hasPark = g.some(x => x.park && x.park_code);
  // The name is already a link, so a compact row leaves out "Person".
  const inline = compact && link && link.label !== 'Person';
  const spanMin = Math.round((Date.parse(g[0].at) - Date.parse(g.at(-1)!.at)) / 60_000);
  const notified = g.some(x => x.notified);
  const alert = e.type === 'report';
  const open = link && <Link href={link.href} style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>{link.label}</Link>;
  return (
    <div className={`grid grid-cols-[18px_1fr_auto] gap-x-3 ${compact ? '' : 'gap-y-1 md:grid-cols-[18px_1fr_170px_56px_64px]'}`} style={{ alignItems: 'baseline', padding: '9px 0', borderTop: first ? 'none' : '0.5px solid var(--hairline-soft)' }}>
      <Icon style={{ width: 16, height: 16, color: alert ? 'var(--destructive)' : 'var(--ink-mute)', alignSelf: 'center' }} strokeWidth={1.9} />
      <div style={{ minWidth: 0, fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
        {sentence(g)}
        {(notified || spanMin >= 2) && (
          <span style={{ color: 'var(--ink-mute)' }}>
            {spanMin >= 2 && ` · over ${spanMin} min`}
            {notified && ' · notified'}
          </span>
        )}
      </div>
      <span className={compact ? 'order-last col-start-2' : 'md:order-none order-last col-start-2 md:col-start-auto'} style={{ fontSize: 13, color: 'var(--ink-mute)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        <ParkCell g={g} />
        {inline && <>{hasPark && ' · '}{open}</>}
      </span>
      {!compact && <span className="hidden md:block" style={{ fontSize: 13 }}>{open}</span>}
      <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{compact ? ago(e.at) : etTime(e.at)}</span>
    </div>
  );
}

function DayCount({ n }: { n: number }) {
  return <span style={{ fontWeight: 500, color: 'var(--ink-mute)', fontSize: 12.5 }}>{fmt(n)} {n === 1 ? 'event' : 'events'}</span>;
}

/** The newest rows without day headings, for the dashboard. */
export function LatestRows({ events }: { events: ActivityEvent[] }) {
  return <>{fold(events).map((g, i) => <Row key={`${g[0].type}-${g[0].at}-${i}`} g={g} first={i === 0} compact />)}</>;
}

/** Events (newest first) folded and grouped under day headings. */
export function ActivityDays({ events, today, dayCounts }: { events: ActivityEvent[]; today: string; dayCounts?: Map<string, number> }) {
  const days: { day: string; groups: ActivityEvent[][] }[] = [];
  for (const g of fold(events)) {
    const d = days.at(-1);
    if (d && d.day === g[0].day) d.groups.push(g);
    else days.push({ day: g[0].day, groups: [g] });
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {days.map(d => (
        <section key={d.day}>
          <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: 'var(--ink)', display: 'flex', gap: 8, alignItems: 'baseline' }}>
            {dayHeading(d.day, today)}
            <DayCount n={dayCounts?.get(d.day) ?? d.groups.reduce((s, g) => s + g.length, 0)} />
          </h3>
          {d.groups.map((g, i) => <Row key={`${g[0].type}-${g[0].at}-${i}`} g={g} first={i === 0} />)}
        </section>
      ))}
    </div>
  );
}
