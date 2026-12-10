import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  UserPlus, MapPin, Bookmark, Image as ImageIcon, Heart, MessageCircle, Award, UserRoundPlus, Users, Flag, Megaphone, Download,
} from 'lucide-react';
import { requireAdmin } from '@/lib/admin';
import { parseAdminRange } from '@/lib/adminRange';
import { ACTIVITY_FILTERS, getActivity, type ActivityEvent, type ActivityType } from '@/lib/adminActivity';
import {
  AdminPageHeader, RangeControl, Panel, StatTile, StatStrip, Comparison, Chips, dayLabel, dayHeading, etTime, fmt, listOf,
} from '@/components/admin/kit';
import { Columns } from '@/components/admin/DashboardCharts';
import { Pagination } from '../Pagination';
import { LiveToggle } from './LiveToggle';

// v3 redesign admin Activity (session 42): the god view. Everything anyone
// did, newest first, grouped by day. A person's burst of the same kind of
// thing folds into one row ("@zack sent friend requests to @a and @b ·
// notified"), and the notifications those events sent are a "notified" note
// on the row, not rows of their own.

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 150;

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

function Row({ g, first }: { g: ActivityEvent[]; first: boolean }) {
  const e = g[0];
  const lead = g.find(x => x.type === 'visit') ?? e;
  const Icon = ICON[lead.type];
  const link = rowLink(g);
  const spanMin = Math.round((Date.parse(g[0].at) - Date.parse(g.at(-1)!.at)) / 60_000);
  const notified = g.some(x => x.notified);
  const alert = e.type === 'report';
  return (
    <div className="grid grid-cols-[18px_1fr_auto] gap-x-3 gap-y-1 md:grid-cols-[18px_1fr_170px_56px_64px]" style={{ alignItems: 'baseline', padding: '9px 0', borderTop: first ? 'none' : '0.5px solid var(--hairline-soft)' }}>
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
      <span className="md:order-none order-last col-start-2 md:col-start-auto" style={{ fontSize: 13, color: 'var(--ink-mute)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        <ParkCell g={g} />
      </span>
      <span className="hidden md:block" style={{ fontSize: 13 }}>
        {link && <Link href={link.href} style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>{link.label}</Link>}
      </span>
      <span style={{ fontSize: 12.5, color: 'var(--ink-mute)', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{etTime(e.at)}</span>
    </div>
  );
}

function DayCount({ n }: { n: number }) {
  return <span style={{ fontWeight: 500, color: 'var(--ink-mute)', fontSize: 12.5 }}>{fmt(n)} {n === 1 ? 'event' : 'events'}</span>;
}

const TILES: { key: string; label: string }[] = [
  { key: 'all', label: 'Events' },
  { key: 'visits', label: 'Visits' },
  { key: 'posts', label: 'Posts' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'joined', label: 'New members' },
];

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<{ range?: string; type?: string; page?: string }> }) {
  if (!(await requireAdmin())) redirect('/');
  const sp = await searchParams;
  const range = parseAdminRange(sp.range);
  const type = ACTIVITY_FILTERS.some(f => f.key === sp.type) ? sp.type! : 'all';
  const page = Math.max(1, Number(sp.page) || 1);
  const a = await getActivity(range, type, page, PAGE_SIZE);
  const b = a.bounds;
  const qs = (t: string) => `?range=${range}${t === 'all' ? '' : `&type=${t}`}`;
  const filterLabel = ACTIVITY_FILTERS.find(f => f.key === type)!.label;

  const groups = fold(a.events);
  const days: { day: string; groups: ActivityEvent[][] }[] = [];
  for (const g of groups) {
    const d = days.at(-1);
    if (d && d.day === g[0].day) d.groups.push(g);
    else days.push({ day: g[0].day, groups: [g] });
  }

  const total = a.series.reduce((s, p) => s + p.count, 0);
  const perDay = new Map(b.unit === 'day' ? a.series.map(p => [p.bucket, p.count]) : []);
  const perUnit = a.series.length ? total / a.series.length : 0;

  return (
    <>
      <AdminPageHeader
        title="Activity"
        subtitle={<>Everything anyone did, newest first. Times are Eastern.</>}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {page === 1 && <LiveToggle />}
            <a
              href={`/api/admin/activity/export${qs(type)}`}
              download
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 10, border: '0.5px solid var(--hairline)', background: 'var(--surface)', color: 'var(--ink-soft)', fontSize: 13.5, fontWeight: 600, textDecoration: 'none' }}
            >
              <Download style={{ width: 15, height: 15 }} strokeWidth={2} /> Export CSV
            </a>
            <RangeControl value={range} basePath="/admin/activity" query={type === 'all' ? '' : `&type=${type}`} />
          </div>
        }
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <StatStrip>
          {TILES.map(t => (
            <StatTile
              key={t.key}
              label={t.label}
              value={fmt(a.counts[t.key] ?? 0)}
              href={`/admin/activity${qs(t.key)}`}
              compare={<Comparison cur={a.counts[t.key] ?? 0} prev={a.prevCounts?.[t.key] ?? null} priorLabel={b.priorLabel} fallback={`Since ${dayLabel(b.start, true)}`} />}
            />
          ))}
        </StatStrip>

        <Panel title={`${type === 'all' ? 'Events' : filterLabel} per ${b.unit}`}>
          <Columns
            points={a.series.map(p => ({ bucket: p.bucket, value: p.count }))}
            unit={b.unit}
            noun={type === 'all' ? 'events' : filterLabel.toLowerCase()}
            average={b.unit === 'day' ? 7 : undefined}
            idle={<>{fmt(total)} in {b.label.toLowerCase()} · {perUnit >= 10 ? Math.round(perUnit) : perUnit.toFixed(1)} a {b.unit} on average</>}
          />
        </Panel>

        <Chips
          label="Event type"
          items={ACTIVITY_FILTERS.map(f => ({ key: f.key, label: f.label, count: a.counts[f.key] ?? 0, href: `/admin/activity${qs(f.key)}`, on: f.key === type }))}
        />

        <Panel>
          {days.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-mute)' }}>Nothing in {b.label.toLowerCase()}.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {days.map(d => (
                <section key={d.day}>
                  <h3 style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: 'var(--ink)', display: 'flex', gap: 8, alignItems: 'baseline' }}>
                    {dayHeading(d.day, b.end)}
                    <DayCount n={perDay.get(d.day) ?? d.groups.reduce((s, g) => s + g.length, 0)} />
                  </h3>
                  {d.groups.map((g, i) => <Row key={`${g[0].type}-${g[0].at}-${i}`} g={g} first={i === 0} />)}
                </section>
              ))}
            </div>
          )}
          {(page > 1 || a.hasMore) && (
            <div style={{ marginTop: 14 }}>
              <Pagination page={page} hasMore={a.hasMore} basePath="/admin/activity" extraParams={`&range=${range}${type === 'all' ? '' : `&type=${type}`}`} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
