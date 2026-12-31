import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NATIONAL_PARK_COUNT } from '@parkquest/types';

// The site's default share card (v2.1 redesign, session 52): the app icon and
// "Chase all 65. Leave your mark." in the v2.1 colors. Pages with their own
// card (parks, posts) override it.
//
// Everything sits in the middle 630×630 square: Google's search results show
// this card as a square thumbnail cut from its center (Dan, Dec 20), so
// anything outside that square never shows there.

export const alt = `ParkQuest: chase all ${NATIONAL_PARK_COUNT} National Parks and leave your mark`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const BG = '#15271D';
const CREAM = '#F2EBDB';
const MUTED = '#B9C4B3';
const ORANGE = '#D8814F';

// Archivo, the site's font, from Google Fonts. The card is built once at
// build time; if the font can't be fetched it falls back to the default.
async function archivo(weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(
      `https://fonts.googleapis.com/css2?family=Archivo:wght@${weight}&text=${encodeURIComponent(text)}`,
    )).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function OGImage() {
  const icon = await readFile(join(process.cwd(), 'public', 'icon-512.png'));
  const iconSrc = `data:image/png;base64,${icon.toString('base64')}`;
  const heavyText = `Chase all ${NATIONAL_PARK_COUNT}.Leave your mark.`;
  const bodyText = 'Stamp a passport for every National Park.';
  const [heavy, body] = await Promise.all([archivo(800, heavyText), archivo(600, bodyText)]);
  const fonts = [
    ...(heavy ? [{ name: 'Archivo', data: heavy, weight: 800 as const, style: 'normal' as const }] : []),
    ...(body ? [{ name: 'Archivo', data: body, weight: 600 as const, style: 'normal' as const }] : []),
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: `linear-gradient(135deg, ${BG} 0%, #1F3D2E 100%)`,
          fontFamily: fonts.length ? 'Archivo' : 'sans-serif',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={iconSrc} width={210} height={210} alt="" style={{ borderRadius: 47 }} />
        <div style={{ fontSize: 66, fontWeight: 800, color: CREAM, letterSpacing: -2, lineHeight: 1.04, marginTop: 34, display: 'flex' }}>
          {`Chase all ${NATIONAL_PARK_COUNT}.`}
        </div>
        <div style={{ fontSize: 66, fontWeight: 800, color: ORANGE, letterSpacing: -2, lineHeight: 1.04, display: 'flex' }}>
          Leave your mark.
        </div>
        <div style={{ fontSize: 26, fontWeight: 600, color: MUTED, marginTop: 22, display: 'flex' }}>
          Stamp a passport for every National Park.
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
