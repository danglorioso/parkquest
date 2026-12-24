// Where an account was made (Dan, Dec 19), stored as user_profiles.signup_platform.
// The app sends X-ParkQuest-Client: iphone | ipad | android from 2.1 on; older
// app builds only say they're the iOS app ('ios'); browsers are 'web'.
// Members from before Dec 19, 2026 weren't recorded (null).

export const SIGNUP_PLATFORMS = ['iphone', 'ipad', 'ios', 'android', 'web'] as const;
export type SignupPlatform = (typeof SIGNUP_PLATFORMS)[number];

export const SIGNUP_PLATFORM_LABEL: Record<SignupPlatform, string> = {
  iphone: 'iPhone',
  ipad: 'iPad',
  ios: 'iOS app',
  android: 'Android',
  web: 'Web',
};

/** The request header the app sends its device type in. */
export const CLIENT_PLATFORM_HEADER = 'X-ParkQuest-Client';
