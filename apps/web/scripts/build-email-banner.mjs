// Builds public/email/welcome-stamps.png, the welcome email's row of park
// stamps, from the live stamp images (GET /api/parks/<code>/stamp, public).
// Run it again after changing the parks or after a stamp is re-uploaded:
//
//   node apps/web/scripts/build-email-banner.mjs
//
// The stamps sit on a strip of passport paper, so the image reads the same in
// light and dark mode, the way the passport's paper stays cream in the app.
// It's drawn at 3x for a 396-point-wide email card.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SITE = 'https://parkquest.me';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/email/welcome-stamps.png');

const SCALE = 3;
const WIDTH = 396 * SCALE;
const HEIGHT = 124 * SCALE;
const RADIUS = 14 * SCALE;
const PAD = 12 * SCALE;
const STAMP = 90 * SCALE;
const PAPER = '#F2EBDB';

// Four parks with different inks, tilted a little as if stamped by hand.
// Keep the email's alt text (WELCOME_BANNER_ALT in src/lib/emails.ts) in step.
const STAMPS = [
  { code: 'yell', rotate: -6, dy: 3 },
  { code: 'grca', rotate: 4, dy: -3 },
  { code: 'yose', rotate: -3, dy: 4 },
  { code: 'acad', rotate: 5, dy: -2 },
];

const step = (WIDTH - 2 * PAD - STAMP) / (STAMPS.length - 1);
const layers = await Promise.all(
  STAMPS.map(async ({ code, rotate, dy }, i) => {
    const res = await fetch(`${SITE}/api/parks/${code}/stamp?t=light&f=png&w=${STAMP}`);
    if (!res.ok) throw new Error(`${code}: ${res.status}`);
    const input = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(STAMP, STAMP)
      .rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const { width, height } = await sharp(input).metadata();
    const cx = PAD + STAMP / 2 + i * step;
    const cy = HEIGHT / 2 + dy * SCALE;
    return { input, left: Math.round(cx - width / 2), top: Math.round(cy - height / 2), blend: 'multiply' };
  })
);

const paper = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: PAPER } })
  .composite(layers)
  .png()
  .toBuffer();
const corners = Buffer.from(
  `<svg width="${WIDTH}" height="${HEIGHT}"><rect width="${WIDTH}" height="${HEIGHT}" rx="${RADIUS}" fill="#fff"/></svg>`
);
const png = await sharp(paper)
  .composite([{ input: corners, blend: 'dest-in' }])
  .png({ compressionLevel: 9, palette: true, quality: 90 })
  .toBuffer();

writeFileSync(OUT, png);
console.log(`Wrote ${OUT} (${WIDTH}x${HEIGHT}, ${Math.round(png.length / 1024)} KB)`);
