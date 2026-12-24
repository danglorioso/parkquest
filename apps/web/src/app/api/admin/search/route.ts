import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';

// The admin ⌘K palette (v2.1 redesign, session 41): people, parks and posts in
// one search. Admin-only, so private posts and every account are included.
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ people: [], parks: [], posts: [] });
  // Escape LIKE wildcards so "%" or "_" match literally.
  const like = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;

  const [people, parks, posts] = await Promise.all([
    db.execute(sql`
      SELECT username, display_name, avatar_url, to_char(created_at, 'YYYY-MM-DD') AS joined
      FROM user_profiles
      WHERE username ILIKE ${like} OR display_name ILIKE ${like}
      ORDER BY (lower(username) = lower(${q})) DESC, (username ILIKE ${q + '%'}) DESC, created_at DESC
      LIMIT 6
    `),
    db.execute(sql`
      SELECT park_code, name, designation, states, image_url
      FROM parks
      WHERE name ILIKE ${like} OR park_code ILIKE ${q} OR states ILIKE ${like}
      ORDER BY is_national_park DESC, (name ILIKE ${q + '%'}) DESC, name
      LIMIT 6
    `),
    db.execute(sql`
      SELECT po.id, LEFT(po.caption, 120) AS caption, up.username, p.name AS park_name,
             to_char(po.created_at, 'YYYY-MM-DD') AS created
      FROM posts po
      LEFT JOIN user_profiles up ON up.clerk_user_id = po.clerk_user_id
      LEFT JOIN parks p ON p.park_code = po.park_code
      WHERE po.caption ILIKE ${like} OR p.name ILIKE ${like} OR up.username ILIKE ${like}
      ORDER BY po.created_at DESC
      LIMIT 6
    `),
  ]);

  return NextResponse.json({ people: people.rows, parks: parks.rows, posts: posts.rows });
}
