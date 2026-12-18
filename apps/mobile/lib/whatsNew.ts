import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import type { LineIconName } from '@/components/LineIcon';

// What's new (v2.1 redesign; Dan, Dec 3): after an update, the first launch
// shows that version's new features once, then never again. A version with
// nothing listed here shows nothing. New accounts get onboarding instead.
// To announce a version, add its features under its exact version number
// (app.json "version").

export interface WhatsNewItem {
  icon: LineIconName;
  title: string;
  body: string;
}

export interface WhatsNewRelease {
  title: string;
  intro: string;
  items: WhatsNewItem[];
}

export const WHATS_NEW: Record<string, WhatsNewRelease> = {
  '2.1.0': {
    title: 'A new ParkQuest',
    intro: 'This update redesigns the whole app. Here’s what changed.',
    items: [
      {
        icon: 'compass',
        title: 'Explore',
        body: 'Your progress toward all 64 National Parks up top, parks picked for your interests, and collections to work through.',
      },
      {
        icon: 'user',
        title: 'Your passport',
        body: 'A new passport card on You, with your stamps, journal and badges right below it.',
      },
      {
        icon: 'plus',
        title: 'Log a visit',
        body: 'One sheet for a single visit or a batch of past trips. Drafts are saved to your account.',
      },
      {
        icon: 'feed',
        title: 'Feed',
        body: 'Everyone or just friends, filters for visits, firsts and badges, and you choose who sees each post.',
      },
      {
        icon: 'map',
        title: 'Map',
        body: 'Show what you’ve visited or saved, pick park types, and open any park without leaving the map.',
      },
    ],
  },
};

const SEEN_KEY = 'pq-whats-new-seen';
// Accounts younger than this just had onboarding, which covers the same ground.
const NEW_ACCOUNT_MS = 2 * 24 * 60 * 60 * 1000;

let checkedThisLaunch = false;

/**
 * The version whose What's new should show now, or null. Call once the
 * signed-in person is on the tabs. Asks at most once a launch; anything that
 * means "don't show" (no notes, a new account, onboarding) marks the version
 * seen so it never comes back.
 */
export async function whatsNewToShow(opts: { accountCreatedAt: Date | null | undefined; onboarding: boolean }): Promise<string | null> {
  if (checkedThisLaunch) return null;
  checkedThisLaunch = true;
  const version = Application.nativeApplicationVersion;
  if (!version) return null;
  try {
    const seen = await AsyncStorage.getItem(SEEN_KEY);
    if (seen === version) return null;
    const created = opts.accountCreatedAt ? new Date(opts.accountCreatedAt).getTime() : 0;
    const newAccount = created > 0 && Date.now() - created < NEW_ACCOUNT_MS;
    if (!WHATS_NEW[version] || opts.onboarding || newAccount) {
      await AsyncStorage.setItem(SEEN_KEY, version);
      return null;
    }
    return version;
  } catch {
    return null;
  }
}

/** Never show this version's notes again on this device. */
export async function markWhatsNewSeen(version: string) {
  try { await AsyncStorage.setItem(SEEN_KEY, version); } catch { /* shows again next launch */ }
}
