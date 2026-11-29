import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { eq, sql } from 'drizzle-orm';
import type { UserPreferences } from '@parkquest/types';
import { db } from '@/lib/db';
import { userPreferences } from '@/lib/db/schema';
import { parsePreferencesUpdate, resolveNotifications, resolvePrivacy } from '@/lib/preferences';

const columns = {
  notifications: userPreferences.notifications,
  map_view: userPreferences.map_view,
  privacy: userPreferences.privacy,
};

type Row = Pick<typeof userPreferences.$inferSelect, keyof typeof columns>;

const toResponse = (row: Row | undefined): UserPreferences => ({
  notifications: resolveNotifications(row?.notifications),
  map_view: row?.map_view ?? null,
  privacy: resolvePrivacy(row?.privacy),
});

// GET /api/preferences — the signed-in user's settings, with defaults filled in
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [row] = await db
      .select(columns)
      .from(userPreferences)
      .where(eq(userPreferences.clerk_user_id, userId));

    return NextResponse.json(toResponse(row));
  } catch (error) {
    console.error('Error fetching preferences:', error);
    return NextResponse.json({ error: 'Failed to fetch preferences' }, { status: 500 });
  }
}

// PUT /api/preferences — changes only the settings that are sent
export async function PUT(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const update = parsePreferencesUpdate(await request.json().catch(() => null));
    if (typeof update === 'string') return NextResponse.json({ error: update }, { status: 400 });

    const { notifications, map_view, privacy } = update;
    const [row] = await db
      .insert(userPreferences)
      .values({ clerk_user_id: userId, notifications: notifications ?? {}, map_view, privacy })
      .onConflictDoUpdate({
        target: userPreferences.clerk_user_id,
        set: {
          // Merged in SQL, so changing two switches at once keeps both changes.
          ...(notifications && {
            notifications: sql`${userPreferences.notifications} || ${JSON.stringify(notifications)}::jsonb`,
          }),
          ...(map_view && { map_view }),
          ...(privacy && {
            privacy: sql`COALESCE(${userPreferences.privacy}, '{}') || ${JSON.stringify(privacy)}::jsonb`,
          }),
          updated_at: new Date(),
        },
      })
      .returning(columns);

    return NextResponse.json(toResponse(row));
  } catch (error) {
    console.error('Error saving preferences:', error);
    return NextResponse.json({ error: 'Failed to save preferences' }, { status: 500 });
  }
}
