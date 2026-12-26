import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/Text';
import { Ionicons } from '@expo/vector-icons';
import { GlassIconBg } from '@/components/GlassIconBg';
import { STATIC as C } from '@/lib/palette';
import { relTime } from '@/lib/dates';

const AMBER = '#E0A23A';

/** "3 hours ago", "1 day ago", "just now", or the date once it's over a week. */
export function savedAgo(iso: string): string {
  const rel = relTime(iso);
  const m = /^(\d+)([mhd])$/.exec(rel);
  if (!m) return rel === 'just now' ? rel : `on ${rel}`;
  const n = Number(m[1]);
  const unit = { m: 'minute', h: 'hour', d: 'day' }[m[2] as 'm' | 'h' | 'd'];
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

// The offline notice (v2.1 redesign): a small glass pill with an amber
// cloud-off icon, "Offline" and a muted "· parks saved 1 day ago". It's a
// notice, not a blocking banner, and it goes away when the connection
// returns (each screen shows it only while it's showing cached data).
export function OfflineBanner({
  fetchedAt, noun = 'parks', style,
}: { fetchedAt: string; noun?: string; style?: ViewStyle }) {
  return (
    <View
      style={[styles.pill, style]}
      accessibilityRole="text"
      accessibilityLabel={`Offline. Showing ${noun} saved ${savedAgo(fetchedAt)}.`}
    >
      <GlassIconBg interactive={false} borderRadius={18} />
      <Ionicons name="cloud-offline-outline" size={17} color={AMBER} />
      <Text style={styles.text} numberOfLines={1}>
        Offline<Text style={styles.age}> · {noun} saved {savedAgo(fetchedAt)}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36, paddingVertical: 4,
    paddingHorizontal: 13,
    borderRadius: 18,
    overflow: 'hidden',
    marginHorizontal: 16,
    marginBottom: 10,
    maxWidth: '92%',
  },
  text: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: C.ink,
  },
  age: {
    fontWeight: '600',
    color: C.inkMute,
  },
});
