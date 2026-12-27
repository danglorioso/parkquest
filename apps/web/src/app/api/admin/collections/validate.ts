import type { CollectionInput, CollectionKind } from '@parkquest/types';
import { isMonthDay } from '@/lib/season';

const KINDS: CollectionKind[] = ['parks', 'near_you'];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const ICON = /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/;
const MAX_SORT_ORDER = 10_000;

const trimmed = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns a cleaned-up collection, or a message saying what's wrong. It doesn't
 * check that the park codes exist: the routes do, against the parks table.
 */
export function validateCollection(body: unknown): CollectionInput | string {
  if (typeof body !== 'object' || body === null) return 'Invalid payload';
  const b = body as Record<string, unknown>;

  const name = trimmed(b.name);
  if (!name || name.length > 100) return 'Name is required (max 100 chars)';

  const subtitle = trimmed(b.subtitle);
  if (!subtitle || subtitle.length > 100) return 'Subtitle is required (max 100 chars)';

  const description = trimmed(b.description);
  if (!description || description.length > 500) return 'Description is required (max 500 chars)';

  const icon = trimmed(b.icon);
  if (!ICON.test(icon)) return 'Icon is required (letters, numbers, _ and -, max 40 chars)';

  const { color_start, color_end } = b;
  if (typeof color_start !== 'string' || !HEX_COLOR.test(color_start)) return 'Start color must be hex, like #3A2E5C';
  if (typeof color_end !== 'string' || !HEX_COLOR.test(color_end)) return 'End color must be hex, like #15122A';

  if (b.banner_image != null && typeof b.banner_image !== 'string') return 'Banner image must be a URL';
  const banner_image = trimmed(b.banner_image) || null;
  if (banner_image && (banner_image.length > 2000 || !isHttpsUrl(banner_image))) {
    return 'Banner image must be an https URL (max 2000 chars)';
  }

  const kind = b.kind as CollectionKind;
  if (!KINDS.includes(kind)) return `Kind must be one of: ${KINDS.join(', ')}`;

  if (typeof b.enabled !== 'boolean') return 'Enabled must be true or false';

  const sort_order = b.sort_order;
  if (!Number.isInteger(sort_order) || (sort_order as number) < 0 || (sort_order as number) > MAX_SORT_ORDER) {
    return `Sort order must be a whole number from 0 to ${MAX_SORT_ORDER}`;
  }

  if (!Array.isArray(b.park_codes) || !b.park_codes.every((c) => typeof c === 'string' && /^[a-z]{4}$/.test(c))) {
    return 'Park codes must be a list of 4-letter codes';
  }
  const park_codes = [...new Set(b.park_codes as string[])];
  if (kind === 'near_you' && park_codes.length > 0) return 'A near_you collection can\'t have saved parks';
  if (kind === 'parks' && b.enabled && park_codes.length === 0) return 'Add at least one park before showing this collection';

  // An ISO time, or null to show it now. Left out = unchanged.
  let release_at: string | null | undefined;
  if ('release_at' in b) {
    if (b.release_at === null || b.release_at === '') release_at = null;
    else if (typeof b.release_at === 'string' && !Number.isNaN(Date.parse(b.release_at))) release_at = b.release_at;
    else return 'Release time must be a date and time';
  }

  // Both days, or neither for all year. Left out = unchanged.
  let season: { season_start: string | null; season_end: string | null } | undefined;
  if ('season_start' in b || 'season_end' in b) {
    const { season_start = null, season_end = null } = b;
    if (season_start === null && season_end === null) season = { season_start, season_end };
    else if (isMonthDay(season_start) && isMonthDay(season_end)) season = { season_start, season_end };
    else return 'A season needs a first and last day, like 09-09 and 11-15';
  }

  return {
    name, subtitle, description, icon, color_start, color_end, banner_image,
    kind, park_codes, enabled: b.enabled, sort_order: sort_order as number,
    ...(release_at !== undefined ? { release_at } : {}),
    ...season,
  };
}

/** 'Lakes & coast' -> 'lakes-coast' */
export function slugifyCollection(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 70)
    .replace(/^-+|-+$/g, '');
  return slug || 'collection';
}
