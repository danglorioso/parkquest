import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { parseHexColor, recolorStampSvg, stampInk, stampPngWidth } from '@parkquest/types';
import { db } from '@/lib/db';
import { parks, parkStamps } from '@/lib/db/schema';
import { drawnStampInk, drawnStampSvg, drawnStampVersion } from '@/lib/drawnStamp';
import { stampViewBoxWidth } from '@/lib/stampSvg';

// GET /api/parks/[park_code]/stamp — a park's full stamp as an image, inked
// for where it's shown: its uploaded art, or the stamp the server draws for a
// park without any (drawnStamp.ts). Public: stamps show on signed-out pages too.
//   ?t=light|dark  ink for that theme (stampInk), from the stamp's own color
//   ?ink=RRGGBB    an exact ink instead, e.g. gold foil on a passport cover
//   ?f=png&w=512   a PNG for the app (expo-image caches it); SVG otherwise
//   ?blur=1        (with f=png) a stamp not earned yet: only a soft smudge of
//                  its shape in the ink, so the art stays a surprise
//   ?v=<version>   cache key; URLs with the current version cache for a year
export async function GET(request: Request, { params }: { params: Promise<{ park_code: string }> }) {
  const { park_code } = await params;
  const url = new URL(request.url);

  const [park] = await db
    .select({
      park_code: parks.park_code, name: parks.name, states: parks.states, designation: parks.designation,
      svg: parkStamps.svg, ink: parkStamps.ink, version: parkStamps.version,
    })
    .from(parks)
    .leftJoin(parkStamps, eq(parkStamps.park_code, parks.park_code))
    .where(eq(parks.park_code, park_code));
  if (!park) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });

  const row = {
    svg: park.svg ?? drawnStampSvg(park),
    ink: park.ink ?? drawnStampInk(park.park_code),
    version: park.version ?? drawnStampVersion(park),
  };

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
    const png = url.searchParams.get('blur') === '1'
      ? await blurredStamp(svg, ink, w)
      : await sharp(Buffer.from(svg), { density: (72 * w) / stampViewBoxWidth(svg) })
        .resize(w, w, { fit: 'contain', background: CLEAR })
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

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * A stamp you haven't earned yet: its shape blurred past reading, in the ink.
 * The stamp is drawn smaller on the canvas so the blur fades out before the
 * edge instead of being cut off there. Only the coverage is blurred, then
 * filled with the ink, so the soft edges don't darken toward black.
 */
async function blurredStamp(svg: string, ink: string, w: number): Promise<Buffer> {
  const inner = Math.round(w * BLUR_INNER);
  const pad = Math.floor((w - inner) / 2);
  const shape = await sharp(Buffer.from(svg), { density: (72 * inner) / stampViewBoxWidth(svg) })
    .resize(inner, inner, { fit: 'contain', background: CLEAR })
    .extend({ top: pad, left: pad, bottom: w - inner - pad, right: w - inner - pad, background: CLEAR })
    .png()
    .toBuffer();
  const alpha = await sharp(shape).extractChannel('alpha').blur(w * BLUR_SIGMA).raw().toBuffer();
  const [r, g, b] = parseHexColor(ink) ?? [58, 58, 58];
  return sharp({ create: { width: w, height: w, channels: 3, background: { r, g, b } } })
    .joinChannel(alpha, { raw: { width: w, height: w, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Share of the canvas the blurred stamp is drawn at, and the blur's sigma as a share of the width. */
const BLUR_INNER = 0.8;
const BLUR_SIGMA = 0.04;
