import { and, eq } from 'drizzle-orm';
import { isPostNumber } from '@parkquest/types';
import { db } from '@/lib/db';
import { posts, visits } from '@/lib/db/schema';
import { cleanPhotoUrl } from '@/lib/inputs';
import { extractPhotoUrls } from '@/lib/photoCleanup';
import { visibilityFilter } from '@/lib/postAccess';

// GET /api/posts/:id/photos/:n: a public post's photo, for a signed-out visitor
// who opened it by its number (lib/blurredPhoto.ts). Always answers
// as if signed out, so it can be cached for everyone.
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  if (!isPostNumber(id) || Number(id) > 2_147_483_647 || !/^\d{1,2}$/.test(n)) return notFound();

  try {
    const [post] = await db
      .select({ photos: posts.photos })
      .from(posts)
      .leftJoin(visits, eq(posts.visit_id, visits.id))
      .where(and(eq(posts.id, Number(id)), visibilityFilter(null)))
      .limit(1);
    // Only fetch photos we host.
    const url = cleanPhotoUrl(extractPhotoUrls(post?.photos)[Number(n)]);
    if (!url) return notFound();

    const res = await fetch(url);
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !res.body || !/^image\/(jpeg|png|webp)$/.test(type)) return notFound();
    return new Response(res.body, {
      headers: {
        'Content-Type': type,
        // A day at most, as with the blurred copy, since a post can be made private.
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Error loading post photo:', error);
    return new Response('Failed to load photo', { status: 500 });
  }
}
