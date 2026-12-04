import { and, inArray, sql } from 'drizzle-orm';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PRIVACY_PREFERENCES,
  PARK_TYPE_DEFS,
  type MapShow,
  type MapView,
  type NotificationPreferences,
  type PrivacyPreferences,
  type PushCategory,
  type UpdateUserPreferences,
} from '@parkquest/types';
import { db } from '@/lib/db';
import { userPreferences } from '@/lib/db/schema';

const MAP_SHOWS: MapShow[] = ['all', 'visited', 'bucket_list', 'to_go'];
const PARK_TYPE_KEYS = PARK_TYPE_DEFS.map((t) => t.key);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every switch: the saved value if there is one, or the default. */
function resolveSwitches<T extends object>(defaults: T, saved: Partial<T> | null | undefined): T {
  const resolved = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const value: unknown = saved?.[key];
    if (typeof value === 'boolean') resolved[key] = value as T[keyof T];
  }
  return resolved;
}

export const resolveNotifications = (saved: Partial<NotificationPreferences> | null | undefined) =>
  resolveSwitches(DEFAULT_NOTIFICATION_PREFERENCES, saved);

export const resolvePrivacy = (saved: Partial<PrivacyPreferences> | null | undefined) =>
  resolveSwitches(DEFAULT_PRIVACY_PREFERENCES, saved);

/** Checks the switches in one group. Returns the changes, or a message saying what's wrong. */
function parseSwitches<T extends object>(group: string, defaults: T, raw: unknown): Partial<T> | string {
  if (!isObject(raw)) return `${group} must be an object`;
  const changes: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(defaults, key)) return `Unknown ${group} setting: ${key.slice(0, 40)}`;
    if (typeof value !== 'boolean') return `${key} must be true or false`;
    changes[key] = value;
  }
  if (Object.keys(changes).length === 0) return `${group} needs at least one setting`;
  return changes as Partial<T>;
}

function parseMapView(raw: unknown): MapView | string {
  if (!isObject(raw)) return 'map_view must be an object';
  const show = raw.show as MapShow;
  if (!MAP_SHOWS.includes(show)) return `map_view.show must be one of: ${MAP_SHOWS.join(', ')}`;

  const types = raw.park_types;
  if (!Array.isArray(types) || types.length === 0 || !types.every((t) => PARK_TYPE_KEYS.includes(t))) {
    return `map_view.park_types needs at least one of: ${PARK_TYPE_KEYS.join(', ')}`;
  }
  return { show, park_types: PARK_TYPE_KEYS.filter((key) => types.includes(key)) };
}

/** Checks a PUT /api/preferences body. Returns the changes, or a message saying what's wrong. */
export function parsePreferencesUpdate(body: unknown): UpdateUserPreferences | string {
  if (!isObject(body)) return 'A JSON object is required';
  const update: UpdateUserPreferences = {};

  if (body.notifications !== undefined) {
    const changes = parseSwitches('notifications', DEFAULT_NOTIFICATION_PREFERENCES, body.notifications);
    if (typeof changes === 'string') return changes;
    update.notifications = changes;
  }

  if (body.map_view !== undefined) {
    const mapView = parseMapView(body.map_view);
    if (typeof mapView === 'string') return mapView;
    update.map_view = mapView;
  }

  if (body.privacy !== undefined) {
    const changes = parseSwitches('privacy', DEFAULT_PRIVACY_PREFERENCES, body.privacy);
    if (typeof changes === 'string') return changes;
    update.privacy = changes;
  }

  if (Object.keys(update).length === 0) return 'notifications, map_view or privacy is required';
  return update;
}

/**
 * People who turned off a privacy switch that's on by default, out of `among`
 * (or everyone). Errors are thrown: showing someone who opted out is worse
 * than the request failing.
 */
export async function privacyOptedOut(
  key: 'suggest_me' | 'show_activity',
  among?: string[]
): Promise<Set<string>> {
  if (among && among.length === 0) return new Set();
  const rows = await db
    .select({ id: userPreferences.clerk_user_id })
    .from(userPreferences)
    .where(and(
      sql`${userPreferences.privacy} ->> ${key} = 'false'`,
      among ? inArray(userPreferences.clerk_user_id, among) : undefined,
    ));
  return new Set(rows.map((r) => r.id));
}

/**
 * Removes people who turned off push, or this category of push. If the check
 * fails, everyone still gets the push: a missed setting is better than nobody
 * getting any pushes.
 */
export async function filterPushRecipients(
  recipientIds: string[],
  category?: PushCategory
): Promise<string[]> {
  if (recipientIds.length === 0) return [];
  try {
    const rows = await db
      .select({ id: userPreferences.clerk_user_id, notifications: userPreferences.notifications })
      .from(userPreferences)
      .where(inArray(userPreferences.clerk_user_id, recipientIds));

    const turnedOff = new Set(
      rows
        .filter(({ notifications }) => {
          const settings = resolveNotifications(notifications);
          return !settings.push || (category !== undefined && !settings[category]);
        })
        .map(({ id }) => id)
    );
    return recipientIds.filter((id) => !turnedOff.has(id));
  } catch (err) {
    console.error('[push] Could not check notification settings', err);
    return recipientIds;
  }
}
