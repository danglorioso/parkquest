import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import type { LineIconName } from '@/components/LineIcon';

// What's new (v2.1 redesign; Dan, Dec 3): after an update, the first launch
// shows that version's new features once, then never again. A version with
// nothing listed here shows nothing. New accounts get onboarding instead.
// To announce a version, add its features under its exact version number
// (MARKETING_VERSION in ios/ParkQuest.xcodeproj, kept equal to app.json "version").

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
        body: 'Your progress toward all 65 National Parks up top, parks picked for your interests, and collections to work through.',
      },
      {
        icon: 'user',
        title: 'Your passport',
        body: 'A new passport card on You, with your stamps, journal, and badges right below it.',
      },
      {
        icon: 'plus',
        title: 'Log a visit',
        body: 'One sheet for a single visit or a batch of past trips. Drafts are saved to your account.',
      },
      {
        icon: 'feed',
        title: 'Feed',
        body: 'Everyone or just friends, filters for visits, firsts, and badges, and you choose who sees each post.',
      },
      {
        icon: 'map',
        title: 'Map',
        body: 'Show what you’ve visited or saved, pick park types, and open any park without leaving the map.',
      },
    ],
  },
  '2.1.1': {
    title: 'What’s new',
    intro: 'Log visits with no signal, plus improvements across the app.',
    items: [
      {
        icon: 'plus',
        title: 'No signal? No problem',
        body: 'Stamp a visit with no service, and it posts itself once you’re back online.',
      },
      {
        icon: 'user',
        title: 'Open your passport',
        body: 'It opens like a book now, with your first and latest stamps in gold on the cover.',
      },
      {
        icon: 'columns',
        title: 'Stamps for every park',
        body: 'Monuments, seashores, historic sites, and more now have illustrated stamps.',
      },
      {
        icon: 'check',
        title: 'Older trips',
        body: 'A year is enough for the date, and you choose who sees your past trips.',
      },
      {
        icon: 'share',
        title: 'Links and shortcuts',
        body: 'Shared parks, posts, and profiles open in the app. Touch and hold the app icon to log a visit.',
      },
    ],
  },
  '2.1.2': {
    title: 'A new National Park',
    intro: 'There are 65 National Parks now.',
    items: [
      {
        icon: 'columns',
        title: 'Ocmulgee Mounds',
        body: 'The historical park in Macon, Georgia, became a National Park on December 30. It’s on Explore and counts toward your total.',
      },
    ],
  },
  '2.2.0': {
    title: 'What’s new',
    intro: 'Rank your favorite parks, and see what’s happening at a park before you go.',
    items: [
      {
        icon: 'star',
        title: 'Your favorite parks',
        body: 'Put the parks you’ve visited in order. Your top five show on your profile, and you can share them.',
      },
      {
        icon: 'compass',
        title: 'Before you go',
        body: 'Park pages now have closures, weather warnings, hourly forecasts, webcams, and things to do.',
      },
      {
        icon: 'map',
        title: 'See the whole park',
        body: 'Tap a park on the map twice for its outline, visitor centers, and campgrounds.',
      },
      {
        icon: 'user',
        title: 'Parks in common',
        body: 'On someone’s profile, see every park you’ve both been to, and save the ones you haven’t.',
      },
    ],
  },
};

/**
 * The sheet for the versions someone hasn't seen (WHATS_NEW keys, oldest
 * first): one version's own notes, or, for someone who skipped updates, the
 * oldest one's title with every version's features under it.
 */
export function releaseFor(versions: string[]): WhatsNewRelease | null {
  const releases = versions.map(v => WHATS_NEW[v]).filter(Boolean);
  if (!releases.length) return null;
  return { ...releases[0], items: releases.flatMap(r => r.items) };
}

const SEEN_KEY = 'pq-whats-new-seen';
// Accounts younger than this just had onboarding, which covers the same ground.
const NEW_ACCOUNT_MS = 2 * 24 * 60 * 60 * 1000;

let checkedThisLaunch = false;

/** Compares "2.1.0"-style versions: negative when a is older than b. */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * The release notes to show now (WHATS_NEW keys, oldest first), or null. Call
 * once the signed-in person is on the tabs. Asks at most once a launch. Gives
 * every version up to this one that this device hasn't seen, so someone who
 * skips an update (2.0.4 straight to 2.1.1) still sees the redesign's.
 * Anything that means "don't show" (nothing new, a new account, onboarding)
 * marks this version seen so it never comes back.
 */
export async function whatsNewToShow(opts: { accountCreatedAt: Date | null | undefined; onboarding: boolean }): Promise<string[] | null> {
  if (checkedThisLaunch) return null;
  checkedThisLaunch = true;
  const version = Application.nativeApplicationVersion;
  if (!version) return null;
  try {
    const seen = await AsyncStorage.getItem(SEEN_KEY);
    if (seen === version) return null;
    const created = opts.accountCreatedAt ? new Date(opts.accountCreatedAt).getTime() : 0;
    const newAccount = created > 0 && Date.now() - created < NEW_ACCOUNT_MS;
    const releases = Object.keys(WHATS_NEW)
      .filter(k => compareVersions(k, version) <= 0 && (!seen || compareVersions(k, seen) > 0))
      .sort(compareVersions);
    if (!releases.length || opts.onboarding || newAccount) {
      await AsyncStorage.setItem(SEEN_KEY, version);
      return null;
    }
    return releases;
  } catch {
    return null;
  }
}

/** Never show notes up to the running version again on this device. */
export async function markWhatsNewSeen(release: string) {
  const version = Application.nativeApplicationVersion ?? release;
  try { await AsyncStorage.setItem(SEEN_KEY, version); } catch { /* shows again next launch */ }
}
