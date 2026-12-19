import { CLIENT_PLATFORM_HEADER, type SignupPlatform } from '@parkquest/types';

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
