// Private posts are seen only by their author (v2.1 redesign, design v2.1.1 §2.1.1.5).
//
// As the dev test user A (pqtest), logs a private visit at a park A has never
// logged, makes its post (the post row itself left public, so the visit's
// visibility is what has to hide it), then checks that the post:
//   - shows in A's own feed, A's feed filtered to A, and A's park feed;
//   - never shows for user B (tom_dev): B's feed, B's view of A's profile
//     (feed?author=, /api/posts?userId=, /api/users/:username), the park's
//     posts, the post itself and its comments;
//   - never shows signed out: the same public endpoints;
//   - sent no notifications.
// Then deletes the post and the visit through the API, revokes both sessions
// and checks the rows are gone.
//
// Writes to the database in DATABASE_URL (one visit and one post, both
// removed at the end). Needs a local server running this branch:
//   cd apps/web && npx next dev -p 3999
//   node --env-file=.env.local scripts/test-private-posts.mjs [http://localhost:3999]

import { neon } from '@neondatabase/serverless';

const BASE = process.argv[2] ?? 'http://localhost:3999';
// Both must be users in the dev Clerk instance (the local server's keys).
const A = 'user_3F46fPfpqULGC1Hyro8gyzKK9py'; // pqtest (profile @pqtest_k9py)
const B = 'user_3FrkgJ7lV9vrSeJPuRDMzm5MXmi'; // tom_dev
const SK = process.env.CLERK_SECRET_KEY;
if (!SK?.startsWith('sk_test_')) throw new Error('Needs the dev Clerk secret key (sk_test_) in .env.local');
const sql = neon(process.env.DATABASE_URL);

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};

async function clerk(path, body) {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw new Error(`Clerk ${path}: ${res.status}`);
  return res.json();
}

async function session(userId) {
  const s = await clerk('/sessions', { user_id: userId });
  return {
    id: s.id,
    token: async () => (await clerk(`/sessions/${s.id}/tokens`, { expires_in_seconds: 300 })).jwt,
  };
}

async function api(path, sess, init = {}) {
  const headers = { 'Content-Type': 'application/json', ...(init.headers ?? {}) };
  if (sess) headers.Authorization = `Bearer ${await sess.token()}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  let body = null;
  try { body = await res.json(); } catch { /* empty */ }
  return { status: res.status, body };
}

const ids = list => (Array.isArray(list) ? list : []).map(p => Number(p.id));
// /api/parks/:code/posts answers { yours, community }.
const parkIds = body => [...ids(body?.yours), ...ids(body?.community)];

const [{ username: aName }] = await sql`SELECT username FROM user_profiles WHERE clerk_user_id = ${A}`;
const [park] = await sql`
  SELECT park_code FROM parks p
  WHERE NOT EXISTS (SELECT 1 FROM visits v WHERE v.clerk_user_id = ${A} AND v.park_code = p.park_code)
  ORDER BY p.park_code LIMIT 1`;
if (!park) throw new Error('A has logged every park; pick another test user');
const parkCode = park.park_code;
console.log(`A = @${aName}, park = ${parkCode}, server = ${BASE}\n`);

const sa = await session(A);
const sb = await session(B);
let visitId = null;
let postId = null;

try {
  const today = new Date().toISOString().slice(0, 10);
  const v = await api('/api/visits', sa, {
    method: 'POST',
    body: JSON.stringify({ park_code: parkCode, visited_date: today, title: 'Private post test', visibility: 'private' }),
  });
  visitId = v.body?.visit?.id ?? null;
  check(v.status === 200 && visitId && v.body.visit.visibility === 'private', 'A logs a private visit');

  const p = await api('/api/posts', sa, {
    method: 'POST',
    body: JSON.stringify({ visit_id: visitId, park_code: parkCode, caption: 'Private post test' }),
  });
  postId = p.body?.post?.id ?? p.body?.id ?? null;
  if (!postId) {
    const [row] = await sql`SELECT id FROM posts WHERE visit_id = ${visitId} AND clerk_user_id = ${A}`;
    postId = row?.id ?? null;
  }
  check([200, 201].includes(p.status) && postId, `A makes the visit's post (#${postId})`);
  if (!postId) throw new Error('No post to test');

  // A sees it everywhere it belongs
  const aFeed = await api('/api/feed?limit=50', sa);
  const aMine = aFeed.body?.find?.(x => Number(x.id) === postId);
  check(!!aMine, "A's feed has it");
  check(aMine?.visibility === 'private', "A's feed marks it private");
  check(ids((await api(`/api/feed?author=${A}&limit=50`, sa)).body).includes(postId), "A's own profile feed has it");
  check(ids((await api(`/api/feed?park=${parkCode}&limit=50`, sa)).body).includes(postId), "A's park feed (Community → You) has it");
  check(ids((await api(`/api/parks/${parkCode}/posts`, sa)).body?.yours).includes(postId), "A's park page posts (You) have it");
  check((await api(`/api/posts/${postId}`, sa)).status === 200, 'A can open it');

  // B never sees it
  check(!ids((await api('/api/feed?limit=50', sb)).body).includes(postId), "B's feed doesn't have it");
  check(!ids((await api(`/api/feed?author=${A}&limit=50`, sb)).body).includes(postId), "B's view of A's profile feed doesn't have it");
  check(!ids((await api(`/api/feed?park=${parkCode}&limit=50`, sb)).body).includes(postId), "B's park feed doesn't have it");
  check(!ids((await api(`/api/posts?userId=${A}&limit=50`, sb)).body).includes(postId), '/api/posts?userId=A as B doesn\'t have it');
  check(!parkIds((await api(`/api/parks/${parkCode}/posts`, sb)).body).includes(postId), "the park's posts as B don't have it");
  check(!ids((await api(`/api/users/${aName}`, sb)).body?.recent_posts).includes(postId), "A's profile as B doesn't have it");
  check((await api(`/api/posts/${postId}`, sb)).status !== 200, 'B can\'t open it');
  check((await api(`/api/comments?postId=${postId}`, sb)).status === 404, 'B can\'t read its comments');

  // Signed out never sees it
  check((await api('/api/feed?limit=50', null)).status === 401, 'the feed needs sign-in');
  const outPosts = await api(`/api/posts?userId=${A}&limit=50`, null);
  check(outPosts.status === 401 || !ids(outPosts.body).includes(postId), '/api/posts?userId=A signed out doesn\'t have it');
  check(!parkIds((await api(`/api/parks/${parkCode}/posts`, null)).body).includes(postId), "the park's posts signed out don't have it");
  check(!ids((await api(`/api/users/${aName}`, null)).body?.recent_posts).includes(postId), "A's profile signed out doesn't have it");
  check((await api(`/api/posts/${postId}`, null)).status !== 200, 'signed out can\'t open it');

  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM notifications WHERE post_id = ${postId} OR visit_id = ${visitId}`;
  check(n === 0, 'no notifications were sent');
} finally {
  if (postId) await api(`/api/posts/${postId}`, sa, { method: 'DELETE' });
  if (visitId) await api(`/api/visits?park_code=${parkCode}`, sa, { method: 'DELETE' });
  await clerk(`/sessions/${sa.id}/revoke`).catch(() => {});
  await clerk(`/sessions/${sb.id}/revoke`).catch(() => {});
  const left = await sql`
    SELECT 'post' AS kind, id FROM posts WHERE id = ${postId ?? 0}
    UNION ALL SELECT 'visit', id FROM visits WHERE id = ${visitId ?? 0}`;
  check(left.length === 0, `cleaned up${left.length ? `: still there ${JSON.stringify(left)}` : ''}`);
}

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
