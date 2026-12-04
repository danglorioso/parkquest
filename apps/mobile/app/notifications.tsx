import { NotificationsSheet } from '@/components/NotificationCenter';

// Notifications (v3 redesign): a native sheet at medium and large
// (SHEET.mediumLarge), opened from the bell on Explore and Feed.
export default function NotificationsRoute() {
  return <NotificationsSheet />;
}
