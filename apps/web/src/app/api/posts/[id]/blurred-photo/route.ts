import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { isPostNumber } from '@parkquest/types';
import { db } from '@/lib/db';
import { posts, visits } from '@/lib/db/schema';
import { cleanPhotoUrl } from '@/lib/inputs';
import { extractPhotoUrls } from '@/lib/photoCleanup';
import { visibilityFilter } from '@/lib/postAccess';

// GET /api/posts/:id/blurred-photo — a post's first photo, too blurred to make
// out, for signed-out visitors (lib/blurredPhoto.ts). Always answers as if
// signed out, so it only covers public posts and can be cached for everyone.
const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isPostNumber(id) || Number(id) > 2_147_483_647) return notFound();

  try {
    const [post] = await db
      .select({ photos: posts.photos })
      .from(posts)
      .leftJoin(visits, eq(posts.visit_id, visits.id))
      .where(and(eq(posts.id, Number(id)), visibilityFilter(null)))
      .limit(1);
    // Only fetch photos we host.
    const url = cleanPhotoUrl(extractPhotoUrls(post?.photos)[0]);
    if (!url) return notFound();

    const res = await fetch(url);
    if (!res.ok) return notFound();

    // Shrinking to 24px is what removes the detail; the rest only smooths it.
    const tiny = await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(24, 24, { fit: 'inside' }).png().toBuffer();
    const blurred = await sharp(tiny).resize(480, 480, { fit: 'inside', kernel: 'cubic' }).blur(12).webp({ quality: 70 }).toBuffer();
    return new Response(new Uint8Array(blurred), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Error blurring post photo:', error);
    return new Response('Failed to load photo', { status: 500 });
  }
}
