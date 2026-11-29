import { inArray } from 'drizzle-orm';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  PARK_TYPE_DEFS,
  type MapShow,
  type MapView,
  type NotificationPreferences,
  type PushCategory,
  type UpdateUserPreferences,
} from '@parkquest/types';
import { db } from '@/lib/db';
import { userPreferences } from '@/lib/db/schema';

const SWITCHES = Object.keys(DEFAULT_NOTIFICATION_PREFERENCES) as (keyof NotificationPreferences)[];
const MAP_SHOWS: MapShow[] = ['all', 'visited', 'bucket_list', 'to_go'];
const PARK_TYPE_KEYS = PARK_TYPE_DEFS.map((t) => t.key);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every switch: the saved value if there is one, or the default. */
export function resolveNotifications(
  saved: Partial<NotificationPreferences> | null | undefined
): NotificationPreferences {
  const resolved = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  for (const key of SWITCHES) {
    const value = saved?.[key];
    if (typeof value === 'boolean') resolved[key] = value;
  }
  return resolved;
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
    if (!isObject(body.notifications)) return 'notifications must be an object';
    const changes: Partial<NotificationPreferences> = {};
    for (const [key, value] of Object.entries(body.notifications)) {
      if (!(SWITCHES as string[]).includes(key)) return `Unknown notification setting: ${key.slice(0, 40)}`;
      if (typeof value !== 'boolean') return `${key} must be true or false`;
      changes[key as keyof NotificationPreferences] = value;
    }
    if (Object.keys(changes).length === 0) return 'notifications needs at least one setting';
    update.notifications = changes;
  }

  if (body.map_view !== undefined) {
    const mapView = parseMapView(body.map_view);
    if (typeof mapView === 'string') return mapView;
    update.map_view = mapView;
  }

  if (!update.notifications && !update.map_view) return 'notifications or map_view is required';
  return update;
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
