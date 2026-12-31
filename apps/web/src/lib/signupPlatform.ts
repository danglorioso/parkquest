import { eq } from 'drizzle-orm';
import { CLIENT_PLATFORM_HEADER, type SignupPlatform } from '@parkquest/types';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';

/**
 * Which client a request came from, for user_profiles.signup_platform.
 * The 2.1 app says so in a header; older builds are told apart by their
 * user agent (React Native's fetch on iOS sends "ParkQuest/<build> CFNetwork/…
 * Darwin/…", Android's OkHttp "okhttp/…"); anything with "Mozilla" is a browser.
 */
export function platformFromHeaders(h: Headers): SignupPlatform | null {
  const said = h.get(CLIENT_PLATFORM_HEADER)?.trim().toLowerCase();
  if (said === 'iphone' || said === 'ipad' || said === 'android') return said;
  const ua = h.get('user-agent') ?? '';
  if (/Mozilla\//.test(ua)) return 'web';
  if (/CFNetwork|Darwin/.test(ua)) return 'ios';
  if (/okhttp/i.test(ua)) return 'android';
  return null;
}

/** For the new user alerts, kept short: "Maya just joined on iPhone". */
export const SIGNUP_PLACE: Record<SignupPlatform, string> = {
  iphone: 'iPhone',
  ipad: 'iPad',
  ios: 'iOS',
  android: 'Android',
  web: 'web',
};

const WAIT_MS = 40_000;
const CHECK_EVERY_MS = 2_000;

/**
 * Where a brand new account was made. Clerk's webhook makes the profile, often
 * before the person's own app or browser has sent us anything, so this waits
 * for touchActivity() to record it. Null when nothing arrives in time.
 */
export async function waitForSignupPlatform(userId: string): Promise<SignupPlatform | null> {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    const [row] = await db
      .select({ platform: userProfiles.signup_platform })
      .from(userProfiles)
      .where(eq(userProfiles.clerk_user_id, userId))
      .limit(1);
    if (!row) return null;
    if (row.platform) return row.platform as SignupPlatform;
    if (Date.now() >= until) return null;
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
  }
}
