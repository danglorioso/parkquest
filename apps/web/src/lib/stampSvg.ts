import { createHash } from 'node:crypto';
import { parseHexColor } from '@parkquest/types';

// Full park stamps (see packages/types/src/parkStamps.ts) are uploaded SVG
// files that every visitor's browser and phone then draws, so the server
// never stores the upload as-is. It reads it with a strict tokenizer and
// writes back a fresh copy built only from the elements and attributes a
// one-ink stamp needs, each value checked: no scripts, styles, text, images,
// links or external references can survive, whatever the file contained.

const MAX_BYTES = 600_000;

const ELEMENTS = new Set(['svg', 'defs', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'mask', 'clipPath']);

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?%?$/i;
const NUM_LIST = /^[-+0-9.eE,\s]*$/;
const PATH_D = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/;
const TRANSFORM = /^(\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\([-+0-9.eE,\s]*\)\s*,?)+$/;
const URL_REF = /^url\(#[A-Za-z][A-Za-z0-9_.-]*\)$/;
const PAINT = /^(none|currentColor|white|black|transparent|#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|url\(#[A-Za-z][A-Za-z0-9_.-]*\))$/;
const ID = /^[A-Za-z][A-Za-z0-9_.-]*$/;
const LABEL = /^[^<>"]{0,200}$/;

const enumOf = (...v: string[]) => new RegExp(`^(${v.join('|')})$`);

/** Allowed attributes and the values each may hold. */
const ATTRS: Record<string, RegExp> = {
  id: ID,
  d: PATH_D,
  fill: PAINT,
  stroke: PAINT,
  mask: URL_REF,
  'clip-path': URL_REF,
  transform: TRANSFORM,
  points: NUM_LIST,
  'stroke-dasharray': NUM_LIST,
  'stroke-linejoin': enumOf('miter', 'round', 'bevel', 'arcs', 'miter-clip'),
  'stroke-linecap': enumOf('butt', 'round', 'square'),
  'fill-rule': enumOf('nonzero', 'evenodd'),
  'clip-rule': enumOf('nonzero', 'evenodd'),
  maskUnits: enumOf('userSpaceOnUse', 'objectBoundingBox'),
  maskContentUnits: enumOf('userSpaceOnUse', 'objectBoundingBox'),
  clipPathUnits: enumOf('userSpaceOnUse', 'objectBoundingBox'),
  ...Object.fromEntries(
    ['x', 'y', 'width', 'height', 'r', 'cx', 'cy', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2',
      'stroke-width', 'stroke-miterlimit', 'stroke-dashoffset', 'opacity', 'fill-opacity', 'stroke-opacity']
      .map((a) => [a, NUM]),
  ),
};

/** Root-only attributes. `color` and `xmlns` are written by the server. */
const ROOT_ATTRS: Record<string, RegExp> = {
  viewBox: /^\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+\s*$/,
  'data-stamp-version': /^\d{1,3}$/,
  'data-park-code': /^[a-z0-9-]{1,40}$/,
  role: /^img$/,
  'aria-label': LABEL,
};

// Attributes that are harmless but don't belong in the stored copy.
const IGNORED = new Set(['xmlns', 'xmlns:xlink', 'version', 'color', 'xml:space', 'baseProfile']);

export interface SanitizedStamp {
  svg: string;
  /** The root color: the park's default ink. */
  ink: string;
  /** data-park-code, when the file has one. */
  parkCode: string | null;
  /** Short hash of the stored SVG, for cache-busting image URLs. */
  version: string;
  warnings: string[];
}

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z_:][-A-Za-z0-9_:.]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
const ATTR = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITY = /&(?!(amp|lt|gt|quot|apos|#\d{1,6}|#x[0-9a-fA-F]{1,6});)/;

export function sanitizeStampSvg(input: string): SanitizedStamp | { error: string } {
  if (typeof input !== 'string' || input.length === 0) return { error: 'Empty file' };
  if (input.length > MAX_BYTES) return { error: `File is too big (max ${Math.round(MAX_BYTES / 1000)} KB)` };

  let src = input.replace(/^﻿/, '').trim();
  if (/<!DOCTYPE|<!ENTITY|<!\[CDATA\[/i.test(src)) return { error: 'DOCTYPE, ENTITY and CDATA sections aren’t allowed' };
  src = src.replace(/^<\?xml[^?]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '').trim();

  const out: string[] = [];
  const stack: string[] = [];
  const warnings = new Set<string>();
  const dropped = new Set<string>();
  let ink: string | null = null;
  let parkCode: string | null = null;
  let viewBox: string | null = null;
  let maskDepth = 0;
  let pos = 0;

  while (pos < src.length) {
    const lt = src.indexOf('<', pos);
    const between = src.slice(pos, lt === -1 ? src.length : lt);
    if (between.trim()) return { error: 'Text outside tags isn’t allowed — convert text to outlines' };
    if (lt === -1) break;

    TAG.lastIndex = lt;
    const m = TAG.exec(src);
    if (!m) return { error: `Couldn’t read the tag at character ${lt}` };
    pos = TAG.lastIndex;
    const [, closing, name, rawAttrs, selfClosing] = m;

    if (!ELEMENTS.has(name)) return { error: `<${name}> isn’t allowed in a stamp (only shapes, groups, masks and clip paths)` };

    if (closing) {
      if (stack.pop() !== name) return { error: `Mismatched </${name}>` };
      if (name === 'mask' || name === 'clipPath') maskDepth--;
      out.push(`</${name}>`);
      continue;
    }

    const isRoot = out.length === 0;
    if (isRoot !== (name === 'svg')) return { error: isRoot ? 'The file must start with <svg>' : 'Nested <svg> isn’t allowed' };
    if (!isRoot && stack.length === 0) return { error: 'Only one root <svg> is allowed' };

    const attrs: string[] = [];
    for (const a of rawAttrs.matchAll(ATTR)) {
      const key = a[1];
      const value = a[2] ?? a[3] ?? '';
      if (/[<>]/.test(value) || ENTITY.test(value)) return { error: `Unsafe characters in ${key} on <${name}>` };
      if (isRoot && key === 'color') { ink = parseHexColor(value) ? value : null; continue; }
      if (isRoot && key === 'data-park-code') parkCode = value;
      if (isRoot && key === 'viewBox') viewBox = value.trim();
      if (IGNORED.has(key) || (isRoot && (key === 'width' || key === 'height'))) continue;
      const rule = (isRoot ? ROOT_ATTRS[key] : undefined) ?? ATTRS[key];
      if (!rule) { dropped.add(key); continue; }
      if (!rule.test(value)) return { error: `Unexpected ${key}="${value.slice(0, 40)}" on <${name}>` };
      const invisible = /\sopacity\s*=\s*["']0(\.0*)?["']/.test(rawAttrs);
      if (maskDepth === 0 && !invisible && (key === 'fill' || key === 'stroke') && !/^(none|currentColor|transparent|url\()/.test(value)) {
        warnings.add(`A shape is painted ${value} instead of currentColor, so it won’t change color in dark mode`);
      }
      attrs.push(`${key}="${value}"`);
    }

    if (isRoot) {
      if (!viewBox) return { error: 'The <svg> needs a viewBox' };
      if (!ink) return { error: 'The <svg> needs a color="#RRGGBB" with the park’s ink' };
      out.push(`<svg color="${ink.toUpperCase()}" xmlns="http://www.w3.org/2000/svg"${attrs.length ? ' ' + attrs.join(' ') : ''}>`);
    } else {
      out.push(`<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}${selfClosing ? '/' : ''}>`);
    }
    if (!selfClosing) {
      stack.push(name);
      if (name === 'mask' || name === 'clipPath') maskDepth++;
    } else if (isRoot) {
      return { error: 'The <svg> is empty' };
    }
  }

  if (stack.length) return { error: `Unclosed <${stack[stack.length - 1]}>` };
  if (out.length < 3) return { error: 'The stamp has no shapes' };
  if (!/currentColor/.test(out.join(''))) warnings.add('Nothing uses currentColor, so the ink can’t change for dark mode');
  if (dropped.size) warnings.add(`Ignored attributes: ${[...dropped].slice(0, 8).join(', ')}`);

  const svg = out.join('');
  return {
    svg,
    ink: ink!.toUpperCase(),
    parkCode,
    version: createHash('sha256').update(svg).digest('hex').slice(0, 12),
    warnings: [...warnings],
  };
}

/** The viewBox width of a stored stamp, for rasterizing it at a given pixel size. */
export function stampViewBoxWidth(svg: string): number {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1].trim().split(/[\s,]+/).map(Number);
  return vb && vb.length === 4 && vb[2] > 0 ? vb[2] : 400;
}
