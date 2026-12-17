import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { parseHexColor, recolorStampSvg, stampInk, stampPngWidth } from '@parkquest/types';
import { db } from '@/lib/db';
import { parkStamps } from '@/lib/db/schema';
import { stampViewBoxWidth } from '@/lib/stampSvg';

// GET /api/parks/[park_code]/stamp — a park's full stamp as an image, inked
// for where it's shown. Public: stamps show on signed-out pages too.
//   ?t=light|dark  ink for that theme (stampInk), from the stamp's own color
//   ?ink=RRGGBB    an exact ink instead, e.g. gold foil on a passport cover
//   ?f=png&w=512   a PNG for the app (expo-image caches it); SVG otherwise
//   ?v=<version>   cache key; URLs with the current version cache for a year
export async function GET(request: Request, { params }: { params: Promise<{ park_code: string }> }) {
  const { park_code } = await params;
  const url = new URL(request.url);

  const [row] = await db
    .select({ svg: parkStamps.svg, ink: parkStamps.ink, version: parkStamps.version })
    .from(parkStamps)
    .where(eq(parkStamps.park_code, park_code));
  if (!row) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });

  const inkParam = url.searchParams.get('ink');
  const theme = url.searchParams.get('t') === 'dark' ? 'dark' : 'light';
  const ink = inkParam && parseHexColor(inkParam) ? `#${inkParam}` : stampInk(row.ink, theme);
  const svg = recolorStampSvg(row.svg, ink);

  // A URL naming the current version never changes; anything else (no or an
  // old version) is only cached briefly, so a re-upload shows up soon.
  const cache = url.searchParams.get('v') === row.version
    ? 'public, max-age=31536000, s-maxage=31536000, immutable'
    : 'public, max-age=300, s-maxage=300';

  if (url.searchParams.get('f') === 'png') {
    const w = stampPngWidth(Number(url.searchParams.get('w')) || 512);
    const png = await sharp(Buffer.from(svg), { density: (72 * w) / stampViewBoxWidth(svg) })
      .resize(w, w, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
    });
  }

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
      // Opened directly, the SVG still can't run or load anything.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
