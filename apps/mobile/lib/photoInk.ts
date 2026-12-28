import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { liquidGlassAvailable } from '@/lib/glass';

// Dark or light icons for the clear glass buttons that float over photos
// (park page, journal entry, Explore's picks, a collection's banner). Each
// button reads the part of the photo that's actually behind it, so one over
// bright snow goes dark while one over dark trees beside it stays light.
//
// The photo is shrunk to a tiny copy, from the file already saved on the
// phone when there is one, and described by a detailed blurhash, which can be
// evaluated at any point without touching pixels.

export const LIGHT_INK = '#FFFBF1';
export const DARK_INK = '#26231C';

/** An icon's color meaning, in the shade that reads with this ink. */
export const visitedInk = (ink: string) => (ink === DARK_INK ? '#1F5C36' : '#7CD99B');
export const bucketInk = (ink: string) => (ink === DARK_INK ? '#7A4B0C' : '#F0C27A');

/** Brighter than this behind a button (0 to 1), and its icon goes dark. */
const BRIGHT = 0.52;
const SAMPLE_PX = 96;

interface Sample { hash: string; ratio: number }
// Kept for the session: heroes rotate every few seconds through the same few.
const samples = new Map<string, Promise<Sample | null>>();

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function readSample(url: string): Promise<Sample | null> {
  // nps.gov resizes on request, so a photo that isn't saved yet is a few KB.
  const small = /[?&]width=\d+/.test(url) ? url.replace(/([?&]width=)\d+/, '$1200') : null;
  let path = await Image.getCachePathAsync(url).catch(() => null);
  // Any other photo is on its way to the screen: use that download.
  for (let i = 0; !path && !small && i < 25; i++) {
    await wait(120);
    path = await Image.getCachePathAsync(url).catch(() => null);
  }
  const uri = path ? (path.startsWith('file:') ? path : `file://${path}`) : small ?? url;
  const image = await Image.loadAsync({ uri }, { maxWidth: SAMPLE_PX, maxHeight: SAMPLE_PX });
  const hash = await Image.generateBlurhashAsync(image, [9, 9]);
  return hash ? { hash, ratio: image.width / image.height } : null;
}

function sampleOf(url: string): Promise<Sample | null> {
  let s = samples.get(url);
  if (!s) {
    s = readSample(url).catch(() => null);
    samples.set(url, s);
    // One that failed (no signal) can be tried again later.
    s.then(v => { if (!v) samples.delete(url); });
  }
  return s;
}

const B83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
function linearToSrgb(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/** How bright a blurhash is at a point (x and y from 0 to 1), 0 to 1. */
function blurhashLumaAt(hash: string, x: number, y: number): number {
  const b83 = (s: string) => { let v = 0; for (const ch of s) v = v * 83 + B83.indexOf(ch); return v; };
  const sizeFlag = B83.indexOf(hash[0]);
  const numX = (sizeFlag % 9) + 1;
  const numY = Math.floor(sizeFlag / 9) + 1;
  const maxAc = (B83.indexOf(hash[1]) + 1) / 166;
  // AC values are quantized to 19 levels per channel with a signed-square curve
  const ac = (q: number) => { const t = (q - 9) / 9; return Math.sign(t) * t * t * maxAc; };
  let r = 0, g = 0, b = 0;
  for (let j = 0; j < numY; j++) {
    for (let i = 0; i < numX; i++) {
      const basis = Math.cos(Math.PI * i * x) * Math.cos(Math.PI * j * y);
      const idx = i + j * numX;
      if (idx === 0) {
        const v = b83(hash.slice(2, 6));
        r += srgbToLinear((v >> 16) & 255) * basis;
        g += srgbToLinear((v >> 8) & 255) * basis;
        b += srgbToLinear(v & 255) * basis;
      } else {
        const v = b83(hash.slice(4 + idx * 2, 6 + idx * 2));
        r += ac(Math.floor(v / 361)) * basis;
        g += ac(Math.floor(v / 19) % 19) * basis;
        b += ac(v % 19) * basis;
      }
    }
  }
  return 0.299 * linearToSrgb(r) + 0.587 * linearToSrgb(g) + 0.114 * linearToSrgb(b);
}

export interface PhotoBox {
  /** The photo's box on screen; the photo covers it. */
  width: number;
  height: number;
  /** Which part of a tall photo shows. */
  position?: 'center' | 'top';
  /** How much a black fade over the photo darkens it at the buttons, 0 to 1. */
  dim?: number;
}

/**
 * The ink for each button over a photo. `spots` are the buttons' centers
 * within the box; the inks come back in the same order. Light until the photo
 * has been read, and always light without Liquid Glass, whose fallback
 * circles are dark.
 */
export function usePhotoInk(url: string | null | undefined, box: PhotoBox, spots: { x: number; y: number }[]): string[] {
  const [bright, setBright] = useState<boolean[]>([]);
  const { width, height, position = 'center', dim = 0 } = box;
  const latest = useRef(spots);
  latest.current = spots;
  const key = spots.map(s => `${Math.round(s.x)},${Math.round(s.y)}`).join(' ');

  useEffect(() => {
    if (!liquidGlassAvailable) return;
    if (!url || !width || !height) { setBright([]); return; }
    let cancelled = false;
    sampleOf(url).then(sample => {
      if (cancelled) return;
      if (!sample) { setBright([]); return; }
      const w = Math.max(width, height * sample.ratio);
      const h = w / sample.ratio;
      const offX = (w - width) / 2;
      const offY = position === 'top' ? 0 : (h - height) / 2;
      const at = (v: number) => Math.min(Math.max(v, 0), 1);
      setBright(latest.current.map(({ x, y }) => {
        // Averaged over the button's area (44pt round).
        let sum = 0;
        for (const dx of [-14, 0, 14]) for (const dy of [-14, 0, 14]) {
          sum += blurhashLumaAt(sample.hash, at((x + dx + offX) / w), at((y + dy + offY) / h));
        }
        return (sum / 9) * (1 - dim) > BRIGHT;
      }));
    });
    return () => { cancelled = true; };
  }, [url, width, height, position, dim, key]);

  return spots.map((_, i) => (bright[i] ? DARK_INK : LIGHT_INK));
}
