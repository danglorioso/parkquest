/**
 * One switch per setting. `push` is the master switch: when it's off, no push
 * is sent, including admin broadcasts. It doesn't affect email.
 */
export interface NotificationPreferences {
  push: boolean;
  friend_requests: boolean;
  friend_visits: boolean;
  likes: boolean;
  comments: boolean;
  badges: boolean;
  seasonal_picks: boolean;
  fee_free_days: boolean;
  email_recap: boolean;
  email_news: boolean;
}

/** Used for any switch the person hasn't changed. */
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  push: true,
  friend_requests: true,
  friend_visits: true,
  likes: true,
  comments: true,
  badges: true,
  seasonal_picks: false,
  fee_free_days: true,
  email_recap: true,
  email_news: false,
};

/** The switches for individual types of push. */
export type PushCategory = Exclude<
  keyof NotificationPreferences,
  'push' | 'email_recap' | 'email_news'
>;

export interface PrivacyPreferences {
  /**
   * Only friends can see your stamps, journal, badges and posts, including
   * public posts. Everyone else only sees your passport card.
   */
  private_profile: boolean;
  /** Shows up in other people's People you may know. */
  suggest_me: boolean;
  /**
   * Friends see your latest visit on their friends list ("In Zion now",
   * "Logged Olympic · 2d").
   */
  show_activity: boolean;
}

/** Used for any switch the person hasn't changed. */
export const DEFAULT_PRIVACY_PREFERENCES: PrivacyPreferences = {
  private_profile: false,
  suggest_me: true,
  show_activity: true,
};

export type MapShow = 'all' | 'visited' | 'bucket_list' | 'to_go';

export interface MapView {
  show: MapShow;
  /** Keys from PARK_TYPE_DEFS. Always has at least one. */
  park_types: string[];
}

/** Used until someone saves their own. */
export const DEFAULT_MAP_VIEW: MapView = { show: 'all', park_types: ['national_park'] };

/** GET and PUT /api/preferences */
export interface UserPreferences {
  notifications: NotificationPreferences;
  /** null = never saved, so use DEFAULT_MAP_VIEW or an older choice saved on the device. */
  map_view: MapView | null;
  privacy: PrivacyPreferences;
}

/** PUT /api/preferences body. Needs at least one change; anything left out stays the same. */
export interface UpdateUserPreferences {
  notifications?: Partial<NotificationPreferences>;
  map_view?: MapView;
  privacy?: Partial<PrivacyPreferences>;
}
